//! Périmètre du portail : quels élèves un compte peut-il voir ?
use std::collections::BTreeMap;

use ecm_assessments::domain::models::Term;
use ecm_core::error::AppError;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Serialize)]
pub struct CurrentEnrollment {
    pub enrollment_id: Uuid,
    pub class_id: Uuid,
    pub class_name: String,
    pub academic_year_id: Uuid,
    pub academic_year_label: String,
}

#[derive(Debug, Serialize)]
pub struct ChildSummary {
    pub student_id: Uuid,
    pub student_number: String,
    pub first_name: String,
    pub last_name: String,
    /// père / mère / tuteur / autre ; `None` pour l'élève lui-même.
    pub relationship: Option<String>,
    pub is_self: bool,
    /// Le responsable voit la facturation ; l'élève, non.
    pub can_view_finance: bool,
    pub enrollment: Option<CurrentEnrollment>,
    pub terms: Vec<Term>,
}

pub struct Access {
    pub guardian: bool,
    pub is_self: bool,
}

/// Élèves visibles par ce compte : ceux dont il est responsable + sa propre fiche s'il est élève.
pub async fn children_of(pool: &PgPool, user_id: Uuid) -> Result<Vec<ChildSummary>, AppError> {
    type Row = (Uuid, String, String, String, Option<String>);
    let guarded: Vec<Row> = sqlx::query_as(
        "SELECT s.id, s.student_number, s.first_name, s.last_name, sg.relationship
           FROM guardians g JOIN student_guardians sg ON sg.guardian_id = g.id JOIN students s ON s.id = sg.student_id WHERE g.user_id = $1",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    let own: Vec<(Uuid, String, String, String)> = sqlx::query_as("SELECT id, student_number, first_name, last_name FROM students WHERE user_id = $1").bind(user_id).fetch_all(pool).await.map_err(db)?;

    let mut by_id: BTreeMap<(String, String, Uuid), ChildSummary> = BTreeMap::new();
    for (id, number, first, last, rel) in guarded {
        by_id.insert((last.to_lowercase(), first.to_lowercase(), id), ChildSummary { student_id: id, student_number: number, first_name: first, last_name: last, relationship: rel, is_self: false, can_view_finance: true, enrollment: None, terms: vec![] });
    }
    for (id, number, first, last) in own {
        let key = (last.to_lowercase(), first.to_lowercase(), id);
        by_id
            .entry(key)
            .and_modify(|c| c.is_self = true)
            .or_insert(ChildSummary { student_id: id, student_number: number, first_name: first, last_name: last, relationship: None, is_self: true, can_view_finance: false, enrollment: None, terms: vec![] });
    }

    let mut out: Vec<ChildSummary> = by_id.into_values().collect();
    for c in &mut out {
        let e: Option<(Uuid, Uuid, String, Uuid, String)> = sqlx::query_as(
            "SELECT e.id, cl.id, cl.name, e.academic_year_id, ay.label FROM enrollments e JOIN classes cl ON cl.id = e.class_id
               JOIN academic_years ay ON ay.id = e.academic_year_id WHERE e.student_id = $1 AND e.status = 'active' ORDER BY ay.starts_on DESC LIMIT 1",
        )
        .bind(c.student_id)
        .fetch_optional(pool)
        .await
        .map_err(db)?;
        if let Some((enrollment_id, class_id, class_name, academic_year_id, academic_year_label)) = e {
            c.terms = sqlx::query_as("SELECT id, academic_year_id, name, starts_on, ends_on, position FROM terms WHERE academic_year_id = $1 ORDER BY starts_on, position")
                .bind(academic_year_id)
                .fetch_all(pool)
                .await
                .map_err(db)?;
            c.enrollment = Some(CurrentEnrollment { enrollment_id, class_id, class_name, academic_year_id, academic_year_label });
        }
    }
    Ok(out)
}

/// Autorise l'accès à un élève, sinon « introuvable » (on ne révèle pas l'existence d'un élève non lié).
pub async fn ensure_child(pool: &PgPool, user_id: Uuid, student_id: Uuid) -> Result<Access, AppError> {
    let (guardian, is_self): (bool, bool) = sqlx::query_as(
        "SELECT EXISTS (SELECT 1 FROM guardians g JOIN student_guardians sg ON sg.guardian_id = g.id WHERE g.user_id = $1 AND sg.student_id = $2),
                EXISTS (SELECT 1 FROM students WHERE id = $2 AND user_id = $1)",
    )
    .bind(user_id)
    .bind(student_id)
    .fetch_one(pool)
    .await
    .map_err(db)?;
    if guardian || is_self { Ok(Access { guardian, is_self }) } else { Err(AppError::NotFound("élève".into())) }
}

/// Élève propriétaire d'un document (bulletin ou reçu) — pour contrôler l'accès au téléchargement.
pub async fn document_student(pool: &PgPool, kind: &str, enrollment_id: Option<Uuid>, payment_id: Option<Uuid>) -> Result<Uuid, AppError> {
    let r: Option<Uuid> = match (kind, enrollment_id, payment_id) {
        ("report_card", Some(e), _) => sqlx::query_scalar("SELECT student_id FROM enrollments WHERE id = $1").bind(e).fetch_optional(pool).await.map_err(db)?,
        ("receipt", _, Some(p)) => sqlx::query_scalar("SELECT i.student_id FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1").bind(p).fetch_optional(pool).await.map_err(db)?,
        _ => None,
    };
    r.ok_or_else(|| AppError::NotFound("document".into()))
}

/// Inscription active de l'élève dans l'année de la période demandée.
pub async fn enrollment_for_term(pool: &PgPool, student_id: Uuid, term_id: Uuid) -> Result<Uuid, AppError> {
    sqlx::query_scalar("SELECT e.id FROM enrollments e JOIN terms t ON t.academic_year_id = e.academic_year_id WHERE e.student_id = $1 AND t.id = $2 AND e.status = 'active'")
        .bind(student_id)
        .bind(term_id)
        .fetch_optional(pool)
        .await
        .map_err(db)?
        .ok_or_else(|| AppError::NotFound("inscription active pour cette période".into()))
}

pub async fn payment_belongs_to(pool: &PgPool, payment_id: Uuid, student_id: Uuid) -> Result<bool, AppError> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1 AND i.student_id = $2 AND p.status = 'validated')").bind(payment_id).bind(student_id).fetch_one(pool).await.map_err(db)
}
