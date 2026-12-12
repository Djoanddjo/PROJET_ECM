use axum::{
    extract::{Extension, Path, Query},
    http::{header, StatusCode},
    routing::{get, post},
    Json, Router,
};
use ecm_auth::admin::{self, NewUserRequest, RoleInfo, UserSummary};
use ecm_core::response::{Envelope, PageEnvelope, PageMeta};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/users", get(list_users).post(create_user))
        .route("/users/{id}", axum::routing::patch(update_user))
        .route("/users/{id}/roles", axum::routing::put(set_roles))
        .route("/users/{id}/reset-password", post(reset_password))
        .route("/roles", get(list_roles))
}

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

#[derive(Deserialize)]
struct ListQuery {
    q: Option<String>,
    page: Option<u32>,
    per_page: Option<u32>,
}

async fn list_users(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(q): Query<ListQuery>) -> Result<Json<PageEnvelope<UserSummary>>, ApiError> {
    u.require("users.user.read")?;
    let (page, per_page) = (q.page.unwrap_or(1).max(1), q.per_page.unwrap_or(20).clamp(1, 100));
    let (data, total) = admin::list_users(&ctx.pool, q.q.as_deref(), page, per_page).await?;
    let mut meta = PageMeta::new(page, per_page, total);
    meta.request_id = rid();
    Ok(Json(PageEnvelope { data, meta }))
}

async fn list_roles(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated) -> Result<Json<Envelope<Vec<RoleInfo>>>, ApiError> {
    u.require("users.user.read")?;
    Ok(ok(admin::list_roles(&ctx.pool).await?))
}

#[derive(Serialize)]
struct CreatedUser {
    user: UserSummary,
    /// Affiché une seule fois : à transmettre à l'intéressé, qui devra le changer à la première connexion.
    temporary_password: Option<String>,
}

async fn create_user(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewUserRequest>) -> Result<(StatusCode, [(header::HeaderName, &'static str); 1], Json<Envelope<CreatedUser>>), ApiError> {
    u.require("users.user.create")?;
    let roles = b.roles.join(",");
    let (id, temporary_password) = admin::create_user(&ctx.pool, &u, b).await?;
    audit(&ctx, &u, "users.user.create", "user", id, Some(&roles)).await;
    let user = admin::get_user(&ctx.pool, id).await?;
    Ok((StatusCode::CREATED, [(header::CACHE_CONTROL, "no-store")], ok(CreatedUser { user, temporary_password })))
}

#[derive(Deserialize)]
struct UpdateUser {
    first_name: Option<String>,
    last_name: Option<String>,
    status: Option<String>,
}

async fn update_user(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<UpdateUser>) -> Result<Json<Envelope<UserSummary>>, ApiError> {
    u.require("users.user.update")?;
    let detail = b.status.clone();
    admin::update_user(&ctx.pool, &u, id, b.first_name, b.last_name, b.status).await?;
    audit(&ctx, &u, "users.user.update", "user", id, detail.as_deref()).await;
    Ok(ok(admin::get_user(&ctx.pool, id).await?))
}

#[derive(Deserialize)]
struct SetRoles {
    roles: Vec<String>,
}

async fn set_roles(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<SetRoles>) -> Result<Json<Envelope<UserSummary>>, ApiError> {
    u.require("users.role.manage")?;
    let detail = b.roles.join(",");
    admin::set_roles(&ctx.pool, &u, id, b.roles).await?;
    audit(&ctx, &u, "users.user.roles", "user", id, Some(&detail)).await;
    Ok(ok(admin::get_user(&ctx.pool, id).await?))
}

#[derive(Serialize)]
struct TemporaryPassword {
    temporary_password: String,
}

async fn reset_password(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<([(header::HeaderName, &'static str); 1], Json<Envelope<TemporaryPassword>>), ApiError> {
    u.require("users.user.update")?;
    let temporary_password = admin::reset_password(&ctx.pool, &u, id).await?;
    audit(&ctx, &u, "users.user.reset_password", "user", id, None).await;
    Ok(([(header::CACHE_CONTROL, "no-store")], ok(TemporaryPassword { temporary_password })))
}
