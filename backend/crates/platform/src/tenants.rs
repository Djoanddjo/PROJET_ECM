//! Demandes de création d'établissement et administration (liste, relance, suspension).
use chrono::{DateTime, Utc};
use ecm_auth::password;
use ecm_core::{error::AppError, validation::Check};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

const RESERVED: [&str; 12] = ["www", "api", "app", "admin", "platform", "mail", "smtp", "static", "assets", "status", "support", "demo-internal"];

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct TenantSummary {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub job_status: Option<String>,
    pub job_step: Option<String>,
    pub job_attempts: Option<i32>,
    pub last_error: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct NewTenantAdmin {
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct NewTenant {
    pub slug: String,
    pub name: String,
    pub plan_code: String,
    pub admin: NewTenantAdmin,
}

impl NewTenant {
    pub fn validate(mut self) -> Result<Self, AppError> {
        let mut c = Check::default();
        self.slug = self.slug.trim().to_lowercase();
        let ok = (2..=62).contains(&self.slug.len())
            && self.slug.chars().all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '-')
            && !self.slug.starts_with('-')
            && !self.slug.ends_with('-');
        if !ok {
            c.fail("slug", "2 à 62 caractères : lettres minuscules, chiffres et tirets (sans tiret en début ou fin).");
        } else if RESERVED.contains(&self.slug.as_str()) {
            c.fail("slug", "Ce nom est réservé.");
        }
        self.name = c.text("name", &self.name, 2, 150);
        self.plan_code = c.text("plan_code", &self.plan_code, 1, 50);
        self.admin.email = c.text("admin.email", &self.admin.email, 3, 254).to_lowercase();
        if !self.admin.email.contains('@') {
            c.fail("admin.email", "Adresse e-mail invalide.");
        }
        self.admin.first_name = c.text("admin.first_name", &self.admin.first_name, 1, 100);
        self.admin.last_name = c.text("admin.last_name", &self.admin.last_name, 1, 100);
        if let Err(AppError::Validation(v)) = password::validate_policy(&self.admin.password) {
            for e in v {
                c.fail("admin.password", &e.message);
            }
        }
        c.done()?;
        Ok(self)
    }
}

const SUMMARY: &str = "SELECT t.id, t.slug, t.name, t.status, t.created_at, j.status AS job_status, j.step AS job_step,
    j.attempts AS job_attempts, j.last_error FROM tenants t LEFT JOIN provisioning_jobs j ON j.tenant_id = t.id";

pub async fn list(pool: &PgPool) -> Result<Vec<TenantSummary>, AppError> {
    sqlx::query_as(&format!("{SUMMARY} ORDER BY t.created_at DESC LIMIT 500")).fetch_all(pool).await.map_err(db)
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<TenantSummary, AppError> {
    sqlx::query_as(&format!("{SUMMARY} WHERE t.id = $1")).bind(id).fetch_optional(pool).await.map_err(db)?.ok_or_else(|| AppError::NotFound("établissement".into()))
}

/// Crée l'établissement (statut `provisioning`) et son job, dans une seule transaction. Le worker fait le reste.
/// Le mot de passe initial est haché ici : seul le hash est conservé dans le job.
pub async fn request(pool: &PgPool, new: NewTenant) -> Result<TenantSummary, AppError> {
    let new = new.validate()?;
    let pw = new.admin.password.clone();
    let hash = tokio::task::spawn_blocking(move || password::hash_password(&pw)).await.map_err(|e| AppError::Internal(e.to_string()))??;

    let mut tx = pool.begin().await.map_err(db)?;
    let plan: Option<(Uuid,)> = sqlx::query_as("SELECT id FROM subscription_plans WHERE code = $1 AND is_active").bind(&new.plan_code).fetch_optional(&mut *tx).await.map_err(db)?;
    if plan.is_none() {
        return Err(AppError::validation("plan_code", "Offre inconnue."));
    }
    let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as("INSERT INTO tenants (slug, name, status) VALUES ($1,$2,'provisioning') RETURNING id").bind(&new.slug).bind(&new.name).fetch_one(&mut *tx).await;
    let (id,) = match inserted {
        Ok(r) => r,
        Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => return Err(AppError::Conflict("Ce nom d'établissement est déjà utilisé.".into())),
        Err(e) => return Err(db(e)),
    };
    let payload = serde_json::json!({
        "plan_code": new.plan_code, "admin_email": new.admin.email, "admin_first_name": new.admin.first_name,
        "admin_last_name": new.admin.last_name, "admin_password_hash": hash,
    });
    sqlx::query("INSERT INTO provisioning_jobs (tenant_id, idempotency_key, payload) VALUES ($1, $2, $3)")
        .bind(id)
        .bind(format!("create-tenant:{id}"))
        .bind(payload)
        .execute(&mut *tx)
        .await
        .map_err(db)?;
    tx.commit().await.map_err(db)?;
    get(pool, id).await
}

/// Relance un provisionnement en échec définitif (les étapes sont idempotentes).
pub async fn retry(pool: &PgPool, id: Uuid) -> Result<TenantSummary, AppError> {
    let r = sqlx::query("UPDATE provisioning_jobs SET status = 'queued', attempts = 0, run_after = now(), last_error = NULL, updated_at = now() WHERE tenant_id = $1 AND status = 'failed'")
        .bind(id)
        .execute(pool)
        .await
        .map_err(db)?;
    if r.rows_affected() == 0 {
        get(pool, id).await?; // NotFound si inconnu
        return Err(AppError::Conflict("Aucun provisionnement en échec pour cet établissement.".into()));
    }
    get(pool, id).await
}

/// `active` ⇄ `suspended`. Un tenant suspendu n'est plus résolu : plus aucune connexion ni requête.
pub async fn set_suspended(pool: &PgPool, id: Uuid, suspend: bool) -> Result<TenantSummary, AppError> {
    let (from, to) = if suspend { ("active", "suspended") } else { ("suspended", "active") };
    let r = sqlx::query("UPDATE tenants SET status = $3, updated_at = now() WHERE id = $1 AND status = $2").bind(id).bind(from).bind(to).execute(pool).await.map_err(db)?;
    if r.rows_affected() == 0 {
        let t = get(pool, id).await?;
        return Err(AppError::Conflict(format!("Impossible depuis le statut « {} ».", t.status)));
    }
    get(pool, id).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk(slug: &str, pw: &str) -> NewTenant {
        NewTenant {
            slug: slug.into(), name: "École Acme".into(), plan_code: "starter".into(),
            admin: NewTenantAdmin { email: "Dir@Acme.cm".into(), first_name: "Awa".into(), last_name: "Mbarga".into(), password: pw.into() },
        }
    }

    #[test]
    fn slug_rules_and_normalisation() {
        let ok = mk(" Acme-1 ", "MotDePasse2026ok").validate().unwrap();
        assert_eq!((ok.slug.as_str(), ok.admin.email.as_str()), ("acme-1", "dir@acme.cm"));
        for bad in ["a", "-acme", "acme-", "ac me", "acmé", "www", "platform", ""] {
            assert!(mk(bad, "MotDePasse2026ok").validate().is_err(), "{bad}");
        }
        assert!(mk("acme", "court1").validate().is_err());
    }
}
