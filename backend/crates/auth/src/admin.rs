//! Gestion des comptes d'un établissement (administration).
//!
//! Garde-fous :
//! - **pas d'élévation de privilèges** : on ne peut attribuer un rôle, ni agir sur un compte, que si les permissions
//!   visées sont un sous-ensemble des siennes ;
//! - **pas d'auto-modification** de ses propres rôles, statut ou mot de passe (hors changement de mot de passe) ;
//! - un compte créé ou réinitialisé reçoit un mot de passe temporaire (affiché une seule fois) à changer à la première connexion ;
//! - suspension et réinitialisation révoquent aussitôt toutes les sessions du compte.
use std::collections::BTreeSet;

use chrono::{DateTime, Utc};
use ecm_core::{error::AppError, validation::Check};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    password::{self, MAX_PASSWORD_LEN},
    permissions::AuthUser,
    service::load_permissions,
    token::generate_token,
};

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct UserSummary {
    pub id: Uuid,
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub status: String,
    pub must_change_password: bool,
    pub last_login_at: Option<DateTime<Utc>>,
    pub roles: Vec<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct RoleInfo {
    pub code: String,
    pub name: String,
    pub permission_count: i64,
}

#[derive(Debug, Deserialize)]
pub struct NewUserRequest {
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub roles: Vec<String>,
    /// Omis : un mot de passe temporaire est généré et renvoyé une seule fois.
    pub password: Option<String>,
}

fn temporary_password() -> String {
    loop {
        let t: String = generate_token().chars().take(20).collect();
        if password::validate_policy(&t).is_ok() {
            return t;
        }
    }
}

async fn hash(pw: String) -> Result<String, AppError> {
    tokio::task::spawn_blocking(move || password::hash_password(&pw)).await.map_err(|e| AppError::Internal(e.to_string()))?
}

fn like(q: &str) -> String {
    format!("%{}%", q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))
}

pub async fn list_roles(pool: &PgPool) -> Result<Vec<RoleInfo>, AppError> {
    sqlx::query_as(
        "SELECT r.code, r.name, count(rp.permission_id) AS permission_count FROM roles r
           LEFT JOIN role_permissions rp ON rp.role_id = r.id GROUP BY r.id ORDER BY r.name",
    )
    .fetch_all(pool)
    .await
    .map_err(db)
}

pub async fn list_users(pool: &PgPool, q: Option<&str>, page: u32, per_page: u32) -> Result<(Vec<UserSummary>, u64), AppError> {
    let pattern = q.map(str::trim).filter(|s| !s.is_empty()).map(like);
    let (total,): (i64,) = sqlx::query_as("SELECT count(*) FROM users u WHERE ($1::text IS NULL OR u.email ILIKE $1 OR u.first_name ILIKE $1 OR u.last_name ILIKE $1)")
        .bind(&pattern)
        .fetch_one(pool)
        .await
        .map_err(db)?;
    let rows = sqlx::query_as(
        "SELECT u.id, u.email, u.first_name, u.last_name, u.status, u.must_change_password, u.last_login_at,
                COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), ARRAY[]::text[]) AS roles
           FROM users u
           LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.scope_type IS NULL
           LEFT JOIN roles r ON r.id = ur.role_id
          WHERE ($1::text IS NULL OR u.email ILIKE $1 OR u.first_name ILIKE $1 OR u.last_name ILIKE $1)
          GROUP BY u.id ORDER BY lower(u.last_name), lower(u.first_name), u.id LIMIT $2 OFFSET $3",
    )
    .bind(&pattern)
    .bind(per_page as i64)
    .bind(((page.max(1) - 1) as i64) * per_page as i64)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    Ok((rows, total as u64))
}

pub async fn get_user(pool: &PgPool, id: Uuid) -> Result<UserSummary, AppError> {
    let (rows, _) = list_users_by_id(pool, id).await?;
    rows.into_iter().next().ok_or_else(|| AppError::NotFound("utilisateur".into()))
}

async fn list_users_by_id(pool: &PgPool, id: Uuid) -> Result<(Vec<UserSummary>, u64), AppError> {
    let rows = sqlx::query_as(
        "SELECT u.id, u.email, u.first_name, u.last_name, u.status, u.must_change_password, u.last_login_at,
                COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), ARRAY[]::text[]) AS roles
           FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.scope_type IS NULL LEFT JOIN roles r ON r.id = ur.role_id
          WHERE u.id = $1 GROUP BY u.id",
    )
    .bind(id)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    let n = rows.len() as u64;
    Ok((rows, n))
}

/// Les rôles demandés doivent exister et leurs permissions être couvertes par celles de l'acteur.
async fn check_grantable(pool: &PgPool, actor: &AuthUser, roles: &[String]) -> Result<(), AppError> {
    if roles.is_empty() {
        return Err(AppError::validation("roles", "Au moins un rôle est requis."));
    }
    let rows: Vec<(String, Option<String>)> = sqlx::query_as(
        "SELECT r.code, p.code FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id LEFT JOIN permissions p ON p.id = rp.permission_id WHERE r.code = ANY($1)",
    )
    .bind(roles)
    .fetch_all(pool)
    .await
    .map_err(db)?;
    let found: BTreeSet<&str> = rows.iter().map(|(r, _)| r.as_str()).collect();
    if let Some(unknown) = roles.iter().find(|r| !found.contains(r.as_str())) {
        return Err(AppError::validation("roles", &format!("Rôle inconnu : {unknown}.")));
    }
    if rows.iter().filter_map(|(_, p)| p.as_deref()).any(|p| !actor.can(p)) {
        return Err(AppError::Forbidden); // élévation de privilèges
    }
    Ok(())
}

/// Cible modifiable : existe, n'est pas l'acteur, et ses permissions actuelles sont couvertes par celles de l'acteur.
async fn check_manageable(pool: &PgPool, actor: &AuthUser, target: Uuid) -> Result<(), AppError> {
    if target == actor.id {
        return Err(AppError::Conflict("Vous ne pouvez pas modifier votre propre compte ici.".into()));
    }
    let exists: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE id = $1)").bind(target).fetch_one(pool).await.map_err(db)?;
    if !exists {
        return Err(AppError::NotFound("utilisateur".into()));
    }
    if load_permissions(pool, target).await?.iter().any(|p| !actor.can(p)) {
        return Err(AppError::Forbidden);
    }
    Ok(())
}

async fn revoke_sessions(pool: &PgPool, user_id: Uuid) -> Result<(), AppError> {
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL").bind(user_id).execute(pool).await.map(|_| ()).map_err(db)
}

/// Renvoie l'identifiant et, si aucun mot de passe n'était fourni, le mot de passe temporaire (à ne montrer qu'une fois).
pub async fn create_user(pool: &PgPool, actor: &AuthUser, req: NewUserRequest) -> Result<(Uuid, Option<String>), AppError> {
    let mut c = Check::default();
    let email = c.text("email", &req.email, 3, 254).to_lowercase();
    if !email.is_empty() && !email.split_once('@').is_some_and(|(l, d)| !l.is_empty() && d.contains('.') && !email.contains(' ')) {
        c.fail("email", "Adresse e-mail invalide.");
    }
    let first = c.text("first_name", &req.first_name, 1, 100);
    let last = c.text("last_name", &req.last_name, 1, 100);
    if let Some(p) = &req.password {
        if p.chars().count() > MAX_PASSWORD_LEN {
            c.fail("password", "Mot de passe trop long.");
        } else if let Err(AppError::Validation(v)) = password::validate_policy(p) {
            v.iter().for_each(|e| c.fail("password", &e.message));
        }
    }
    c.done()?;
    let mut roles = req.roles.clone();
    roles.sort();
    roles.dedup();
    check_grantable(pool, actor, &roles).await?;

    let temp = req.password.is_none().then(temporary_password);
    let pw_hash = hash(req.password.unwrap_or_else(|| temp.clone().unwrap_or_default())).await?;
    let mut tx = pool.begin().await.map_err(db)?;
    let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
        "INSERT INTO users (email, password_hash, first_name, last_name, must_change_password) VALUES ($1,$2,$3,$4,TRUE) RETURNING id",
    )
    .bind(&email)
    .bind(&pw_hash)
    .bind(&first)
    .bind(&last)
    .fetch_one(&mut *tx)
    .await;
    let (id,) = match inserted {
        Ok(r) => r,
        Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => return Err(AppError::Conflict("Cette adresse e-mail est déjà utilisée.".into())),
        Err(e) => return Err(db(e)),
    };
    sqlx::query("INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = ANY($2)").bind(id).bind(&roles).execute(&mut *tx).await.map_err(db)?;
    tx.commit().await.map_err(db)?;
    Ok((id, temp))
}

pub async fn update_user(pool: &PgPool, actor: &AuthUser, id: Uuid, first_name: Option<String>, last_name: Option<String>, status: Option<String>) -> Result<(), AppError> {
    check_manageable(pool, actor, id).await?;
    let mut c = Check::default();
    let first = first_name.as_deref().map(|v| c.text("first_name", v, 1, 100));
    let last = last_name.as_deref().map(|v| c.text("last_name", v, 1, 100));
    if status.as_deref().is_some_and(|s| s != "active" && s != "suspended") {
        c.fail("status", "Valeurs : active, suspended.");
    }
    c.done()?;
    sqlx::query(
        "UPDATE users SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name), status = COALESCE($4, status),
                failed_login_attempts = CASE WHEN $4 = 'active' THEN 0 ELSE failed_login_attempts END,
                locked_until = CASE WHEN $4 = 'active' THEN NULL ELSE locked_until END, updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(first)
    .bind(last)
    .bind(&status)
    .execute(pool)
    .await
    .map_err(db)?;
    if status.as_deref() == Some("suspended") {
        revoke_sessions(pool, id).await?;
    }
    Ok(())
}

/// Remplace les rôles globaux du compte (les rôles limités à un campus/une ressource ne sont pas touchés).
pub async fn set_roles(pool: &PgPool, actor: &AuthUser, id: Uuid, mut roles: Vec<String>) -> Result<(), AppError> {
    check_manageable(pool, actor, id).await?;
    roles.sort();
    roles.dedup();
    check_grantable(pool, actor, &roles).await?;
    let mut tx = pool.begin().await.map_err(db)?;
    sqlx::query("DELETE FROM user_roles WHERE user_id = $1 AND scope_type IS NULL").bind(id).execute(&mut *tx).await.map_err(db)?;
    sqlx::query("INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = ANY($2)").bind(id).bind(&roles).execute(&mut *tx).await.map_err(db)?;
    tx.commit().await.map_err(db)
}

/// Nouveau mot de passe temporaire (affiché une seule fois) ; déverrouille le compte et coupe toutes ses sessions.
pub async fn reset_password(pool: &PgPool, actor: &AuthUser, id: Uuid) -> Result<String, AppError> {
    check_manageable(pool, actor, id).await?;
    let temp = temporary_password();
    let h = hash(temp.clone()).await?;
    sqlx::query("UPDATE users SET password_hash = $2, must_change_password = TRUE, failed_login_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(h)
        .execute(pool)
        .await
        .map_err(db)?;
    revoke_sessions(pool, id).await?;
    Ok(temp)
}

/// Changement de son propre mot de passe : exige l'actuel ; coupe les AUTRES sessions, conserve la session courante.
pub async fn change_own_password(pool: &PgPool, user: &AuthUser, current_token_hash: &str, current: &str, new: &str) -> Result<(), AppError> {
    let stored: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1").bind(user.id).fetch_one(pool).await.map_err(db)?;
    if !password::verify_password_async(current.to_owned(), stored).await {
        return Err(AppError::validation("current_password", "Mot de passe actuel incorrect."));
    }
    if new.chars().count() > MAX_PASSWORD_LEN {
        return Err(AppError::validation("new_password", "Mot de passe trop long."));
    }
    password::validate_policy(new).map_err(|e| match e {
        AppError::Validation(v) => AppError::Validation(v.into_iter().map(|f| ecm_core::error::FieldError { field: "new_password".into(), message: f.message }).collect()),
        other => other,
    })?;
    if new == current {
        return Err(AppError::validation("new_password", "Le nouveau mot de passe doit différer de l'actuel."));
    }
    let h = hash(new.to_owned()).await?;
    sqlx::query("UPDATE users SET password_hash = $2, must_change_password = FALSE, password_changed_at = now(), updated_at = now() WHERE id = $1").bind(user.id).bind(h).execute(pool).await.map_err(db)?;
    sqlx::query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND token_hash <> $2 AND revoked_at IS NULL").bind(user.id).bind(current_token_hash).execute(pool).await.map_err(db)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temporary_passwords_satisfy_policy_and_differ() {
        let (a, b) = (temporary_password(), temporary_password());
        assert!(password::validate_policy(&a).is_ok() && a.len() == 20);
        assert_ne!(a, b);
    }
}
