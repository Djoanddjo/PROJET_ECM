//! Responsables légaux et création des accès au portail (côté personnel).
use axum::{
    extract::{Extension, Path, Query},
    http::{header, StatusCode},
    routing::{delete, get, post},
    Json, Router,
};
use ecm_auth::admin::{self, NewUserRequest};
use ecm_core::{error::AppError, response::Envelope};
use ecm_portal::guardians::{self, GuardianView, LinkedGuardian, NewGuardian, Relationship};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/guardians", get(search).post(create))
        .route("/guardians/{id}/portal-account", post(guardian_account))
        .route("/students/{id}/guardians", get(list_for_student).post(link))
        .route("/students/{id}/guardians/{guardian_id}", delete(unlink))
        .route("/students/{id}/portal-account", post(student_account))
}

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

#[derive(Deserialize)]
struct SearchQuery {
    q: Option<String>,
}

async fn search(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(q): Query<SearchQuery>) -> Result<Json<Envelope<Vec<GuardianView>>>, ApiError> {
    u.require("students.student.read")?;
    Ok(ok(guardians::search(&ctx.pool, q.q.as_deref()).await?))
}

async fn create(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewGuardian>) -> Result<(StatusCode, Json<Envelope<GuardianView>>), ApiError> {
    u.require("students.student.update")?;
    let g = guardians::create(&ctx.pool, b).await?;
    audit(&ctx, &u, "guardians.guardian.create", "guardian", g.id, None).await;
    Ok((StatusCode::CREATED, ok(g)))
}

async fn list_for_student(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<Vec<LinkedGuardian>>>, ApiError> {
    u.require("students.student.read")?;
    Ok(ok(guardians::list_for_student(&ctx.pool, id).await?))
}

#[derive(Deserialize)]
struct LinkRequest {
    guardian_id: Uuid,
    relationship: Relationship,
    #[serde(default)]
    is_primary: bool,
}

async fn link(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<LinkRequest>) -> Result<Json<Envelope<Vec<LinkedGuardian>>>, ApiError> {
    u.require("students.student.update")?;
    guardians::link(&ctx.pool, id, b.guardian_id, b.relationship, b.is_primary).await?;
    audit(&ctx, &u, "guardians.link", "student", id, Some(&b.guardian_id.to_string())).await;
    Ok(ok(guardians::list_for_student(&ctx.pool, id).await?))
}

async fn unlink(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path((id, guardian_id)): Path<(Uuid, Uuid)>) -> Result<StatusCode, ApiError> {
    u.require("students.student.update")?;
    guardians::unlink(&ctx.pool, id, guardian_id).await?;
    audit(&ctx, &u, "guardians.unlink", "student", id, Some(&guardian_id.to_string())).await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
struct AccountCreated {
    user_id: Uuid,
    email: String,
    /// Affiché une seule fois : à transmettre à la famille, à changer à la première connexion.
    temporary_password: Option<String>,
}

type Created = Result<(StatusCode, [(header::HeaderName, &'static str); 1], Json<Envelope<AccountCreated>>), ApiError>;

/// Accès parent : exige de pouvoir modifier les élèves ET créer des comptes ; le rôle `parent` n'accorde que `portal.access`.
async fn guardian_account(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Created {
    u.require("students.student.update")?;
    u.require("users.user.create")?;
    let (first, last, email, has_account) = guardians::guardian_identity(&ctx.pool, id).await?;
    if has_account {
        return Err(AppError::Conflict("Ce responsable a déjà un compte.".into()).into());
    }
    let email = email.ok_or_else(|| AppError::validation("email", "Renseignez d'abord l'adresse e-mail du responsable."))?;
    let (user_id, temporary_password) = admin::create_user(&ctx.pool, &u, NewUserRequest { email: email.clone(), first_name: first, last_name: last, roles: vec!["parent".into()], password: None }).await?;
    guardians::attach_guardian_user(&ctx.pool, id, user_id).await?;
    audit(&ctx, &u, "guardians.portal_account.create", "guardian", id, Some(&email)).await;
    Ok((StatusCode::CREATED, [(header::CACHE_CONTROL, "no-store")], ok(AccountCreated { user_id, email, temporary_password })))
}

#[derive(Deserialize)]
struct StudentAccountRequest {
    email: String,
}

async fn student_account(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<StudentAccountRequest>) -> Created {
    u.require("students.student.update")?;
    u.require("users.user.create")?;
    let (first, last, has_account) = guardians::student_identity(&ctx.pool, id).await?;
    if has_account {
        return Err(AppError::Conflict("Cet élève a déjà un compte.".into()).into());
    }
    let (user_id, temporary_password) = admin::create_user(&ctx.pool, &u, NewUserRequest { email: b.email.clone(), first_name: first, last_name: last, roles: vec!["student".into()], password: None }).await?;
    guardians::attach_student_user(&ctx.pool, id, user_id).await?;
    audit(&ctx, &u, "guardians.student_account.create", "student", id, Some(&b.email)).await;
    Ok((StatusCode::CREATED, [(header::CACHE_CONTROL, "no-store")], ok(AccountCreated { user_id, email: b.email.trim().to_lowercase(), temporary_password })))
}
