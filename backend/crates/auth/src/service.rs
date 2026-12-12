use std::collections::BTreeSet;

use ecm_audit::{record, AuditEvent, Outcome};
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    password::{self, MAX_PASSWORD_LEN},
    permissions::AuthUser,
    token::{generate_token, hash_token},
};

const MAX_FAILED_ATTEMPTS: i32 = 5;
const LOCK_MINUTES: i32 = 15;
const SESSION_TTL_SECS: i64 = 12 * 3600;
const SESSION_IDLE_HOURS: i32 = 2;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

pub struct RequestMeta<'a> {
    pub tenant_id: Uuid,
    pub request_id: Option<&'a str>,
    pub ip: Option<&'a str>,
    pub user_agent: Option<&'a str>,
}

pub struct LoginOutput {
    pub token: String,
    pub user: AuthUser,
    pub max_age_secs: i64,
}

#[derive(sqlx::FromRow)]
struct UserRow {
    id: Uuid,
    email: String,
    password_hash: String,
    first_name: String,
    last_name: String,
    status: String,
    locked: bool,
    must_change_password: bool,
}

async fn audit(pool: &PgPool, meta: &RequestMeta<'_>, actor: Option<Uuid>, action: &str, outcome: Outcome, detail: Option<&str>) {
    let event = AuditEvent {
        tenant_id: meta.tenant_id,
        actor_id: actor,
        action,
        resource: "session",
        resource_id: None,
        outcome,
        request_id: meta.request_id,
        ip: meta.ip,
        detail,
    };
    if let Err(e) = record(pool, &event).await {
        tracing::warn!(error = %e, "écriture d'audit impossible");
    }
}

/// Réponse identique (`Unauthorized`) pour e-mail inconnu, mot de passe faux, compte verrouillé ou suspendu.
pub async fn login(pool: &PgPool, email: &str, password: &str, meta: &RequestMeta<'_>) -> Result<LoginOutput, AppError> {
    let row: Option<UserRow> = sqlx::query_as(
        "SELECT id, email, password_hash, first_name, last_name, status,
                (locked_until IS NOT NULL AND locked_until > now()) AS locked, must_change_password
           FROM users WHERE lower(email) = lower($1)",
    )
    .bind(email.trim())
    .fetch_optional(pool)
    .await
    .map_err(db)?;

    let Some(user) = row else {
        password::verify_dummy_async(password.to_owned()).await;
        audit(pool, meta, None, "auth.login", Outcome::Failure, Some("unknown_user")).await;
        return Err(AppError::Unauthorized);
    };

    if user.status != "active" || user.locked {
        audit(pool, meta, Some(user.id), "auth.login", Outcome::Failure, Some("inactive_or_locked")).await;
        return Err(AppError::Unauthorized);
    }

    if !password::verify_password_async(password.to_owned(), user.password_hash.clone()).await {
        sqlx::query(
            "UPDATE users SET failed_login_attempts = failed_login_attempts + 1,
                    locked_until = CASE WHEN failed_login_attempts + 1 >= $2
                                        THEN now() + make_interval(mins => $3) ELSE locked_until END
              WHERE id = $1",
        )
        .bind(user.id)
        .bind(MAX_FAILED_ATTEMPTS)
        .bind(LOCK_MINUTES)
        .execute(pool)
        .await
        .map_err(db)?;
        audit(pool, meta, Some(user.id), "auth.login", Outcome::Failure, Some("bad_password")).await;
        return Err(AppError::Unauthorized);
    }

    sqlx::query("UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1")
        .bind(user.id)
        .execute(pool)
        .await
        .map_err(db)?;

    let token = generate_token();
    sqlx::query(
        "INSERT INTO sessions (user_id, token_hash, ip, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))",
    )
    .bind(user.id)
    .bind(hash_token(&token))
    .bind(meta.ip)
    .bind(meta.user_agent)
    .bind(SESSION_TTL_SECS as f64)
    .execute(pool)
    .await
    .map_err(db)?;

    let permissions = load_permissions(pool, user.id).await?;
    audit(pool, meta, Some(user.id), "auth.login", Outcome::Success, None).await;

    Ok(LoginOutput {
        token,
        max_age_secs: SESSION_TTL_SECS,
        user: AuthUser { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name, permissions, must_change_password: user.must_change_password },
    })
}

/// Seuls les rôles à portée globale accordent des permissions pour l'instant :
/// un rôle limité à un campus ne doit jamais s'élargir à tout l'établissement.
pub(crate) async fn load_permissions(pool: &PgPool, user_id: Uuid) -> Result<BTreeSet<String>, AppError> {
    let rows: Vec<(String,)> = sqlx::query_as(
        "SELECT DISTINCT p.code
           FROM user_roles ur
           JOIN role_permissions rp ON rp.role_id = ur.role_id
           JOIN permissions p ON p.id = rp.permission_id
          WHERE ur.user_id = $1 AND ur.scope_type IS NULL",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    Ok(rows.into_iter().map(|(c,)| c).collect())
}

/// Valide un jeton de session (non révoqué, non expiré, pas inactif depuis plus de 2 h, compte actif).
pub async fn authenticate(pool: &PgPool, token: &str) -> Result<AuthUser, AppError> {
    let hash = hash_token(token);
    let row: Option<(Uuid, Uuid, String, String, String, bool)> = sqlx::query_as(
        "SELECT s.id, u.id, u.email, u.first_name, u.last_name, u.must_change_password
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()
            AND s.last_seen_at > now() - make_interval(hours => $2) AND u.status = 'active'",
    )
    .bind(&hash)
    .bind(SESSION_IDLE_HOURS)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    let (session_id, id, email, first_name, last_name, must_change_password) = row.ok_or(AppError::Unauthorized)?;

    sqlx::query("UPDATE sessions SET last_seen_at = now() WHERE id = $1 AND last_seen_at < now() - interval '5 minutes'")
        .bind(session_id)
        .execute(pool)
        .await
        .map_err(db)?;

    Ok(AuthUser { id, email, first_name, last_name, permissions: load_permissions(pool, id).await?, must_change_password })
}

pub async fn logout(pool: &PgPool, token: &str, user_id: Uuid, meta: &RequestMeta<'_>) -> Result<(), AppError> {
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL")
        .bind(hash_token(token))
        .execute(pool)
        .await
        .map_err(db)?;
    audit(pool, meta, Some(user_id), "auth.logout", Outcome::Success, None).await;
    Ok(())
}

pub struct NewUser<'a> {
    pub email: &'a str,
    pub password: &'a str,
    pub first_name: &'a str,
    pub last_name: &'a str,
    pub role_code: &'a str,
}

/// Utilisé par la CLI `create_admin` et, plus tard, par le provisionnement et l'écran Utilisateurs.
pub async fn create_user(pool: &PgPool, new: &NewUser<'_>) -> Result<Uuid, AppError> {
    let email = new.email.trim();
    if email.is_empty() || !email.contains('@') || email.len() > 254 {
        return Err(AppError::validation("email", "Adresse e-mail invalide."));
    }
    if new.password.chars().count() > MAX_PASSWORD_LEN {
        return Err(AppError::validation("password", "Mot de passe trop long."));
    }
    password::validate_policy(new.password)?;
    let hash = password::hash_password(new.password)?;

    create_user_with_hash(pool, email, &hash, new.first_name, new.last_name, new.role_code).await
}

/// Variante pour un hash déjà calculé (provisionnement : le mot de passe en clair n'est jamais stocké).
pub async fn create_user_with_hash(pool: &PgPool, email: &str, hash: &str, first_name: &str, last_name: &str, role_code: &str) -> Result<Uuid, AppError> {
    let mut tx = pool.begin().await.map_err(db)?;
    let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
        "INSERT INTO users (email, password_hash, first_name, last_name) VALUES ($1,$2,$3,$4) RETURNING id",
    )
    .bind(email)
    .bind(hash)
    .bind(first_name.trim())
    .bind(last_name.trim())
    .fetch_one(&mut *tx)
    .await;
    let (user_id,) = match inserted {
        Ok(r) => r,
        Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => {
            return Err(AppError::Conflict("Cette adresse e-mail est déjà utilisée.".into()));
        }
        Err(e) => return Err(db(e)),
    };
    let assigned = sqlx::query("INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2")
        .bind(user_id)
        .bind(role_code)
        .execute(&mut *tx)
        .await
        .map_err(db)?;
    if assigned.rows_affected() == 0 {
        return Err(AppError::NotFound(format!("rôle `{}`", role_code)));
    }
    tx.commit().await.map_err(db)?;
    Ok(user_id)
}
