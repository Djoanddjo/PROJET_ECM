use axum::{extract::{Request, State}, middleware::Next, response::Response};
use ecm_core::error::AppError;

use crate::{errors::ApiError, state::AppState};

/// Le tenant vient du sous-domaine (`<slug>.<base_domain>`), jamais d'un paramètre libre.
/// Exception de développement : en-tête `x-tenant-slug`, ignoré hors `APP_ENV=development`.
fn slug_from_request(req: &Request, state: &AppState) -> Option<String> {
    let host = req.headers().get("host")?.to_str().ok()?.split(':').next()?.to_ascii_lowercase();
    let suffix = format!(".{}", state.settings.base_domain);
    if let Some(slug) = host.strip_suffix(&suffix) {
        if !slug.is_empty() && !slug.contains('.') {
            return Some(slug.to_owned());
        }
    }
    if state.settings.is_dev() {
        return req.headers().get("x-tenant-slug")?.to_str().ok().map(str::to_owned);
    }
    None
}

pub async fn tenant_resolution(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Result<Response, ApiError> {
    let slug = slug_from_request(&req, &state).ok_or(AppError::TenantUnavailable)?;
    let ctx = state.tenants.context_for_slug(&slug).await?;
    req.extensions_mut().insert(ctx);
    Ok(next.run(req).await)
}
