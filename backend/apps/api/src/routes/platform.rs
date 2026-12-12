//! Console plateforme (super-administrateur SaaS) : /api/platform/v1. Aucune résolution tenant.
use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use ecm_core::{
    error::{AppError, FieldError},
    response::Envelope,
};
use ecm_platform::{
    audit,
    backups::{self, BackupSummary},
    auth::{self, Meta, PlatformUser},
    tenants::{self, NewTenant, TenantSummary},
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{auth::client_ip, v1::common::rid};
use crate::{
    errors::ApiError,
    middleware::authentication::{clear_platform_cookie, platform_cookie, platform_token, PlatformAuthenticated},
    state::AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me))
        .route("/backups", get(list_backups))
        .route("/tenants", get(list_tenants).post(create_tenant))
        .route("/tenants/{id}", get(get_tenant))
        .route("/tenants/{id}/retry", post(retry))
        .route("/tenants/{id}/suspend", post(suspend))
        .route("/tenants/{id}/reactivate", post(reactivate))
}

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

#[derive(Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

async fn login(State(state): State<AppState>, headers: HeaderMap, Json(b): Json<LoginRequest>) -> Result<impl IntoResponse, ApiError> {
    let mut errors = Vec::new();
    if b.email.trim().is_empty() || b.email.len() > 254 {
        errors.push(FieldError { field: "email".into(), message: "Adresse e-mail invalide.".into() });
    }
    if b.password.is_empty() || b.password.chars().count() > ecm_auth::password::MAX_PASSWORD_LEN {
        errors.push(FieldError { field: "password".into(), message: "Mot de passe invalide.".into() });
    }
    if !errors.is_empty() {
        return Err(AppError::Validation(errors).into());
    }
    let (request_id, ip) = (rid(), client_ip(&headers));
    let ua = headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()).map(|s| s.chars().take(300).collect::<String>());
    let meta = Meta { request_id: request_id.as_deref(), ip: ip.as_deref(), user_agent: ua.as_deref() };
    let out = auth::login(&state.control, &b.email, &b.password, &meta).await?;
    let cookie = platform_cookie(&out.token, out.max_age_secs, state.settings.secure_cookies);
    Ok(([(header::SET_COOKIE, cookie)], Json(Envelope::new(out.user, request_id))))
}

async fn me(PlatformAuthenticated(user): PlatformAuthenticated) -> Json<Envelope<PlatformUser>> {
    ok(user)
}

async fn logout(State(state): State<AppState>, headers: HeaderMap, PlatformAuthenticated(user): PlatformAuthenticated) -> Result<impl IntoResponse, ApiError> {
    let token = platform_token(&headers).ok_or(AppError::Unauthorized)?;
    auth::logout(&state.control, &token, user.id, rid().as_deref()).await?;
    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, clear_platform_cookie(state.settings.secure_cookies))]))
}

async fn list_tenants(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated) -> Result<Json<Envelope<Vec<TenantSummary>>>, ApiError> {
    u.require("platform.tenant.read")?;
    Ok(ok(tenants::list(&state.control).await?))
}

async fn get_tenant(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<TenantSummary>>, ApiError> {
    u.require("platform.tenant.read")?;
    Ok(ok(tenants::get(&state.control, id).await?))
}

/// 202 : l'établissement est enregistré, le worker le provisionne en arrière-plan.
async fn create_tenant(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated, Json(b): Json<NewTenant>) -> Result<(StatusCode, Json<Envelope<TenantSummary>>), ApiError> {
    u.require("platform.tenant.create")?;
    let t = tenants::request(&state.control, b).await?;
    audit::record(&state.control, Some(u.id), Some(t.id), "platform.tenant.create", "tenant", Some(t.id.to_string()), true, rid().as_deref(), Some(&t.slug)).await;
    Ok((StatusCode::ACCEPTED, ok(t)))
}

async fn retry(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<TenantSummary>>, ApiError> {
    u.require("platform.tenant.manage")?;
    let t = tenants::retry(&state.control, id).await?;
    audit::record(&state.control, Some(u.id), Some(id), "platform.tenant.retry", "tenant", Some(id.to_string()), true, rid().as_deref(), None).await;
    Ok(ok(t))
}

async fn suspend(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<TenantSummary>>, ApiError> {
    u.require("platform.tenant.manage")?;
    let t = tenants::set_suspended(&state.control, id, true).await?;
    audit::record(&state.control, Some(u.id), Some(id), "platform.tenant.suspend", "tenant", Some(id.to_string()), true, rid().as_deref(), None).await;
    Ok(ok(t))
}

async fn reactivate(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<TenantSummary>>, ApiError> {
    u.require("platform.tenant.manage")?;
    let t = tenants::set_suspended(&state.control, id, false).await?;
    audit::record(&state.control, Some(u.id), Some(id), "platform.tenant.reactivate", "tenant", Some(id.to_string()), true, rid().as_deref(), None).await;
    Ok(ok(t))
}

async fn list_backups(State(state): State<AppState>, PlatformAuthenticated(u): PlatformAuthenticated) -> Result<Json<Envelope<Vec<BackupSummary>>>, ApiError> {
    u.require("platform.backup.read")?;
    Ok(ok(backups::list(&state.control).await?))
}
