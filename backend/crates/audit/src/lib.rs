//! Journal d'audit (table `audit_logs` de chaque base tenant).
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

#[derive(Debug, Clone, Copy)]
pub enum Outcome {
    Success,
    Failure,
}

impl Outcome {
    fn as_str(self) -> &'static str {
        match self {
            Outcome::Success => "success",
            Outcome::Failure => "failure",
        }
    }
}

pub struct AuditEvent<'a> {
    pub tenant_id: Uuid,
    pub actor_id: Option<Uuid>,
    pub action: &'a str,
    pub resource: &'a str,
    pub resource_id: Option<String>,
    pub outcome: Outcome,
    pub request_id: Option<&'a str>,
    pub ip: Option<&'a str>,
    pub detail: Option<&'a str>,
}

pub async fn record(pool: &PgPool, e: &AuditEvent<'_>) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO audit_logs (tenant_id, actor_id, action, resource, resource_id, outcome, metadata, request_id, ip)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    )
    .bind(e.tenant_id)
    .bind(e.actor_id)
    .bind(e.action)
    .bind(e.resource)
    .bind(&e.resource_id)
    .bind(e.outcome.as_str())
    .bind(serde_json::json!({ "reason": e.detail }))
    .bind(e.request_id)
    .bind(e.ip)
    .execute(pool)
    .await
    .map(|_| ())
    .map_err(|err| AppError::Internal(err.to_string()))
}
