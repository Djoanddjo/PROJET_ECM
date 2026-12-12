pub mod academic;
pub mod assessments;
pub mod common;
pub mod documents;
pub mod guardians;
pub mod portal;
pub mod finance;
pub mod students;
pub mod users;

use axum::{routing::get, Extension, Json, Router};
use ecm_core::{error::AppError, response::Envelope};
use ecm_tenancy::TenantContext;
use serde_json::{json, Value};

use crate::{errors::ApiError, middleware::request_id::REQUEST_ID, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new().route("/tenant/ping", get(tenant_ping)).merge(crate::routes::auth::router())
        .merge(students::router())
        .merge(academic::router())
        .merge(assessments::router())
        .merge(finance::router())
        .merge(documents::router())
        .merge(users::router())
        .merge(guardians::router())
        .merge(portal::router())
}

/// Vérifie la chaîne complète : résolution tenant → pool dédié → requête sur la base du tenant.
async fn tenant_ping(Extension(ctx): Extension<TenantContext>) -> Result<Json<Envelope<Value>>, ApiError> {
    let (db,): (String,) = sqlx::query_as("SELECT current_database()")
        .fetch_one(&ctx.pool)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let rid = REQUEST_ID.try_with(|v| v.clone()).ok();
    Ok(Json(Envelope::new(json!({ "tenant": ctx.slug, "database": db }), rid)))
}
