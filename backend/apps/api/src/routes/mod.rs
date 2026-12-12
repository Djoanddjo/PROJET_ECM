pub mod auth;
pub mod health;
pub mod platform;
pub mod v1;

use axum::{middleware, Router};
use tower_http::trace::TraceLayer;

use crate::{
    middleware::{cors, origin_check::origin_check, request_id::request_id, tenant_resolution::tenant_resolution},
    state::AppState,
};

pub fn router(state: AppState) -> Router {
    // Ordre d'exécution sur /api/v1 : origin_check → tenant_resolution → handler (+ extracteur Authenticated).
    let v1 = v1::router()
        .route_layer(middleware::from_fn_with_state(state.clone(), tenant_resolution))
        .route_layer(middleware::from_fn_with_state(state.clone(), origin_check));

    // Console plateforme : Control Plane uniquement, jamais de résolution tenant.
    let platform = platform::router().route_layer(middleware::from_fn_with_state(state.clone(), origin_check));

    Router::new()
        .merge(health::router())
        .nest("/api/v1", v1)
        .nest("/api/platform/v1", platform)
        .layer(middleware::from_fn(request_id))
        .layer(TraceLayer::new_for_http())
        .layer(cors::layer(state.settings.clone()))
        .with_state(state)
}
