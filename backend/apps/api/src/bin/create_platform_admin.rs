//! Crée un super-administrateur SaaS dans le Control Plane.
//!   PLATFORM_ADMIN_PASSWORD='...' cargo run -p ecm-api --bin create_platform_admin -- <email> <nom complet>
//! (les seeds `database/control-plane/seeds/initial_data.sql` doivent avoir été appliqués)
use anyhow::{bail, Context};
use ecm_api::config::settings::Settings;
use sqlx::postgres::PgPoolOptions;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 2 {
        bail!("usage : PLATFORM_ADMIN_PASSWORD=... create_platform_admin <email> <nom complet>");
    }
    let password = std::env::var("PLATFORM_ADMIN_PASSWORD").context("PLATFORM_ADMIN_PASSWORD manquant (jamais en argument de commande)")?;
    let settings = Settings::from_env()?;
    let control = PgPoolOptions::new().max_connections(2).connect(&settings.control_database_url).await?;
    let id = ecm_platform::auth::create_platform_user(&control, &a[0], &password, &a[1], "super_admin").await?;
    println!("Super-administrateur créé : {id} ({})", a[0]);
    Ok(())
}
