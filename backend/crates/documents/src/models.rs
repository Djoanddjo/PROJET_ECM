use chrono::{DateTime, Utc};
use serde::Serialize;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Document {
    pub id: Uuid,
    pub kind: String,
    pub payment_id: Option<Uuid>,
    pub enrollment_id: Option<Uuid>,
    pub term_id: Option<Uuid>,
    pub filename: String,
    pub status: String,
    pub attempts: i32,
    pub last_error: Option<String>,
    pub size_bytes: Option<i64>,
    pub generated_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    /// Interne : jamais exposé en JSON.
    #[serde(skip)]
    pub storage_key: Option<String>,
}

pub const DOC_COLUMNS: &str = "id, kind, payment_id, enrollment_id, term_id, filename, status, attempts, last_error, size_bytes, generated_at, created_at, storage_key";
