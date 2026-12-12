use axum::{
    extract::FromRequestParts,
    http::{header, request::Parts, HeaderMap},
};
use ecm_auth::AuthUser;
use ecm_core::error::AppError;
use ecm_tenancy::TenantContext;

use ecm_platform::auth::PlatformUser;

use crate::{errors::ApiError, state::AppState};

pub const SESSION_COOKIE: &str = "ecm_session";

pub const PLATFORM_COOKIE: &str = "ecm_platform_session";

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    raw.split(';')
        .filter_map(|kv| kv.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| v.to_owned())
        .filter(|v| !v.is_empty())
}

pub fn session_token(headers: &HeaderMap) -> Option<String> {
    cookie_value(headers, SESSION_COOKIE)
}

pub fn platform_token(headers: &HeaderMap) -> Option<String> {
    cookie_value(headers, PLATFORM_COOKIE)
}

pub fn platform_cookie(token: &str, max_age_secs: i64, secure: bool) -> String {
    format!("{PLATFORM_COOKIE}={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age_secs}{}", if secure { "; Secure" } else { "" })
}

pub fn clear_platform_cookie(secure: bool) -> String {
    platform_cookie("", 0, secure)
}

pub fn session_cookie(token: &str, max_age_secs: i64, secure: bool) -> String {
    format!("{SESSION_COOKIE}={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age_secs}{}", if secure { "; Secure" } else { "" })
}

pub fn clear_cookie(secure: bool) -> String {
    session_cookie("", 0, secure)
}

/// Extracteur : exige une session valide dans le tenant résolu. Hors cookie, aucune identité n'est acceptée.
pub struct Authenticated(pub AuthUser);

impl<S: Send + Sync> FromRequestParts<S> for Authenticated {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        let ctx = parts.extensions.get::<TenantContext>().cloned().ok_or(AppError::TenantUnavailable)?;
        let token = session_token(&parts.headers).ok_or(AppError::Unauthorized)?;
        let user = ecm_auth::service::authenticate(&ctx.pool, &token).await?;
        // Mot de passe temporaire : tout est refusé (403 PASSWORD_CHANGE_REQUIRED) sauf de quoi le changer ou se déconnecter.
        let path = parts.uri.path();
        let allowed = ["/auth/me", "/auth/logout", "/auth/change-password"].iter().any(|p| path.ends_with(p));
        if user.must_change_password && !allowed {
            return Err(AppError::PasswordChangeRequired.into());
        }
        Ok(Authenticated(user))
    }
}

/// Extracteur de la console plateforme : cookie distinct, session dans le Control Plane (aucun tenant impliqué).
pub struct PlatformAuthenticated(pub PlatformUser);

impl FromRequestParts<AppState> for PlatformAuthenticated {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let token = platform_token(&parts.headers).ok_or(AppError::Unauthorized)?;
        Ok(PlatformAuthenticated(ecm_platform::auth::authenticate(&state.control, &token).await?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn extracts_cookie_among_others() {
        let mut h = HeaderMap::new();
        h.insert(header::COOKIE, HeaderValue::from_static("a=1; ecm_session=abc123; b=2"));
        assert_eq!(session_token(&h).as_deref(), Some("abc123"));
        assert!(session_token(&HeaderMap::new()).is_none());
    }

    #[test]
    fn cookie_flags() {
        let c = session_cookie("t", 60, true);
        assert!(c.contains("HttpOnly") && c.contains("Secure") && c.contains("SameSite=Lax"));
        assert!(!session_cookie("t", 60, false).contains("Secure"));
    }
}
