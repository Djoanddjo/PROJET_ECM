//! Stockage objet : disque (développement, tests) ou S3-compatible (MinIO, AWS…).
//! Les clés sont toujours construites par le serveur (`tenants/<id>/…`) ; jamais depuis une entrée utilisateur.
use std::{path::PathBuf, sync::Arc};

use async_trait::async_trait;
use ecm_core::error::AppError;

pub mod fs;
#[cfg(feature = "s3")]
pub mod s3;

#[async_trait]
pub trait ObjectStore: Send + Sync {
    async fn put(&self, key: &str, bytes: Vec<u8>, content_type: &str) -> Result<(), AppError>;
    async fn get(&self, key: &str) -> Result<Vec<u8>, AppError>;
    /// Idempotent : supprimer une clé absente n'est pas une erreur.
    async fn delete(&self, key: &str) -> Result<(), AppError>;
}

/// Refuse toute clé pouvant sortir de la racine ou contenir des caractères inattendus.
pub fn validate_key(key: &str) -> Result<(), AppError> {
    let ok = !key.is_empty()
        && key.len() <= 512
        && !key.starts_with('/')
        && key.split('/').all(|seg| !seg.is_empty() && seg != "." && seg != "..")
        && key.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | '/'));
    if ok { Ok(()) } else { Err(AppError::Internal(format!("clé de stockage invalide : {key}"))) }
}

/// STORAGE_BACKEND = `fs` (défaut ; STORAGE_FS_DIR) ou `s3` (S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY).
pub async fn from_env() -> Result<Arc<dyn ObjectStore>, AppError> {
    from_env_prefixed("").await
}

/// Même configuration avec un préfixe (`BACKUP` → BACKUP_STORAGE_BACKEND, BACKUP_S3_BUCKET…) :
/// les sauvegardes vivent dans un stockage distinct de la production.
pub async fn from_env_prefixed(prefix: &str) -> Result<Arc<dyn ObjectStore>, AppError> {
    let n = |base: &str| if prefix.is_empty() { base.to_owned() } else { format!("{prefix}_{base}") };
    let var = |base: &str| std::env::var(n(base)).map_err(|_| AppError::Internal(format!("{} manquant", n(base))));
    match std::env::var(n("STORAGE_BACKEND")).unwrap_or_else(|_| "fs".into()).as_str() {
        "fs" => Ok(Arc::new(fs::FsStore::new(PathBuf::from(std::env::var(n("STORAGE_FS_DIR")).unwrap_or_else(|_| if prefix.is_empty() { "./storage-data".into() } else { "./backup-data".into() }))))),
        #[cfg(feature = "s3")]
        "s3" => Ok(Arc::new(
            s3::S3Store::connect(std::env::var(n("S3_ENDPOINT")).ok(), std::env::var(n("S3_REGION")).unwrap_or_else(|_| "us-east-1".into()), var("S3_BUCKET")?, var("S3_ACCESS_KEY")?, var("S3_SECRET_KEY")?).await?,
        )),
        other => Err(AppError::Internal(format!("{} inconnu ou non compilé : {other}", n("STORAGE_BACKEND")))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_validation() {
        assert!(validate_key("tenants/abc-123/receipts/x.pdf").is_ok());
        for bad in ["", "/abs/x", "a/../b", "a//b", "./x", "a/b\\c", "a/é.pdf", "a b", "../x"] {
            assert!(validate_key(bad).is_err(), "{bad}");
        }
    }
}
