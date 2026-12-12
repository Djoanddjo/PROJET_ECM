//! Fiches des responsables légaux (gestion côté personnel).
use ecm_core::{error::AppError, validation::Check};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Relationship {
    Father,
    Mother,
    Guardian,
    Other,
}

impl Relationship {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Father => "father",
            Self::Mother => "mother",
            Self::Guardian => "guardian",
            Self::Other => "other",
        }
    }
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct GuardianView {
    pub id: Uuid,
    pub first_name: String,
    pub last_name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub has_account: bool,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct LinkedGuardian {
    pub guardian_id: Uuid,
    pub first_name: String,
    pub last_name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub has_account: bool,
    pub relationship: String,
    pub is_primary: bool,
}

#[derive(Debug, Deserialize)]
pub struct NewGuardian {
    pub first_name: String,
    pub last_name: String,
    pub phone: Option<String>,
    pub email: Option<String>,
}

impl NewGuardian {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let first_name = c.text("first_name", &self.first_name, 1, 100);
        let last_name = c.text("last_name", &self.last_name, 1, 100);
        let email = self.email.as_deref().map(|e| c.text("email", e, 0, 254).to_lowercase()).filter(|e| !e.is_empty());
        if let Some(e) = &email {
            if !e.split_once('@').is_some_and(|(l, d)| !l.is_empty() && d.contains('.') && !e.contains(' ')) {
                c.fail("email", "Adresse e-mail invalide.");
            }
        }
        let phone = self.phone.as_deref().map(|p| c.text("phone", p, 0, 30)).filter(|p| !p.is_empty());
        if phone.as_deref().is_some_and(|p| !p.chars().all(|ch| ch.is_ascii_digit() || " +-()".contains(ch))) {
            c.fail("phone", "Chiffres, espaces, +, - et parenthèses uniquement.");
        }
        c.done()?;
        Ok(Self { first_name, last_name, phone, email })
    }
}

const VIEW: &str = "id, first_name, last_name, phone, email, (user_id IS NOT NULL) AS has_account";

pub async fn create(pool: &PgPool, g: NewGuardian) -> Result<GuardianView, AppError> {
    let g = g.validate()?;
    sqlx::query_as(&format!("INSERT INTO guardians (first_name, last_name, phone, email) VALUES ($1,$2,$3,$4) RETURNING {VIEW}"))
        .bind(g.first_name)
        .bind(g.last_name)
        .bind(g.phone)
        .bind(g.email)
        .fetch_one(pool)
        .await
        .map_err(db)
}

pub async fn search(pool: &PgPool, q: Option<&str>) -> Result<Vec<GuardianView>, AppError> {
    let pattern = q.map(str::trim).filter(|s| !s.is_empty()).map(|s| format!("%{}%", s.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")));
    sqlx::query_as(&format!(
        "SELECT {VIEW} FROM guardians WHERE ($1::text IS NULL OR first_name ILIKE $1 OR last_name ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1)
          ORDER BY lower(last_name), lower(first_name), id LIMIT 50"
    ))
    .bind(pattern)
    .fetch_all(pool)
    .await
    .map_err(db)
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<GuardianView, AppError> {
    sqlx::query_as(&format!("SELECT {VIEW} FROM guardians WHERE id = $1")).bind(id).fetch_optional(pool).await.map_err(db)?.ok_or_else(|| AppError::NotFound("responsable".into()))
}

async fn student_exists(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    let ok: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM students WHERE id = $1)").bind(id).fetch_one(pool).await.map_err(db)?;
    if ok { Ok(()) } else { Err(AppError::NotFound("élève".into())) }
}

pub async fn list_for_student(pool: &PgPool, student_id: Uuid) -> Result<Vec<LinkedGuardian>, AppError> {
    student_exists(pool, student_id).await?;
    sqlx::query_as(
        "SELECT g.id AS guardian_id, g.first_name, g.last_name, g.phone, g.email, (g.user_id IS NOT NULL) AS has_account, sg.relationship, sg.is_primary
           FROM student_guardians sg JOIN guardians g ON g.id = sg.guardian_id WHERE sg.student_id = $1 ORDER BY sg.is_primary DESC, lower(g.last_name), g.id",
    )
    .bind(student_id)
    .fetch_all(pool)
    .await
    .map_err(db)
}

/// Lie (ou met à jour le lien). Un seul responsable principal par élève.
pub async fn link(pool: &PgPool, student_id: Uuid, guardian_id: Uuid, rel: Relationship, is_primary: bool) -> Result<(), AppError> {
    student_exists(pool, student_id).await?;
    get(pool, guardian_id).await?;
    let mut tx = pool.begin().await.map_err(db)?;
    if is_primary {
        sqlx::query("UPDATE student_guardians SET is_primary = FALSE WHERE student_id = $1").bind(student_id).execute(&mut *tx).await.map_err(db)?;
    }
    sqlx::query(
        "INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary) VALUES ($1,$2,$3,$4)
         ON CONFLICT (student_id, guardian_id) DO UPDATE SET relationship = EXCLUDED.relationship, is_primary = EXCLUDED.is_primary",
    )
    .bind(student_id)
    .bind(guardian_id)
    .bind(rel.as_str())
    .bind(is_primary)
    .execute(&mut *tx)
    .await
    .map_err(db)?;
    tx.commit().await.map_err(db)
}

pub async fn unlink(pool: &PgPool, student_id: Uuid, guardian_id: Uuid) -> Result<(), AppError> {
    let r = sqlx::query("DELETE FROM student_guardians WHERE student_id = $1 AND guardian_id = $2").bind(student_id).bind(guardian_id).execute(pool).await.map_err(db)?;
    if r.rows_affected() == 0 { Err(AppError::NotFound("lien responsable".into())) } else { Ok(()) }
}

/// Données nécessaires pour créer un compte : (prénom, nom, e-mail, compte déjà lié ?).
pub async fn guardian_identity(pool: &PgPool, id: Uuid) -> Result<(String, String, Option<String>, bool), AppError> {
    let r: Option<(String, String, Option<String>, bool)> = sqlx::query_as("SELECT first_name, last_name, email, user_id IS NOT NULL FROM guardians WHERE id = $1").bind(id).fetch_optional(pool).await.map_err(db)?;
    r.ok_or_else(|| AppError::NotFound("responsable".into()))
}

pub async fn student_identity(pool: &PgPool, id: Uuid) -> Result<(String, String, bool), AppError> {
    let r: Option<(String, String, bool)> = sqlx::query_as("SELECT first_name, last_name, user_id IS NOT NULL FROM students WHERE id = $1").bind(id).fetch_optional(pool).await.map_err(db)?;
    r.ok_or_else(|| AppError::NotFound("élève".into()))
}

pub async fn attach_guardian_user(pool: &PgPool, guardian_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let r = sqlx::query("UPDATE guardians SET user_id = $2 WHERE id = $1 AND user_id IS NULL").bind(guardian_id).bind(user_id).execute(pool).await.map_err(db)?;
    if r.rows_affected() == 0 { Err(AppError::Conflict("Ce responsable a déjà un compte.".into())) } else { Ok(()) }
}

pub async fn attach_student_user(pool: &PgPool, student_id: Uuid, user_id: Uuid) -> Result<(), AppError> {
    let r = sqlx::query("UPDATE students SET user_id = $2, updated_at = now() WHERE id = $1 AND user_id IS NULL").bind(student_id).bind(user_id).execute(pool).await.map_err(db)?;
    if r.rows_affected() == 0 { Err(AppError::Conflict("Cet élève a déjà un compte.".into())) } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guardian_validation() {
        let g = NewGuardian { first_name: " Marie ".into(), last_name: "Dupont".into(), phone: Some("+237 655 00 00 00".into()), email: Some(" Marie@Mail.CM ".into()) }.validate().unwrap();
        assert_eq!((g.first_name.as_str(), g.email.as_deref()), ("Marie", Some("marie@mail.cm")));
        let blank = NewGuardian { first_name: "A".into(), last_name: "B".into(), phone: Some("  ".into()), email: Some("".into()) }.validate().unwrap();
        assert!(blank.phone.is_none() && blank.email.is_none());
        for (e, p) in [(Some("pas-un-mail"), None), (None, Some("abc"))] {
            assert!(NewGuardian { first_name: "A".into(), last_name: "B".into(), phone: p.map(Into::into), email: e.map(Into::into) }.validate().is_err());
        }
    }
}
