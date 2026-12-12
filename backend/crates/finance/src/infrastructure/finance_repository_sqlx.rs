use async_trait::async_trait;
use chrono::{Datelike, NaiveDate};
use ecm_core::error::AppError;
use rust_decimal::Decimal;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::domain::{models::*, repository::FinanceRepository, rules};

pub struct FinanceRepositorySqlx {
    pool: PgPool,
}

impl FinanceRepositorySqlx {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn db(e: sqlx::Error) -> AppError {
    match e.as_database_error().and_then(|d| d.code()).as_deref() {
        Some("23505") => AppError::Conflict("Cet élément existe déjà.".into()),
        Some("23503") => AppError::validation("reference", "Référence inconnue."),
        Some("23514") => AppError::validation("value", "Valeur refusée par les contraintes."),
        _ => AppError::Internal(e.to_string()),
    }
}

const INVOICE_BASE: &str = "SELECT i.id, i.number, i.enrollment_id, i.student_id, s.student_number,
    s.first_name || ' ' || s.last_name AS student_name, i.academic_year_id, i.status, i.total, i.issued_on, i.due_on,
    p.paid, i.total - p.paid AS balance,
    CASE WHEN i.status = 'cancelled' THEN 'cancelled' WHEN p.paid = 0 THEN 'unpaid'
         WHEN p.paid >= i.total THEN 'paid' ELSE 'partial' END AS payment_status
    FROM invoices i JOIN students s ON s.id = i.student_id
    CROSS JOIN LATERAL (SELECT COALESCE(sum(amount), 0) AS paid FROM payments WHERE invoice_id = i.id AND status = 'validated') p";

const PAYMENT_SELECT: &str = "SELECT id, receipt_number, invoice_id, amount, method, reference, paid_on, status, cancel_reason FROM payments";

fn like_pattern(q: &str) -> String {
    format!("%{}%", q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))
}

/// Numérotation continue : l'incrément fait partie de la transaction du document (annulée avec lui).
async fn next_number(tx: &mut Transaction<'_, Postgres>, kind: &str, year: i32) -> Result<i32, AppError> {
    let (n,): (i32,) = sqlx::query_as(
        "INSERT INTO document_sequences (kind, year, last_value) VALUES ($1, $2, 1)
         ON CONFLICT (kind, year) DO UPDATE SET last_value = document_sequences.last_value + 1 RETURNING last_value",
    )
    .bind(kind)
    .bind(year)
    .fetch_one(&mut **tx)
    .await
    .map_err(db)?;
    Ok(n)
}

impl FinanceRepositorySqlx {
    async fn payment_by_request(&self, cid: Uuid) -> Result<Option<Payment>, AppError> {
        sqlx::query_as(&format!("{PAYMENT_SELECT} WHERE client_request_id = $1")).bind(cid).fetch_optional(&self.pool).await.map_err(db)
    }

    async fn payment_by_id(&self, id: Uuid) -> Result<Payment, AppError> {
        sqlx::query_as(&format!("{PAYMENT_SELECT} WHERE id = $1")).bind(id).fetch_optional(&self.pool).await.map_err(db)?.ok_or_else(|| AppError::NotFound("paiement".into()))
    }
}

#[async_trait]
impl FinanceRepository for FinanceRepositorySqlx {
    async fn list_fees(&self, year: Option<Uuid>) -> Result<Vec<FeeStructure>, AppError> {
        sqlx::query_as("SELECT id, academic_year_id, name, level, amount, is_active FROM fee_structures WHERE ($1::uuid IS NULL OR academic_year_id = $1) ORDER BY name")
            .bind(year)
            .fetch_all(&self.pool)
            .await
            .map_err(db)
    }

    async fn create_fee(&self, f: &NewFeeStructure) -> Result<FeeStructure, AppError> {
        sqlx::query_as("INSERT INTO fee_structures (academic_year_id, name, level, amount) VALUES ($1,$2,$3,$4) RETURNING id, academic_year_id, name, level, amount, is_active")
            .bind(f.academic_year_id)
            .bind(&f.name)
            .bind(&f.level)
            .bind(f.amount)
            .fetch_one(&self.pool)
            .await
            .map_err(db)
    }

    async fn generate_invoice(&self, g: &GenerateInvoice, issued_on: NaiveDate, by: Uuid) -> Result<InvoiceDetail, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        let enr: Option<(Uuid, Uuid, String, String)> = sqlx::query_as(
            "SELECT e.student_id, e.academic_year_id, c.level, e.status FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.id = $1 FOR UPDATE OF e",
        )
        .bind(g.enrollment_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(db)?;
        let (student_id, year_id, level, status) = enr.ok_or_else(|| AppError::NotFound("inscription".into()))?;
        if status != "active" {
            return Err(AppError::Conflict("Seule une inscription active peut être facturée.".into()));
        }

        let fees: Vec<(Uuid, String, Decimal)> = sqlx::query_as(
            "SELECT id, name, amount FROM fee_structures
              WHERE academic_year_id = $1 AND is_active AND (level IS NULL OR level = $2) AND ($3::uuid[] IS NULL OR id = ANY($3))
              ORDER BY name",
        )
        .bind(year_id)
        .bind(&level)
        .bind(&g.fee_structure_ids)
        .fetch_all(&mut *tx)
        .await
        .map_err(db)?;
        if fees.is_empty() {
            return Err(AppError::Conflict("Aucun frais applicable à cette inscription.".into()));
        }
        if let Some(ids) = &g.fee_structure_ids {
            let distinct: std::collections::HashSet<_> = ids.iter().collect();
            if fees.len() != distinct.len() {
                return Err(AppError::validation("fee_structure_ids", "Un frais est inconnu, inactif ou non applicable à ce niveau."));
            }
        }
        let total: Decimal = fees.iter().map(|f| f.2).sum();
        let number = rules::format_number("INV", issued_on.year(), next_number(&mut tx, "invoice", issued_on.year()).await?);

        let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
            "INSERT INTO invoices (number, enrollment_id, student_id, academic_year_id, total, issued_on, due_on, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        )
        .bind(&number)
        .bind(g.enrollment_id)
        .bind(student_id)
        .bind(year_id)
        .bind(total)
        .bind(issued_on)
        .bind(g.due_on)
        .bind(by)
        .fetch_one(&mut *tx)
        .await;
        let (id,) = match inserted {
            Ok(r) => r,
            Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => {
                return Err(AppError::Conflict("Une facture est déjà émise pour cette inscription.".into()));
            }
            Err(e) => return Err(db(e)),
        };
        for (fee_id, name, amount) in &fees {
            sqlx::query("INSERT INTO invoice_lines (invoice_id, fee_structure_id, description, amount) VALUES ($1,$2,$3,$4)")
                .bind(id)
                .bind(fee_id)
                .bind(name)
                .bind(amount)
                .execute(&mut *tx)
                .await
                .map_err(db)?;
        }
        tx.commit().await.map_err(db)?;
        self.get_invoice(id).await?.ok_or_else(|| AppError::Internal("facture introuvable après création".into()))
    }

    async fn list_invoices(&self, f: &InvoiceFilter, page: u32, per_page: u32, today: NaiveDate) -> Result<(Vec<Invoice>, u64), AppError> {
        const WHERE: &str = "WHERE ($1::uuid IS NULL OR student_id = $1) AND ($2::text IS NULL OR payment_status = $2)
            AND ($3::text IS NULL OR number ILIKE $3 OR student_name ILIKE $3 OR student_number ILIKE $3)
            AND (NOT $4::bool OR (payment_status IN ('unpaid','partial') AND due_on < $5))";
        let q = f.q.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(like_pattern);
        let (total,): (i64,) = sqlx::query_as(&format!("SELECT count(*) FROM ({INVOICE_BASE}) v {WHERE}"))
            .bind(f.student_id)
            .bind(&f.payment_status)
            .bind(&q)
            .bind(f.overdue)
            .bind(today)
            .fetch_one(&self.pool)
            .await
            .map_err(db)?;
        let rows: Vec<Invoice> = sqlx::query_as(&format!("SELECT * FROM ({INVOICE_BASE}) v {WHERE} ORDER BY issued_on DESC, number DESC LIMIT $6 OFFSET $7"))
            .bind(f.student_id)
            .bind(&f.payment_status)
            .bind(&q)
            .bind(f.overdue)
            .bind(today)
            .bind(per_page as i64)
            .bind(((page - 1) as i64) * per_page as i64)
            .fetch_all(&self.pool)
            .await
            .map_err(db)?;
        Ok((rows, total as u64))
    }

    async fn get_invoice(&self, id: Uuid) -> Result<Option<InvoiceDetail>, AppError> {
        let invoice: Option<Invoice> = sqlx::query_as(&format!("SELECT * FROM ({INVOICE_BASE}) v WHERE id = $1")).bind(id).fetch_optional(&self.pool).await.map_err(db)?;
        let Some(invoice) = invoice else { return Ok(None) };
        let lines = sqlx::query_as("SELECT id, description, amount FROM invoice_lines WHERE invoice_id = $1 ORDER BY description, id").bind(id).fetch_all(&self.pool).await.map_err(db)?;
        let payments = sqlx::query_as(&format!("{PAYMENT_SELECT} WHERE invoice_id = $1 ORDER BY created_at, id")).bind(id).fetch_all(&self.pool).await.map_err(db)?;
        Ok(Some(InvoiceDetail { invoice, lines, payments }))
    }

    async fn cancel_invoice(&self, id: Uuid, reason: &str) -> Result<InvoiceDetail, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        let inv: Option<(String,)> = sqlx::query_as("SELECT status FROM invoices WHERE id = $1 FOR UPDATE").bind(id).fetch_optional(&mut *tx).await.map_err(db)?;
        let (status,) = inv.ok_or_else(|| AppError::NotFound("facture".into()))?;
        let (paid,): (Decimal,) = sqlx::query_as("SELECT COALESCE(sum(amount), 0) FROM payments WHERE invoice_id = $1 AND status = 'validated'").bind(id).fetch_one(&mut *tx).await.map_err(db)?;
        rules::check_invoice_cancellable(&status, paid)?;
        sqlx::query("UPDATE invoices SET status = 'cancelled', cancel_reason = $2, cancelled_at = now() WHERE id = $1").bind(id).bind(reason).execute(&mut *tx).await.map_err(db)?;
        tx.commit().await.map_err(db)?;
        self.get_invoice(id).await?.ok_or_else(|| AppError::NotFound("facture".into()))
    }

    async fn register_payment(&self, p: &NewPayment, paid_on: NaiveDate, by: Uuid) -> Result<(Payment, bool), AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        if let Some(cid) = p.client_request_id {
            if let Some(existing) = self.payment_by_request(cid).await? {
                if existing.invoice_id != p.invoice_id {
                    return Err(AppError::Conflict("Cet identifiant de requête correspond à un autre paiement.".into()));
                }
                return Ok((existing, false));
            }
        }
        // Verrou sur la facture : deux encaissements simultanés ne peuvent pas dépasser le solde.
        let inv: Option<(String, Decimal)> = sqlx::query_as("SELECT status, total FROM invoices WHERE id = $1 FOR UPDATE").bind(p.invoice_id).fetch_optional(&mut *tx).await.map_err(db)?;
        let (status, total) = inv.ok_or_else(|| AppError::NotFound("facture".into()))?;
        let (paid,): (Decimal,) = sqlx::query_as("SELECT COALESCE(sum(amount), 0) FROM payments WHERE invoice_id = $1 AND status = 'validated'").bind(p.invoice_id).fetch_one(&mut *tx).await.map_err(db)?;
        rules::check_payment(&status, total, paid, p.amount)?;

        let number = rules::format_number("REC", paid_on.year(), next_number(&mut tx, "receipt", paid_on.year()).await?);
        let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
            "INSERT INTO payments (receipt_number, invoice_id, amount, method, reference, paid_on, client_request_id, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        )
        .bind(&number)
        .bind(p.invoice_id)
        .bind(p.amount)
        .bind(p.method.as_str())
        .bind(&p.reference)
        .bind(paid_on)
        .bind(p.client_request_id)
        .bind(by)
        .fetch_one(&mut *tx)
        .await;
        match inserted {
            Ok((id,)) => {
                tx.commit().await.map_err(db)?;
                Ok((self.payment_by_id(id).await?, true))
            }
            Err(e) if p.client_request_id.is_some() && e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => {
                // Course entre deux requêtes identiques : l'autre a gagné, on renvoie son résultat.
                tx.rollback().await.ok();
                let existing = self.payment_by_request(p.client_request_id.unwrap()).await?.ok_or_else(|| AppError::Internal("rejeu introuvable".into()))?;
                Ok((existing, false))
            }
            Err(e) => Err(db(e)),
        }
    }

    async fn cancel_payment(&self, id: Uuid, reason: &str, by: Uuid) -> Result<Payment, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        let row: Option<(Uuid,)> = sqlx::query_as("SELECT invoice_id FROM payments WHERE id = $1").bind(id).fetch_optional(&mut *tx).await.map_err(db)?;
        let (invoice_id,) = row.ok_or_else(|| AppError::NotFound("paiement".into()))?;
        // Même ordre de verrouillage que l'encaissement : facture d'abord.
        sqlx::query("SELECT 1 FROM invoices WHERE id = $1 FOR UPDATE").bind(invoice_id).execute(&mut *tx).await.map_err(db)?;
        let res = sqlx::query("UPDATE payments SET status = 'cancelled', cancel_reason = $2, cancelled_at = now(), cancelled_by = $3 WHERE id = $1 AND status = 'validated'")
            .bind(id)
            .bind(reason)
            .bind(by)
            .execute(&mut *tx)
            .await
            .map_err(db)?;
        if res.rows_affected() == 0 {
            return Err(AppError::Conflict("Ce paiement est déjà annulé.".into()));
        }
        tx.commit().await.map_err(db)?;
        self.payment_by_id(id).await
    }

    async fn receipt(&self, payment_id: Uuid) -> Result<Option<Receipt>, AppError> {
        sqlx::query_as(
            "SELECT p.receipt_number, p.id AS payment_id, p.amount, p.method, p.reference, p.paid_on, p.status,
                    i.number AS invoice_number, i.total AS invoice_total, s.student_number, s.first_name || ' ' || s.last_name AS student_name
               FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN students s ON s.id = i.student_id WHERE p.id = $1",
        )
        .bind(payment_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(db)
    }
}
