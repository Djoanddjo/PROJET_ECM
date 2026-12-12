use axum::{http::StatusCode, response::{IntoResponse, Response}, Json};
use ecm_core::error::AppError;
use serde_json::json;

use crate::middleware::request_id::REQUEST_ID;

pub struct ApiError(pub AppError);

impl From<AppError> for ApiError {
    fn from(e: AppError) -> Self {
        Self(e)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message, details) = match &self.0 {
            AppError::Validation(d) => (StatusCode::UNPROCESSABLE_ENTITY, "Les données fournies sont invalides.", json!(d)),
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "Authentification requise.", json!([])),
            AppError::Forbidden => (StatusCode::FORBIDDEN, "Accès refusé.", json!([])),
            AppError::PasswordChangeRequired => (StatusCode::FORBIDDEN, "Vous devez changer votre mot de passe avant de continuer.", json!([])),
            AppError::NotFound(_) => (StatusCode::NOT_FOUND, "Ressource introuvable.", json!([])),
            AppError::Conflict(m) => (StatusCode::CONFLICT, "Opération impossible dans l'état actuel.", json!([{ "message": m }])),
            AppError::TenantUnavailable => (StatusCode::NOT_FOUND, "Établissement introuvable ou inactif.", json!([])),
            AppError::Internal(m) => {
                // Le détail reste dans les logs : jamais exposé au client.
                tracing::error!(error = %m, "erreur interne");
                (StatusCode::INTERNAL_SERVER_ERROR, "Une erreur interne est survenue.", json!([]))
            }
        };
        let request_id = REQUEST_ID.try_with(|v| v.clone()).ok();
        let body = json!({ "error": { "code": self.0.code(), "message": message, "details": details, "request_id": request_id } });
        (status, Json(body)).into_response()
    }
}
