use std::{net::SocketAddr, sync::Arc};

use ecm_api::{config::settings::Settings, routes, state::AppState};
use ecm_tenancy::{CompositeSecretResolver, PoolLimits, TenantDatabaseProvider};
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "ecm_api=debug,tower_http=info".into()))
        .init();

    let settings = Settings::from_env()?;
    let control = PgPoolOptions::new().max_connections(10).connect(&settings.control_database_url).await?;
    sqlx::migrate!("../../../database/control-plane/migrations").run(&control).await?;

    let tenants = Arc::new(TenantDatabaseProvider::new(
        control.clone(),
        Arc::new(CompositeSecretResolver),
        PoolLimits::default(),
    ));
    let port = settings.port;
    let store = ecm_storage::from_env().await?;
    let state = AppState { settings: Arc::new(settings), control, tenants, store };

    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port))).await?;
    tracing::info!("ECM API à l'écoute sur :{port}");
    axum::serve(listener, routes::router(state)).await?;
    Ok(())
}
