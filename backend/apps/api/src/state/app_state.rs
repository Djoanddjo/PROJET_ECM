use std::sync::Arc;

use ecm_storage::ObjectStore;
use ecm_tenancy::TenantDatabaseProvider;
use sqlx::PgPool;

use crate::config::settings::Settings;

#[derive(Clone)]
pub struct AppState {
    pub settings: Arc<Settings>,
    pub control: PgPool,
    pub tenants: Arc<TenantDatabaseProvider>,
    pub store: Arc<dyn ObjectStore>,
}
