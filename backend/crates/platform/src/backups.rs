//! Lecture du catalogue des sauvegardes (console plateforme).
use chrono::{DateTime, Utc};
use ecm_core::error::AppError;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct BackupSummary {
    pub id: Uuid,
    pub scope: String,
    pub tenant_slug: Option<String>,
    pub status: String,
    pub size_bytes: Option<i64>,
    pub key_id: Option<i32>,
    pub started_at: DateTime<Utc>,
    pub finished_at: Option<DateTime<Utc>>,
    pub verified_at: Option<DateTime<Utc>>,
    pub verify_status: Option<String>,
    pub error: Option<String>,
    pub verify_error: Option<String>,
}

pub async fn list(pool: &PgPool) -> Result<Vec<BackupSummary>, AppError> {
    sqlx::query_as(
        "SELECT b.id, b.scope, t.slug AS tenant_slug, b.status, b.size_bytes, b.key_id, b.started_at, b.finished_at, b.verified_at,
                b.verify_status, b.error, b.verify_error
           FROM backups b LEFT JOIN tenants t ON t.id = b.tenant_id ORDER BY b.started_at DESC LIMIT 200",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))
}
