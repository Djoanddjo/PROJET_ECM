//! Worker : provisionnement des établissements (puis notifications, bulletins, sauvegardes).
//!   CONTROL_DATABASE_URL       Control Plane
//!   PROVISIONER_DATABASE_URL   rôle autorisé à créer rôles/bases (réservé au worker)
//!   TENANT_DB_HOST / _PORT     adresse des bases tenant vue par l'API
//!   SECRETS_DIR                répertoire des secrets, partagé en lecture avec l'API
//!   STORAGE_BACKEND            fs (STORAGE_FS_DIR) ou s3 (S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY)
mod jobs;

use std::{path::PathBuf, sync::Arc, time::{Duration, Instant}};

use anyhow::Context;
use ecm_platform::provisioning::{process_next, Outcome, ProvisioningConfig};
use ecm_tenancy::{CompositeSecretResolver, PoolLimits, TenantDatabaseProvider};
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt().with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "ecm_worker=info,ecm_platform=info".into())).init();

    let env = |k: &str| std::env::var(k).with_context(|| format!("{k} manquant"));
    let control = PgPoolOptions::new().max_connections(3).connect(&env("CONTROL_DATABASE_URL")?).await?;
    let cfg = ProvisioningConfig {
        admin_url: env("PROVISIONER_DATABASE_URL")?,
        db_host: std::env::var("TENANT_DB_HOST").unwrap_or_else(|_| "localhost".into()),
        db_port: std::env::var("TENANT_DB_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(5432),
        secrets_dir: PathBuf::from(std::env::var("SECRETS_DIR").unwrap_or_else(|_| "./secrets".into())),
    };
    // Sous-commandes d'exploitation : `ecm-worker backup-now | verify-now | restore <id> <base>`.
    let cli: Vec<String> = std::env::args().skip(1).collect();
    if !cli.is_empty() {
        return jobs::backups::command(&control, &cli).await;
    }
    let backups = jobs::backups::BackupJobs::from_env().await?;
    let mut last_backup_tick: Option<Instant> = None;
    let provider = TenantDatabaseProvider::new(control.clone(), Arc::new(CompositeSecretResolver), PoolLimits::default());
    let store = ecm_storage::from_env().await?;
    tracing::info!("ECM worker démarré");

    loop {
        if let Some(b) = &backups {
            if last_backup_tick.map_or(true, |t| t.elapsed() >= Duration::from_secs(300)) {
                b.tick(&control).await;
                last_backup_tick = Some(Instant::now());
            }
        }
        let documents = jobs::documents::run(&control, &provider, store.as_ref()).await;
        let wait = match process_next(&control, &cfg).await {
            Ok(Some(Outcome::Succeeded { tenant_id })) => {
                tracing::info!(%tenant_id, "établissement provisionné");
                Duration::ZERO
            }
            Ok(Some(Outcome::Failed { tenant_id, final_failure, .. })) => {
                tracing::warn!(%tenant_id, final_failure, "provisionnement en échec");
                Duration::ZERO
            }
            Ok(None) if documents > 0 => Duration::ZERO,
            Ok(None) => Duration::from_secs(5),
            Err(e) => {
                tracing::error!(error = %e, "boucle du worker");
                Duration::from_secs(10)
            }
        };
        tokio::select! {
            _ = tokio::signal::ctrl_c() => { tracing::info!("arrêt demandé"); break; }
            _ = tokio::time::sleep(wait) => {}
        }
    }
    Ok(())
}
