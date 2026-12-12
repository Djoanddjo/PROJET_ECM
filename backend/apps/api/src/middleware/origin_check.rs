use axum::{
    extract::{Request, State},
    http::{header, Method},
    middleware::Next,
    response::Response,
};
use ecm_core::error::AppError;

use super::cors::origin_allowed;
use crate::{errors::ApiError, state::AppState};

/// Défense CSRF en profondeur (en plus de SameSite=Lax) : une requête qui modifie l'état et porte un en-tête
/// `Origin` doit venir d'une origine autorisée. Les navigateurs envoient toujours `Origin` sur les POST cross-origin ;
/// les clients non-navigateur (curl, workers) n'en envoient pas et ne sont pas concernés par le CSRF.
pub async fn origin_check(State(state): State<AppState>, req: Request, next: Next) -> Result<Response, ApiError> {
    let safe = matches!(*req.method(), Method::GET | Method::HEAD | Method::OPTIONS);
    if !safe {
        if let Some(origin) = req.headers().get(header::ORIGIN).and_then(|v| v.to_str().ok()) {
            if !origin_allowed(origin, &state.settings) {
                return Err(AppError::Forbidden.into());
            }
        }
    }
    Ok(next.run(req).await)
}
