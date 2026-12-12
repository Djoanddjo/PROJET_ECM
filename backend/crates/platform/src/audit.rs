use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

/// Écrit dans `platform_audit_logs` ; un échec d'écriture est tracé sans casser l'opération.
pub async fn record(pool: &PgPool, actor: Option<Uuid>, tenant: Option<Uuid>, action: &str, resource: &str, resource_id: Option<String>, success: bool, request_id: Option<&str>, detail: Option<&str>) {
    let res: Result<_, AppError> = sqlx::query(
        "INSERT INTO platform_audit_logs (actor_id, tenant_id, action, resource, resource_id, outcome, metadata, request_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    )
    .bind(actor)
    .bind(tenant)
    .bind(action)
    .bind(resource)
    .bind(resource_id)
    .bind(if success { "success" } else { "failure" })
    .bind(serde_json::json!({ "detail": detail }))
    .bind(request_id)
    .execute(pool)
    .await
    .map_err(|e| AppError::Internal(e.to_string()));
    if let Err(e) = res {
        tracing::warn!(error = %e, "audit plateforme impossible");
    }
}
