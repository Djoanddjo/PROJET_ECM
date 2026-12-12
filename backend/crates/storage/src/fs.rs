use std::path::PathBuf;

use async_trait::async_trait;
use ecm_core::error::AppError;

use super::{validate_key, ObjectStore};

pub struct FsStore {
    root: PathBuf,
}

impl FsStore {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }
    pub fn root(&self) -> &PathBuf {
        &self.root
    }
}

fn io(e: std::io::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[async_trait]
impl ObjectStore for FsStore {
    async fn put(&self, key: &str, bytes: Vec<u8>, _content_type: &str) -> Result<(), AppError> {
        validate_key(key)?;
        let path = self.root.join(key);
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent).await.map_err(io)?;
        }
        let tmp = path.with_extension("tmp");
        tokio::fs::write(&tmp, bytes).await.map_err(io)?;
        tokio::fs::rename(&tmp, &path).await.map_err(io)
    }

    async fn delete(&self, key: &str) -> Result<(), AppError> {
        validate_key(key)?;
        match tokio::fs::remove_file(self.root.join(key)).await {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(io(e)),
        }
    }

    async fn get(&self, key: &str) -> Result<Vec<u8>, AppError> {
        validate_key(key)?;
        tokio::fs::read(self.root.join(key)).await.map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound { AppError::NotFound("fichier".into()) } else { io(e) }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn roundtrip_overwrite_and_traversal() {
        let dir = std::env::temp_dir().join(format!("ecm-fs-{}", uuid::Uuid::new_v4()));
        let s = FsStore::new(dir.clone());
        s.put("tenants/t1/a.pdf", b"v1".to_vec(), "application/pdf").await.unwrap();
        s.put("tenants/t1/a.pdf", b"v2".to_vec(), "application/pdf").await.unwrap();
        assert_eq!(s.get("tenants/t1/a.pdf").await.unwrap(), b"v2");
        assert!(matches!(s.get("tenants/t1/missing.pdf").await, Err(AppError::NotFound(_))));
        s.delete("tenants/t1/a.pdf").await.unwrap();
        s.delete("tenants/t1/a.pdf").await.unwrap();
        assert!(matches!(s.get("tenants/t1/a.pdf").await, Err(AppError::NotFound(_))));
        assert!(s.put("../evil.pdf", vec![], "x").await.is_err());
        assert!(s.get("tenants/../../etc/passwd").await.is_err());
        std::fs::remove_dir_all(dir).ok();
    }
}
