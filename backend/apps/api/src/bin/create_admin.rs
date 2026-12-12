//! Crée un utilisateur dans un tenant (amorçage avant que le provisionnement automatique n'existe).
//!   ADMIN_PASSWORD='...' cargo run -p ecm-api --bin create_admin -- <tenant-slug> <email> <prénom> <nom> [role]
use std::sync::Arc;

use anyhow::{bail, Context};
use ecm_api::config::settings::Settings;
use ecm_auth::service::{create_user, NewUser};
use ecm_tenancy::{CompositeSecretResolver, PoolLimits, TenantDatabaseProvider};
use sqlx::postgres::PgPoolOptions;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 4 {
        bail!("usage : ADMIN_PASSWORD=... create_admin <tenant-slug> <email> <prénom> <nom> [role=school_admin]");
    }
    let password = std::env::var("ADMIN_PASSWORD").context("ADMIN_PASSWORD manquant (jamais en argument de commande)")?;
    let settings = Settings::from_env()?;
    let control = PgPoolOptions::new().max_connections(2).connect(&settings.control_database_url).await?;
    let provider = TenantDatabaseProvider::new(control, Arc::new(CompositeSecretResolver), PoolLimits::default());
    let ctx = provider.context_for_slug(&a[0]).await?;
    let role = a.get(4).map(String::as_str).unwrap_or("school_admin");
    let id = create_user(&ctx.pool, &NewUser { email: &a[1], password: &password, first_name: &a[2], last_name: &a[3], role_code: role }).await?;
    println!("Utilisateur créé : {id} ({}) dans « {} » avec le rôle {role}", a[1], a[0]);
    Ok(())
}
