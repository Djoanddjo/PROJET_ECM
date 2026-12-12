//! Authentification des utilisateurs de la plateforme (Control Plane) : mêmes garanties que côté tenant.
use std::collections::BTreeSet;

use ecm_auth::{
    password::{self, MAX_PASSWORD_LEN},
    token::{generate_token, hash_token},
};
use ecm_core::error::AppError;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::audit;

const MAX_FAILED: i32 = 5;
const LOCK_MINUTES: i32 = 15;
const SESSION_TTL_SECS: i64 = 8 * 3600;
const IDLE_HOURS: i32 = 2;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Clone, Serialize)]
pub struct PlatformUser {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub permissions: BTreeSet<String>,
}

impl PlatformUser {
    pub fn require(&self, permission: &str) -> Result<(), AppError> {
        if self.permissions.contains(permission) { Ok(()) } else { Err(AppError::Forbidden) }
    }
}

pub struct Meta<'a> {
    pub request_id: Option<&'a str>,
    pub ip: Option<&'a str>,
    pub user_agent: Option<&'a str>,
}

pub struct LoginOutput {
    pub token: String,
    pub user: PlatformUser,
    pub max_age_secs: i64,
}

#[derive(sqlx::FromRow)]
struct Row {
    id: Uuid,
    email: String,
    password_hash: String,
    full_name: String,
    status: String,
    locked: bool,
}

async fn permissions(pool: &PgPool, user_id: Uuid) -> Result<BTreeSet<String>, AppError> {
    let rows: Vec<(String,)> = sqlx::query_as(
        "SELECT DISTINCT p.code FROM platform_user_roles ur
           JOIN platform_role_permissions rp ON rp.role_id = ur.role_id
           JOIN platform_permissions p ON p.id = rp.permission_id WHERE ur.user_id = $1",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    Ok(rows.into_iter().map(|(c,)| c).collect())
}

pub async fn login(pool: &PgPool, email: &str, pw: &str, meta: &Meta<'_>) -> Result<LoginOutput, AppError> {
    let row: Option<Row> = sqlx::query_as(
        "SELECT id, email, password_hash, full_name, status, (locked_until IS NOT NULL AND locked_until > now()) AS locked
           FROM platform_users WHERE lower(email) = lower($1)",
    )
    .bind(email.trim())
    .fetch_optional(pool)
    .await
    .map_err(db)?;

    let Some(user) = row else {
        password::verify_dummy_async(pw.to_owned()).await;
        audit::record(pool, None, None, "platform.auth.login", "session", None, false, meta.request_id, Some("unknown_user")).await;
        return Err(AppError::Unauthorized);
    };
    if user.status != "active" || user.locked {
        audit::record(pool, Some(user.id), None, "platform.auth.login", "session", None, false, meta.request_id, Some("inactive_or_locked")).await;
        return Err(AppError::Unauthorized);
    }
    if !password::verify_password_async(pw.to_owned(), user.password_hash.clone()).await {
        sqlx::query(
            "UPDATE platform_users SET failed_login_attempts = failed_login_attempts + 1,
                    locked_until = CASE WHEN failed_login_attempts + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE locked_until END
              WHERE id = $1",
        )
        .bind(user.id)
        .bind(MAX_FAILED)
        .bind(LOCK_MINUTES)
        .execute(pool)
        .await
        .map_err(db)?;
        audit::record(pool, Some(user.id), None, "platform.auth.login", "session", None, false, meta.request_id, Some("bad_password")).await;
        return Err(AppError::Unauthorized);
    }
    sqlx::query("UPDATE platform_users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1").bind(user.id).execute(pool).await.map_err(db)?;

    let token = generate_token();
    sqlx::query("INSERT INTO platform_sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(secs => $5))")
        .bind(user.id)
        .bind(hash_token(&token))
        .bind(meta.ip)
        .bind(meta.user_agent)
        .bind(SESSION_TTL_SECS as f64)
        .execute(pool)
        .await
        .map_err(db)?;
    audit::record(pool, Some(user.id), None, "platform.auth.login", "session", None, true, meta.request_id, None).await;
    Ok(LoginOutput {
        token,
        max_age_secs: SESSION_TTL_SECS,
        user: PlatformUser { id: user.id, email: user.email, full_name: user.full_name, permissions: permissions(pool, user.id).await? },
    })
}

pub async fn authenticate(pool: &PgPool, token: &str) -> Result<PlatformUser, AppError> {
    let row: Option<(Uuid, Uuid, String, String)> = sqlx::query_as(
        "SELECT s.id, u.id, u.email, u.full_name FROM platform_sessions s JOIN platform_users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()
            AND s.last_seen_at > now() - make_interval(hours => $2) AND u.status = 'active'",
    )
    .bind(hash_token(token))
    .bind(IDLE_HOURS)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    let (session_id, id, email, full_name) = row.ok_or(AppError::Unauthorized)?;
    sqlx::query("UPDATE platform_sessions SET last_seen_at = now() WHERE id = $1 AND last_seen_at < now() - interval '5 minutes'").bind(session_id).execute(pool).await.map_err(db)?;
    Ok(PlatformUser { id, email, full_name, permissions: permissions(pool, id).await? })
}

pub async fn logout(pool: &PgPool, token: &str, user_id: Uuid, request_id: Option<&str>) -> Result<(), AppError> {
    sqlx::query("UPDATE platform_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL").bind(hash_token(token)).execute(pool).await.map_err(db)?;
    audit::record(pool, Some(user_id), None, "platform.auth.logout", "session", None, true, request_id, None).await;
    Ok(())
}

/// Amorçage (CLI `create_platform_admin`).
pub async fn create_platform_user(pool: &PgPool, email: &str, pw: &str, full_name: &str, role_code: &str) -> Result<Uuid, AppError> {
    let email = email.trim();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::validation("email", "Adresse e-mail invalide."));
    }
    if pw.chars().count() > MAX_PASSWORD_LEN {
        return Err(AppError::validation("password", "Mot de passe trop long."));
    }
    password::validate_policy(pw)?;
    let hash = password::hash_password(pw)?;
    let mut tx = pool.begin().await.map_err(db)?;
    let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as("INSERT INTO platform_users (email, password_hash, full_name) VALUES ($1,$2,$3) RETURNING id")
        .bind(email)
        .bind(&hash)
        .bind(full_name.trim())
        .fetch_one(&mut *tx)
        .await;
    let (id,) = match inserted {
        Ok(r) => r,
        Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => return Err(AppError::Conflict("Cette adresse e-mail est déjà utilisée.".into())),
        Err(e) => return Err(db(e)),
    };
    let r = sqlx::query("INSERT INTO platform_user_roles (user_id, role_id) SELECT $1, id FROM platform_roles WHERE code = $2").bind(id).bind(role_code).execute(&mut *tx).await.map_err(db)?;
    if r.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("rôle `{role_code}` (appliquez les seeds du Control Plane)")));
    }
    tx.commit().await.map_err(db)?;
    Ok(id)
}
