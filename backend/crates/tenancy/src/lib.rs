//! Résolution tenant et gestion des pools PostgreSQL (database-per-tenant).
//!
//! Garanties :
//! - le tenant est résolu côté serveur depuis le Control Plane (statut `active` exigé) ;
//! - l'URL de connexion vient d'un coffre de secrets (`SecretResolver`), jamais du Control Plane en clair ;
//! - un seul pool par tenant, borné, avec éviction des pools inactifs et plafond global.
use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};

use async_trait::async_trait;
use ecm_core::error::AppError;
use sqlx::{postgres::PgPoolOptions, PgPool};
use tokio::sync::RwLock;
use uuid::Uuid;

/// Contexte injecté dans chaque requête métier : l'unique chemin vers la base d'un tenant.
#[derive(Clone)]
pub struct TenantContext {
    pub tenant_id: Uuid,
    pub slug: String,
    pub pool: PgPool,
}

#[async_trait]
pub trait SecretResolver: Send + Sync {
    async fn resolve(&self, reference: &str) -> Result<String, AppError>;
}

/// Développement : `env:NOM_VARIABLE`. En production, remplacer par Vault / AWS Secrets Manager, etc.
pub struct EnvSecretResolver;

#[async_trait]
impl SecretResolver for EnvSecretResolver {
    async fn resolve(&self, reference: &str) -> Result<String, AppError> {
        let var = reference
            .strip_prefix("env:")
            .ok_or_else(|| AppError::Internal("unsupported secret reference scheme".into()))?;
        std::env::var(var).map_err(|_| AppError::Internal(format!("secret `{var}` is not set")))
    }
}

/// `file:/chemin/secret` : secret monté en fichier (Docker/Kubernetes secrets, volume partagé avec le worker).
pub struct FileSecretResolver;

#[async_trait]
impl SecretResolver for FileSecretResolver {
    async fn resolve(&self, reference: &str) -> Result<String, AppError> {
        let path = reference.strip_prefix("file:").ok_or_else(|| AppError::Internal("unsupported secret reference scheme".into()))?;
        let content = tokio::fs::read_to_string(path).await.map_err(|e| AppError::Internal(format!("secret illisible ({path}) : {e}")))?;
        Ok(content.trim().to_owned())
    }
}

/// Route la référence vers `env:` ou `file:` (un résolveur Vault / gestionnaire cloud s'ajoutera ici).
pub struct CompositeSecretResolver;

#[async_trait]
impl SecretResolver for CompositeSecretResolver {
    async fn resolve(&self, reference: &str) -> Result<String, AppError> {
        if reference.starts_with("file:") {
            FileSecretResolver.resolve(reference).await
        } else {
            EnvSecretResolver.resolve(reference).await
        }
    }
}

#[derive(Clone, Debug)]
pub struct PoolLimits {
    pub max_pools: usize,
    pub max_connections_per_pool: u32,
    pub idle_ttl: Duration,
}

impl Default for PoolLimits {
    fn default() -> Self {
        Self { max_pools: 50, max_connections_per_pool: 5, idle_ttl: Duration::from_secs(600) }
    }
}

struct PoolEntry {
    pool: PgPool,
    last_used: Instant,
}

pub struct TenantDatabaseProvider {
    control: PgPool,
    secrets: Arc<dyn SecretResolver>,
    limits: PoolLimits,
    pools: RwLock<HashMap<Uuid, PoolEntry>>,
}

impl TenantDatabaseProvider {
    pub fn new(control: PgPool, secrets: Arc<dyn SecretResolver>, limits: PoolLimits) -> Self {
        Self { control, secrets, limits, pools: RwLock::new(HashMap::new()) }
    }

    pub async fn context_for_slug(&self, slug: &str) -> Result<TenantContext, AppError> {
        let row: Option<(Uuid, String)> = sqlx::query_as(
            "SELECT t.id, d.secret_ref
               FROM tenants t JOIN tenant_databases d ON d.tenant_id = t.id
              WHERE t.slug = $1 AND t.status = 'active'",
        )
        .bind(slug)
        .fetch_optional(&self.control)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;

        let (tenant_id, secret_ref) = row.ok_or(AppError::TenantUnavailable)?;
        let pool = self.pool_for(tenant_id, &secret_ref).await?;
        Ok(TenantContext { tenant_id, slug: slug.to_owned(), pool })
    }

    async fn pool_for(&self, tenant_id: Uuid, secret_ref: &str) -> Result<PgPool, AppError> {
        if let Some(entry) = self.pools.write().await.get_mut(&tenant_id) {
            entry.last_used = Instant::now();
            return Ok(entry.pool.clone());
        }

        // Résolution du secret hors verrou ; connexion paresseuse (aucun I/O sous verrou).
        let url = self.secrets.resolve(secret_ref).await?;
        let pool = PgPoolOptions::new()
            .max_connections(self.limits.max_connections_per_pool)
            .acquire_timeout(Duration::from_secs(5))
            .connect_lazy(&url)
            .map_err(|e| AppError::Internal(e.to_string()))?;

        let mut pools = self.pools.write().await;
        if let Some(existing) = pools.get_mut(&tenant_id) {
            // Un autre appel concurrent a déjà créé le pool : pas de doublon.
            existing.last_used = Instant::now();
            let shared = existing.pool.clone();
            tokio::spawn(async move { pool.close().await });
            return Ok(shared);
        }
        self.evict(&mut pools);
        pools.insert(tenant_id, PoolEntry { pool: pool.clone(), last_used: Instant::now() });
        Ok(pool)
    }

    /// Ferme d'abord les pools inactifs, puis le moins récemment utilisé si le plafond est atteint.
    fn evict(&self, pools: &mut HashMap<Uuid, PoolEntry>) {
        let ttl = self.limits.idle_ttl;
        let stale: Vec<Uuid> =
            pools.iter().filter(|(_, e)| e.last_used.elapsed() > ttl).map(|(k, _)| *k).collect();
        for id in stale {
            if let Some(e) = pools.remove(&id) {
                tokio::spawn(async move { e.pool.close().await });
            }
        }
        while pools.len() >= self.limits.max_pools {
            let Some(oldest) = pools.iter().min_by_key(|(_, e)| e.last_used).map(|(k, _)| *k) else { break };
            if let Some(e) = pools.remove(&oldest) {
                tracing::warn!(tenant_id = %oldest, "pool tenant évincé (plafond atteint)");
                tokio::spawn(async move { e.pool.close().await });
            }
        }
    }
}
