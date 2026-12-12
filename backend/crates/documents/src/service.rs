//! Demandes de documents (côté API) : validations synchrones, puis ligne `pending` consommée par le worker.
use ecm_assessments::{domain::averages::compute_averages, domain::repository::AssessmentRepository, infrastructure::AssessmentRepositorySqlx};
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

use crate::models::{Document, DOC_COLUMNS};

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<Document, AppError> {
    sqlx::query_as(&format!("SELECT {DOC_COLUMNS} FROM documents WHERE id = $1")).bind(id).fetch_optional(pool).await.map_err(db)?.ok_or_else(|| AppError::NotFound("document".into()))
}

/// Relance la génération d'un document prêt ou en échec (le fichier existant reste téléchargeable jusqu'au remplacement).
async fn requeue(pool: &PgPool, id: Uuid) -> Result<Document, AppError> {
    let updated: Option<Document> = sqlx::query_as(&format!(
        "UPDATE documents SET status = 'pending', attempts = 0, last_error = NULL, run_after = now(), updated_at = now()
          WHERE id = $1 AND status IN ('ready','failed') RETURNING {DOC_COLUMNS}"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    match updated {
        Some(d) => Ok(d),
        None => get(pool, id).await, // déjà replanifié par une requête concurrente
    }
}

pub async fn request_receipt(pool: &PgPool, payment_id: Uuid, regenerate: bool, by: Uuid) -> Result<Document, AppError> {
    let number: Option<(String,)> = sqlx::query_as("SELECT receipt_number FROM payments WHERE id = $1").bind(payment_id).fetch_optional(pool).await.map_err(db)?;
    let (number,) = number.ok_or_else(|| AppError::NotFound("paiement".into()))?;
    let inserted: Option<Document> = sqlx::query_as(&format!(
        "INSERT INTO documents (kind, payment_id, filename, requested_by) VALUES ('receipt', $1, $2, $3)
         ON CONFLICT (payment_id) WHERE kind = 'receipt' DO NOTHING RETURNING {DOC_COLUMNS}"
    ))
    .bind(payment_id)
    .bind(format!("recu-{number}.pdf"))
    .bind(by)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    if let Some(d) = inserted {
        return Ok(d);
    }
    let existing: Document = sqlx::query_as(&format!("SELECT {DOC_COLUMNS} FROM documents WHERE kind = 'receipt' AND payment_id = $1")).bind(payment_id).fetch_one(pool).await.map_err(db)?;
    if regenerate && matches!(existing.status.as_str(), "ready" | "failed") { requeue(pool, existing.id).await } else { Ok(existing) }
}

/// Un paiement annulé après génération doit produire un reçu « ANNULÉ » : on replanifie la génération.
pub async fn invalidate_receipt(pool: &PgPool, payment_id: Uuid) -> Result<(), AppError> {
    sqlx::query("UPDATE documents SET status = 'pending', attempts = 0, run_after = now(), updated_at = now() WHERE kind = 'receipt' AND payment_id = $1 AND status IN ('ready','failed')")
        .bind(payment_id)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(db)
}

async fn upsert_report_card(pool: &PgPool, enrollment_id: Uuid, term_id: Uuid, filename: &str, regenerate: bool, by: Uuid) -> Result<Document, AppError> {
    let inserted: Option<Document> = sqlx::query_as(&format!(
        "INSERT INTO documents (kind, enrollment_id, term_id, filename, requested_by) VALUES ('report_card', $1, $2, $3, $4)
         ON CONFLICT (enrollment_id, term_id) WHERE kind = 'report_card' DO NOTHING RETURNING {DOC_COLUMNS}"
    ))
    .bind(enrollment_id)
    .bind(term_id)
    .bind(filename)
    .bind(by)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    if let Some(d) = inserted {
        return Ok(d);
    }
    let existing: Document = sqlx::query_as(&format!("SELECT {DOC_COLUMNS} FROM documents WHERE kind = 'report_card' AND enrollment_id = $1 AND term_id = $2")).bind(enrollment_id).bind(term_id).fetch_one(pool).await.map_err(db)?;
    // Une demande explicite (`regenerate`) ou des notes republiées justifient un nouveau rendu.
    if regenerate && matches!(existing.status.as_str(), "ready" | "failed") { requeue(pool, existing.id).await } else { Ok(existing) }
}

struct Target {
    class_id: Uuid,
    student_number: String,
}

async fn target(pool: &PgPool, enrollment_id: Uuid, term_id: Uuid) -> Result<(Target, i32), AppError> {
    let row: Option<(Uuid, String, Uuid)> = sqlx::query_as("SELECT e.class_id, s.student_number, c.academic_year_id FROM enrollments e JOIN students s ON s.id = e.student_id JOIN classes c ON c.id = e.class_id WHERE e.id = $1")
        .bind(enrollment_id)
        .fetch_optional(pool)
        .await
        .map_err(db)?;
    let (class_id, student_number, year_id) = row.ok_or_else(|| AppError::NotFound("inscription".into()))?;
    let term: Option<(Uuid, i32)> = sqlx::query_as("SELECT academic_year_id, position FROM terms WHERE id = $1").bind(term_id).fetch_optional(pool).await.map_err(db)?;
    let (term_year, position) = term.ok_or_else(|| AppError::NotFound("période".into()))?;
    if term_year != year_id {
        return Err(AppError::Conflict("Cette période n'appartient pas à l'année scolaire de la classe.".into()));
    }
    Ok((Target { class_id, student_number }, position))
}

/// Bulletin d'un élève : exige au moins une moyenne calculable (évaluations publiées).
pub async fn request_report_card(pool: &PgPool, enrollment_id: Uuid, term_id: Uuid, regenerate: bool, by: Uuid) -> Result<Document, AppError> {
    let (t, position) = target(pool, enrollment_id, term_id).await?;
    let rows = AssessmentRepositorySqlx::new(pool.clone()).score_rows(t.class_id, term_id).await?;
    let ok = compute_averages(&rows).iter().any(|a| a.enrollment_id == enrollment_id && a.overall.is_some());
    if !ok {
        return Err(AppError::Conflict("Aucune moyenne publiée pour cet élève sur cette période.".into()));
    }
    upsert_report_card(pool, enrollment_id, term_id, &format!("bulletin-{}-T{position}.pdf", t.student_number), regenerate, by).await
}

/// Bulletins de toute une classe : un document par élève ayant une moyenne.
pub async fn request_class_report_cards(pool: &PgPool, class_id: Uuid, term_id: Uuid, regenerate: bool, by: Uuid) -> Result<Vec<Document>, AppError> {
    let class: Option<(Uuid,)> = sqlx::query_as("SELECT academic_year_id FROM classes WHERE id = $1").bind(class_id).fetch_optional(pool).await.map_err(db)?;
    let (year_id,) = class.ok_or_else(|| AppError::NotFound("classe".into()))?;
    let term: Option<(Uuid, i32)> = sqlx::query_as("SELECT academic_year_id, position FROM terms WHERE id = $1").bind(term_id).fetch_optional(pool).await.map_err(db)?;
    let (term_year, position) = term.ok_or_else(|| AppError::NotFound("période".into()))?;
    if term_year != year_id {
        return Err(AppError::Conflict("Cette période n'appartient pas à l'année scolaire de la classe.".into()));
    }
    let averages = compute_averages(&AssessmentRepositorySqlx::new(pool.clone()).score_rows(class_id, term_id).await?);
    let mut docs = Vec::new();
    for a in averages.iter().filter(|a| a.overall.is_some()) {
        docs.push(upsert_report_card(pool, a.enrollment_id, term_id, &format!("bulletin-{}-T{position}.pdf", a.student_number), regenerate, by).await?);
    }
    if docs.is_empty() {
        return Err(AppError::Conflict("Aucune évaluation publiée pour cette classe sur cette période.".into()));
    }
    Ok(docs)
}
