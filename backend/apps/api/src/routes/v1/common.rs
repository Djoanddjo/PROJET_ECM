use ecm_audit::{record, AuditEvent, Outcome};
use ecm_auth::AuthUser;
use ecm_tenancy::TenantContext;
use uuid::Uuid;

use crate::middleware::request_id::REQUEST_ID;

pub fn rid() -> Option<String> {
    REQUEST_ID.try_with(|v| v.clone()).ok()
}

/// Journalise une opération sensible réussie ; un échec d'écriture est tracé mais ne casse pas la requête.
pub async fn audit(ctx: &TenantContext, user: &AuthUser, action: &str, resource: &str, resource_id: Uuid, detail: Option<&str>) {
    let request_id = rid();
    let event = AuditEvent {
        tenant_id: ctx.tenant_id,
        actor_id: Some(user.id),
        action,
        resource,
        resource_id: Some(resource_id.to_string()),
        outcome: Outcome::Success,
        request_id: request_id.as_deref(),
        ip: None,
        detail,
    };
    if let Err(e) = record(&ctx.pool, &event).await {
        tracing::warn!(error = %e, "écriture d'audit impossible");
    }
}
