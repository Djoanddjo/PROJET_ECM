use axum::{
    extract::{Extension, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use ecm_auth::service::{self, RequestMeta};
use ecm_core::{error::AppError, response::Envelope};
use ecm_tenancy::TenantContext;
use serde::Deserialize;

use crate::{
    errors::ApiError,
    middleware::{
        authentication::{clear_cookie, session_cookie, session_token, Authenticated},
        request_id::REQUEST_ID,
    },
    state::AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me))
        .route("/auth/change-password", post(change_password))
}

#[derive(Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

pub(crate) fn client_ip(headers: &HeaderMap) -> Option<String> {
    // Valable derrière notre reverse proxy (Nginx/Traefik) qui écrase cet en-tête.
    headers.get("x-forwarded-for")?.to_str().ok()?.split(',').next().map(|s| s.trim().to_owned())
}

async fn login(
    State(state): State<AppState>,
    Extension(ctx): Extension<TenantContext>,
    headers: HeaderMap,
    Json(body): Json<LoginRequest>,
) -> Result<impl IntoResponse, ApiError> {
    let mut errors = Vec::new();
    if body.email.trim().is_empty() || body.email.len() > 254 {
        errors.push(ecm_core::error::FieldError { field: "email".into(), message: "Adresse e-mail invalide.".into() });
    }
    if body.password.is_empty() || body.password.chars().count() > ecm_auth::password::MAX_PASSWORD_LEN {
        errors.push(ecm_core::error::FieldError { field: "password".into(), message: "Mot de passe invalide.".into() });
    }
    if !errors.is_empty() {
        return Err(AppError::Validation(errors).into());
    }

    let rid = REQUEST_ID.try_with(|v| v.clone()).ok();
    let ip = client_ip(&headers);
    let ua = headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()).map(|s| s.chars().take(300).collect::<String>());
    let meta = RequestMeta { tenant_id: ctx.tenant_id, request_id: rid.as_deref(), ip: ip.as_deref(), user_agent: ua.as_deref() };

    let out = service::login(&ctx.pool, &body.email, &body.password, &meta).await?;
    let cookie = session_cookie(&out.token, out.max_age_secs, state.settings.secure_cookies);
    Ok(([(header::SET_COOKIE, cookie)], Json(Envelope::new(out.user, rid))))
}

async fn me(Authenticated(user): Authenticated) -> Json<Envelope<ecm_auth::AuthUser>> {
    Json(Envelope::new(user, REQUEST_ID.try_with(|v| v.clone()).ok()))
}

async fn logout(
    State(state): State<AppState>,
    Extension(ctx): Extension<TenantContext>,
    headers: HeaderMap,
    Authenticated(user): Authenticated,
) -> Result<impl IntoResponse, ApiError> {
    let token = session_token(&headers).ok_or(AppError::Unauthorized)?;
    let rid = REQUEST_ID.try_with(|v| v.clone()).ok();
    let ip = client_ip(&headers);
    let meta = RequestMeta { tenant_id: ctx.tenant_id, request_id: rid.as_deref(), ip: ip.as_deref(), user_agent: None };
    service::logout(&ctx.pool, &token, user.id, &meta).await?;
    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, clear_cookie(state.settings.secure_cookies))]))
}

#[derive(Deserialize)]
struct ChangePasswordRequest {
    current_password: String,
    new_password: String,
}

/// Seule route (avec /auth/me et /auth/logout) accessible tant que `must_change_password` est vrai.
async fn change_password(
    Extension(ctx): Extension<TenantContext>,
    headers: HeaderMap,
    Authenticated(user): Authenticated,
    Json(b): Json<ChangePasswordRequest>,
) -> Result<StatusCode, ApiError> {
    let token = session_token(&headers).ok_or(AppError::Unauthorized)?;
    ecm_auth::admin::change_own_password(&ctx.pool, &user, &ecm_auth::token::hash_token(&token), &b.current_password, &b.new_password).await?;
    crate::routes::v1::common::audit(&ctx, &user, "auth.password_change", "user", user.id, None).await;
    Ok(StatusCode::NO_CONTENT)
}
