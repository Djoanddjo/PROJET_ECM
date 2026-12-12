//! Planification des sauvegardes, de l'élagage et des restaurations de test.
//!   BACKUP_ENCRYPTION_KEY (64 hex) [BACKUP_KEY_ID, BACKUP_OLD_KEYS]   clé de chiffrement — absente : sauvegardes DÉSACTIVÉES
//!   BACKUP_STORAGE_BACKEND / BACKUP_STORAGE_FS_DIR / BACKUP_S3_*      destination, obligatoirement distincte de la production
//!   BACKUP_INTERVAL_HOURS (24)  BACKUP_VERIFY_DAYS (7)  BACKUP_KEEP_DAILY/WEEKLY/MONTHLY (7/4/12)
use std::sync::Arc;

use anyhow::{bail, Context};
use ecm_backup::{
    crypto::KeyRing,
    pg::{parse_url, PgConn},
    retention::Policy,
    service::{self, Scope, Target},
};
use ecm_storage::ObjectStore;
use ecm_tenancy::{CompositeSecretResolver, SecretResolver};
use sqlx::PgPool;
use uuid::Uuid;

pub struct BackupJobs {
    pub ring: KeyRing,
    pub store: Arc<dyn ObjectStore>,
    pub admin: PgConn,
    pub control_url: String,
    pub interval_hours: i32,
    pub verify_days: i32,
    pub policy: Policy,
}

fn env_i32(k: &str, d: i32) -> i32 {
    std::env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d)
}

/// Refuse de sauvegarder dans le stockage de production : la sauvegarde doit survivre à sa perte.
fn ensure_isolated() -> anyhow::Result<()> {
    let get = |k: &str| std::env::var(k).unwrap_or_default();
    let (prod, bak) = (get("STORAGE_BACKEND"), get("BACKUP_STORAGE_BACKEND"));
    let prod = if prod.is_empty() { "fs".to_owned() } else { prod };
    if bak.is_empty() {
        bail!("BACKUP_STORAGE_BACKEND doit être défini explicitement (stockage distinct de la production)");
    }
    let same = match (prod.as_str(), bak.as_str()) {
        ("fs", "fs") => {
            let p = std::env::var("STORAGE_FS_DIR").unwrap_or_else(|_| "./storage-data".into());
            let b = std::env::var("BACKUP_STORAGE_FS_DIR").unwrap_or_else(|_| "./backup-data".into());
            p == b
        }
        ("s3", "s3") => get("S3_BUCKET") == get("BACKUP_S3_BUCKET") && get("S3_ENDPOINT") == get("BACKUP_S3_ENDPOINT"),
        _ => false,
    };
    if same {
        bail!("le stockage des sauvegardes est identique à celui de la production : refusé");
    }
    Ok(())
}

impl BackupJobs {
    /// `None` si la clé de chiffrement n'est pas fournie : le worker continue (provisionnement, documents) mais prévient.
    pub async fn from_env() -> anyhow::Result<Option<Self>> {
        if std::env::var("BACKUP_ENCRYPTION_KEY").is_err() {
            tracing::warn!("BACKUP_ENCRYPTION_KEY absent : les sauvegardes sont DÉSACTIVÉES");
            return Ok(None);
        }
        ensure_isolated()?;
        Ok(Some(Self {
            ring: KeyRing::from_env()?,
            store: ecm_storage::from_env_prefixed("BACKUP").await?,
            admin: parse_url(&std::env::var("PROVISIONER_DATABASE_URL").context("PROVISIONER_DATABASE_URL manquant")?)?,
            control_url: std::env::var("CONTROL_DATABASE_URL").context("CONTROL_DATABASE_URL manquant")?,
            interval_hours: env_i32("BACKUP_INTERVAL_HOURS", 24),
            verify_days: env_i32("BACKUP_VERIFY_DAYS", 7),
            policy: Policy::from_env(),
        }))
    }

    /// Cibles : le Control Plane + chaque établissement actif (connexion lue depuis son secret).
    pub async fn targets(&self, ctl: &PgPool) -> anyhow::Result<Vec<Target>> {
        let mut out = vec![Target { scope: Scope::Control, tenant_id: None, conn: parse_url(&self.control_url)? }];
        let rows: Vec<(Uuid, String)> = sqlx::query_as("SELECT t.id, d.secret_ref FROM tenants t JOIN tenant_databases d ON d.tenant_id = t.id WHERE t.status IN ('active','suspended') ORDER BY t.slug").fetch_all(ctl).await?;
        for (tenant_id, secret_ref) in rows {
            match CompositeSecretResolver.resolve(&secret_ref).await.map_err(anyhow::Error::from).and_then(|u| parse_url(&u).map_err(anyhow::Error::from)) {
                Ok(conn) => out.push(Target { scope: Scope::Tenant, tenant_id: Some(tenant_id), conn }),
                Err(e) => tracing::error!(%tenant_id, error = %e, "sauvegarde impossible : connexion de l'établissement illisible"),
            }
        }
        Ok(out)
    }

    pub async fn tick(&self, ctl: &PgPool) {
        match self.targets(ctl).await {
            Ok(targets) => {
                if let Err(e) = service::run_due(ctl, self.store.as_ref(), &self.ring, &targets, self.interval_hours, false).await {
                    tracing::error!(error = %e, "sauvegardes");
                }
            }
            Err(e) => tracing::error!(error = %e, "cibles de sauvegarde"),
        }
        if let Err(e) = service::prune(ctl, self.store.as_ref(), &self.policy).await {
            tracing::error!(error = %e, "élagage des sauvegardes");
        }
        if let Err(e) = service::verify_due(ctl, self.store.as_ref(), &self.ring, &self.admin, self.verify_days, 2).await {
            tracing::error!(error = %e, "vérification des sauvegardes");
        }
    }
}

/// Sous-commandes manuelles : `backup-now`, `verify-now`, `restore <backup_id> <nouvelle_base>`.
pub async fn command(ctl: &PgPool, args: &[String]) -> anyhow::Result<()> {
    let jobs = BackupJobs::from_env().await?.context("BACKUP_ENCRYPTION_KEY requis")?;
    match args.first().map(String::as_str) {
        Some("backup-now") => {
            let n = service::run_due(ctl, jobs.store.as_ref(), &jobs.ring, &jobs.targets(ctl).await?, 0, true).await?;
            println!("{n} sauvegarde(s) réussie(s)");
        }
        Some("verify-now") => {
            let n = service::verify_due(ctl, jobs.store.as_ref(), &jobs.ring, &jobs.admin, 0, 1000).await?;
            println!("{n} sauvegarde(s) vérifiée(s) (résultats dans le catalogue)");
        }
        Some("restore") if args.len() == 3 => {
            service::restore_into(ctl, jobs.store.as_ref(), &jobs.ring, &jobs.admin, args[1].parse().context("identifiant de sauvegarde invalide")?, &args[2]).await?;
            println!("Sauvegarde {} restaurée dans la nouvelle base « {} ».", args[1], args[2]);
        }
        _ => bail!("usage : ecm-worker [backup-now | verify-now | restore <backup_id> <nouvelle_base>]"),
    }
    Ok(())
}
