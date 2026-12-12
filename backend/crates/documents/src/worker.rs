//! Génération (côté worker) : réclame les documents `pending` d'un établissement, rend le PDF, l'écrit dans le stockage objet.
use chrono::{DateTime, Utc};
use ecm_assessments::{domain::averages::compute_averages, domain::repository::AssessmentRepository, infrastructure::AssessmentRepositorySqlx};
use ecm_core::{error::AppError, time::today_local};
use ecm_finance::{domain::repository::FinanceRepository, infrastructure::FinanceRepositorySqlx};
use ecm_storage::ObjectStore;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::render::{render_receipt, render_report_card, ReceiptData, ReportCardData, SubjectLine};

const MAX_ATTEMPTS: i32 = 3;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

type Claim = (Uuid, String, Option<Uuid>, Option<Uuid>, Option<Uuid>, i32);

async fn render(pool: &PgPool, school: &str, kind: &str, payment_id: Option<Uuid>, enrollment_id: Option<Uuid>, term_id: Option<Uuid>) -> Result<Vec<u8>, AppError> {
    match (kind, payment_id, enrollment_id, term_id) {
        ("receipt", Some(pid), _, _) => {
            let r = FinanceRepositorySqlx::new(pool.clone()).receipt(pid).await?.ok_or_else(|| AppError::NotFound("paiement".into()))?;
            Ok(render_receipt(&ReceiptData {
                school: school.to_owned(), receipt_number: r.receipt_number, paid_on: r.paid_on, student_name: r.student_name, student_number: r.student_number,
                invoice_number: r.invoice_number, invoice_total: r.invoice_total, amount: r.amount, method: r.method, reference: r.reference, cancelled: r.status == "cancelled",
            }))
        }
        ("report_card", _, Some(eid), Some(tid)) => {
            let (student_name, student_number, class_id, class_name, year, term): (String, String, Uuid, String, String, String) = sqlx::query_as(
                "SELECT s.first_name || ' ' || s.last_name, s.student_number, c.id, c.name, ay.label, t.name
                   FROM enrollments e JOIN students s ON s.id = e.student_id JOIN classes c ON c.id = e.class_id
                   JOIN academic_years ay ON ay.id = c.academic_year_id JOIN terms t ON t.id = $2 WHERE e.id = $1",
            )
            .bind(eid)
            .bind(tid)
            .fetch_one(pool)
            .await
            .map_err(db)?;
            let averages = compute_averages(&AssessmentRepositorySqlx::new(pool.clone()).score_rows(class_id, tid).await?);
            let class_size = averages.iter().filter(|a| a.overall.is_some()).count();
            let me = averages.into_iter().find(|a| a.enrollment_id == eid).ok_or_else(|| AppError::Conflict("Aucune moyenne publiée pour cet élève.".into()))?;
            Ok(render_report_card(&ReportCardData {
                school: school.to_owned(), academic_year: year, term, class_name, student_name, student_number,
                subjects: me.subjects.into_iter().map(|s| SubjectLine { label: format!("{} - {}", s.subject_code, s.subject_name), coefficient: s.coefficient, average: s.average }).collect(),
                overall: me.overall, rank: me.rank, class_size, generated_on: today_local(),
            }))
        }
        _ => Err(AppError::Internal("document mal formé".into())),
    }
}

/// Traite jusqu'à `max` documents de l'établissement ; renvoie le nombre traité (succès ou échec).
/// `FOR UPDATE SKIP LOCKED` : plusieurs workers peuvent tourner ; un document « processing » figé > 10 min est repris.
pub async fn process_tenant(pool: &PgPool, tenant_id: Uuid, school: &str, store: &dyn ObjectStore, max: usize) -> Result<usize, AppError> {
    let mut done = 0;
    while done < max {
        let claim: Option<Claim> = sqlx::query_as(
            "UPDATE documents SET status = 'processing', attempts = attempts + 1, updated_at = now()
              WHERE id = (SELECT id FROM documents
                           WHERE (status = 'pending' AND run_after <= now()) OR (status = 'processing' AND updated_at < now() - interval '10 minutes')
                           ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
              RETURNING id, kind, payment_id, enrollment_id, term_id, attempts",
        )
        .fetch_optional(pool)
        .await
        .map_err(db)?;
        let Some((id, kind, payment_id, enrollment_id, term_id, attempts)) = claim else { break };
        done += 1;

        let folder = if kind == "receipt" { "receipts" } else { "report-cards" };
        let key = format!("tenants/{tenant_id}/{folder}/{id}.pdf");
        let result = async {
            let bytes = render(pool, school, &kind, payment_id, enrollment_id, term_id).await?;
            let sha: String = Sha256::digest(&bytes).iter().map(|b| format!("{b:02x}")).collect();
            let size = bytes.len() as i64;
            store.put(&key, bytes, "application/pdf").await?;
            Ok::<_, AppError>((sha, size))
        }
        .await;

        match result {
            Ok((sha, size)) => {
                let generated: DateTime<Utc> = Utc::now();
                sqlx::query("UPDATE documents SET status = 'ready', storage_key = $2, sha256 = $3, size_bytes = $4, generated_at = $5, last_error = NULL, updated_at = now() WHERE id = $1")
                    .bind(id)
                    .bind(&key)
                    .bind(sha)
                    .bind(size)
                    .bind(generated)
                    .execute(pool)
                    .await
                    .map_err(db)?;
            }
            Err(e) => {
                tracing::error!(%tenant_id, document = %id, attempts, error = %e, "génération de document en échec");
                sqlx::query(
                    "UPDATE documents SET status = CASE WHEN $3 THEN 'failed' ELSE 'pending' END, last_error = $2,
                            run_after = now() + make_interval(secs => $4), updated_at = now() WHERE id = $1",
                )
                .bind(id)
                .bind(e.to_string())
                .bind(attempts >= MAX_ATTEMPTS)
                .bind((attempts * 30) as f64)
                .execute(pool)
                .await
                .map_err(db)?;
            }
        }
    }
    Ok(done)
}
