use axum::{extract::State, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::{errors::ApiError, state::AppState};
use ecm_core::error::AppError;

pub fn router() -> Router<AppState> {
    Router::new().route("/health", get(live)).route("/health/ready", get(ready))
}

async fn live() -> Json<Value> {
    Json(json!({ "status": "ok", "service": "ecm-api", "version": env!("CARGO_PKG_VERSION") }))
}

async fn ready(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    sqlx::query("SELECT 1")
        .execute(&state.control)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;
    Ok(Json(json!({ "status": "ready", "control_plane": "ok" })))
}
