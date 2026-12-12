//! Provisionnement d'un établissement : rôle PostgreSQL dédié → base → migrations → données de référence →
//! administrateur initial → activation. Chaque étape est idempotente : un job interrompu ou relancé reprend sans dégât.
use std::path::{Path, PathBuf};

use ecm_auth::token::generate_token;
use ecm_core::error::AppError;
use serde_json::Value;
use sqlx::{postgres::PgPoolOptions, PgPool};
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use crate::audit;

const MAX_ATTEMPTS: i32 = 5;

#[derive(Clone, Debug)]
pub struct ProvisioningConfig {
    /// Connexion d'un rôle autorisé à créer rôles et bases (jamais exposée à l'API).
    pub admin_url: String,
    /// Hôte/port que l'API utilisera pour joindre les bases tenant.
    pub db_host: String,
    pub db_port: u16,
    /// Répertoire des secrets (0600), partagé avec l'API : `file:<secrets_dir>/<tenant>.url`.
    pub secrets_dir: PathBuf,
}

#[derive(Debug)]
pub enum Outcome {
    Succeeded { tenant_id: Uuid },
    Failed { tenant_id: Uuid, error: String, final_failure: bool },
}

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

fn io(e: std::io::Error) -> AppError {
    AppError::Internal(e.to_string())
}

/// Identifiants SQL générés par nos soins (hex) : on vérifie malgré tout le jeu de caractères avant de citer.
fn ident(s: &str) -> Result<String, AppError> {
    if !s.is_empty() && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_') {
        Ok(format!("\"{s}\""))
    } else {
        Err(AppError::Internal("identifiant SQL invalide".into()))
    }
}

async fn write_secret(path: &Path, content: &str) -> Result<(), AppError> {
    let tmp = path.with_extension("tmp");
    let mut opts = tokio::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    opts.mode(0o600);
    let mut f = opts.open(&tmp).await.map_err(io)?;
    f.write_all(content.as_bytes()).await.map_err(io)?;
    f.flush().await.map_err(io)?;
    drop(f);
    tokio::fs::rename(&tmp, path).await.map_err(io)
}

async fn set_step(control: &PgPool, job_id: Option<Uuid>, step: &str) -> Result<(), AppError> {
    if let Some(id) = job_id {
        sqlx::query("UPDATE provisioning_jobs SET step = $2, updated_at = now() WHERE id = $1").bind(id).bind(step).execute(control).await.map_err(db)?;
    }
    Ok(())
}

fn text<'a>(payload: &'a Value, key: &str) -> Result<&'a str, AppError> {
    payload[key].as_str().ok_or_else(|| AppError::Internal(format!("payload de job incomplet : {key}")))
}

pub async fn provision_tenant(control: &PgPool, cfg: &ProvisioningConfig, job_id: Option<Uuid>, tenant_id: Uuid, payload: &Value) -> Result<(), AppError> {
    let name = format!("ecm_t_{}", tenant_id.simple());
    let (qname, pw_path, url_path) = (ident(&name)?, cfg.secrets_dir.join(format!("{tenant_id}.pw")), cfg.secrets_dir.join(format!("{tenant_id}.url")));
    tokio::fs::create_dir_all(&cfg.secrets_dir).await.map_err(io)?;
    let admin = PgPoolOptions::new().max_connections(1).connect(&cfg.admin_url).await.map_err(db)?;

    // 1. Rôle dédié, mot de passe généré et conservé uniquement dans le répertoire de secrets.
    set_step(control, job_id, "create_role").await?;
    let password = match tokio::fs::read_to_string(&pw_path).await {
        Ok(p) if !p.trim().is_empty() => p.trim().to_owned(),
        _ => {
            let p = generate_token();
            write_secret(&pw_path, &p).await?;
            p
        }
    };
    let exists: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)").bind(&name).fetch_one(&admin).await.map_err(db)?;
    let verb = if exists { "ALTER" } else { "CREATE" };
    sqlx::query(&format!("{verb} ROLE {qname} WITH LOGIN PASSWORD '{password}'")).execute(&admin).await.map_err(db)?;

    // 2. Base dédiée : seul son propriétaire peut s'y connecter.
    set_step(control, job_id, "create_database").await?;
    let db_exists: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)").bind(&name).fetch_one(&admin).await.map_err(db)?;
    if !db_exists {
        sqlx::query(&format!("CREATE DATABASE {qname} OWNER {qname} ENCODING 'UTF8'")).execute(&admin).await.map_err(db)?;
    }
    sqlx::query(&format!("REVOKE ALL ON DATABASE {qname} FROM PUBLIC")).execute(&admin).await.map_err(db)?;
    admin.close().await;

    // 3. Migrations puis données de référence (rejouables).
    let url = format!("postgres://{name}:{password}@{}:{}/{name}", cfg.db_host, cfg.db_port);
    let tenant = PgPoolOptions::new().max_connections(1).connect(&url).await.map_err(db)?;
    set_step(control, job_id, "migrate").await?;
    sqlx::migrate!("../../../database/tenant/migrations").run(&tenant).await.map_err(|e| AppError::Internal(e.to_string()))?;
    set_step(control, job_id, "seed").await?;
    sqlx::raw_sql(include_str!("../../../../database/tenant/seeds/default_roles.sql")).execute(&tenant).await.map_err(db)?;
    sqlx::raw_sql(include_str!("../../../../database/tenant/seeds/default_permissions.sql")).execute(&tenant).await.map_err(db)?;

    // 4. Administrateur initial (hash fourni à la demande ; déjà créé = rien à faire).
    set_step(control, job_id, "create_admin").await?;
    let email = text(payload, "admin_email")?;
    let has_admin: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($1))").bind(email).fetch_one(&tenant).await.map_err(db)?;
    if !has_admin {
        match ecm_auth::service::create_user_with_hash(&tenant, email, text(payload, "admin_password_hash")?, text(payload, "admin_first_name")?, text(payload, "admin_last_name")?, "school_admin").await {
            Ok(_) | Err(AppError::Conflict(_)) => {}
            Err(e) => return Err(e),
        }
    }
    tenant.close().await;

    // 5. Activation : le secret n'est publié qu'à la toute fin, puis l'établissement devient résolvable.
    set_step(control, job_id, "activate").await?;
    write_secret(&url_path, &url).await?;
    let mut tx = control.begin().await.map_err(db)?;
    sqlx::query(
        "INSERT INTO tenant_databases (tenant_id, db_name, host, port, secret_ref) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (tenant_id) DO UPDATE SET db_name = EXCLUDED.db_name, host = EXCLUDED.host, port = EXCLUDED.port, secret_ref = EXCLUDED.secret_ref",
    )
    .bind(tenant_id)
    .bind(&name)
    .bind(&cfg.db_host)
    .bind(cfg.db_port as i32)
    .bind(format!("file:{}", url_path.display()))
    .execute(&mut *tx)
    .await
    .map_err(db)?;
    sqlx::query(
        "INSERT INTO subscriptions (tenant_id, plan_id, status, ends_at)
         SELECT $1, id, 'trial', now() + interval '30 days' FROM subscription_plans WHERE code = $2
            AND NOT EXISTS (SELECT 1 FROM subscriptions WHERE tenant_id = $1)",
    )
    .bind(tenant_id)
    .bind(text(payload, "plan_code")?)
    .execute(&mut *tx)
    .await
    .map_err(db)?;
    sqlx::query("UPDATE tenants SET status = 'active', updated_at = now() WHERE id = $1 AND status = 'provisioning'").bind(tenant_id).execute(&mut *tx).await.map_err(db)?;
    if let Some(id) = job_id {
        sqlx::query("UPDATE provisioning_jobs SET status = 'succeeded', step = 'done', last_error = NULL, updated_at = now() WHERE id = $1").bind(id).execute(&mut *tx).await.map_err(db)?;
    }
    tx.commit().await.map_err(db)?;
    Ok(())
}

/// Prend le prochain job (FOR UPDATE SKIP LOCKED : plusieurs workers sans collision ; un job « running » figé
/// depuis plus de 10 min est repris), l'exécute, puis le termine ou le reprogramme avec délai croissant.
pub async fn process_next(control: &PgPool, cfg: &ProvisioningConfig) -> Result<Option<Outcome>, AppError> {
    let job: Option<(Uuid, Uuid, i32, Value)> = sqlx::query_as(
        "UPDATE provisioning_jobs SET status = 'running', attempts = attempts + 1, updated_at = now()
          WHERE id = (SELECT id FROM provisioning_jobs
                       WHERE (status = 'queued' AND run_after <= now()) OR (status = 'running' AND updated_at < now() - interval '10 minutes')
                       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
          RETURNING id, tenant_id, attempts, payload",
    )
    .fetch_optional(control)
    .await
    .map_err(db)?;
    let Some((job_id, tenant_id, attempts, payload)) = job else { return Ok(None) };

    match provision_tenant(control, cfg, Some(job_id), tenant_id, &payload).await {
        Ok(()) => {
            audit::record(control, None, Some(tenant_id), "platform.tenant.provisioned", "tenant", Some(tenant_id.to_string()), true, None, None).await;
            Ok(Some(Outcome::Succeeded { tenant_id }))
        }
        Err(e) => {
            let msg = e.to_string();
            let final_failure = attempts >= MAX_ATTEMPTS;
            sqlx::query(
                "UPDATE provisioning_jobs SET status = CASE WHEN $3 THEN 'failed' ELSE 'queued' END, last_error = $2,
                        run_after = now() + make_interval(secs => $4), updated_at = now() WHERE id = $1",
            )
            .bind(job_id)
            .bind(&msg)
            .bind(final_failure)
            .bind((attempts * 30) as f64)
            .execute(control)
            .await
            .map_err(db)?;
            tracing::error!(%tenant_id, attempts, error = %msg, "provisionnement en échec");
            audit::record(control, None, Some(tenant_id), "platform.tenant.provisioning_failed", "tenant", Some(tenant_id.to_string()), false, None, Some(&msg)).await;
            Ok(Some(Outcome::Failed { tenant_id, error: msg, final_failure }))
        }
    }
}
