use async_trait::async_trait;
use aws_sdk_s3::{
    config::{BehaviorVersion, Credentials, Region},
    primitives::ByteStream,
    Client,
};
use ecm_core::error::AppError;

use super::{validate_key, ObjectStore};

/// S3-compatible (MinIO en développement : `force_path_style`). Le bucket est créé s'il n'existe pas.
pub struct S3Store {
    client: Client,
    bucket: String,
}

impl S3Store {
    pub async fn connect(endpoint: Option<String>, region: String, bucket: String, access_key: String, secret_key: String) -> Result<Self, AppError> {
        let mut b = aws_sdk_s3::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .region(Region::new(region))
            .credentials_provider(Credentials::new(access_key, secret_key, None, None, "ecm"))
            .force_path_style(true);
        if let Some(e) = endpoint {
            b = b.endpoint_url(e);
        }
        let client = Client::from_conf(b.build());
        if client.head_bucket().bucket(&bucket).send().await.is_err() {
            client.create_bucket().bucket(&bucket).send().await.map_err(|e| AppError::Internal(format!("bucket {bucket} : {e}")))?;
        }
        Ok(Self { client, bucket })
    }
}

#[async_trait]
impl ObjectStore for S3Store {
    async fn put(&self, key: &str, bytes: Vec<u8>, content_type: &str) -> Result<(), AppError> {
        validate_key(key)?;
        self.client
            .put_object()
            .bucket(&self.bucket)
            .key(key)
            .content_type(content_type)
            .body(ByteStream::from(bytes))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("S3 put : {e}")))?;
        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<(), AppError> {
        validate_key(key)?;
        self.client.delete_object().bucket(&self.bucket).key(key).send().await.map_err(|e| AppError::Internal(format!("S3 delete : {e}")))?;
        Ok(())
    }

    async fn get(&self, key: &str) -> Result<Vec<u8>, AppError> {
        validate_key(key)?;
        let out = self.client.get_object().bucket(&self.bucket).key(key).send().await.map_err(|e| AppError::Internal(format!("S3 get : {e}")))?;
        let data = out.body.collect().await.map_err(|e| AppError::Internal(format!("S3 lecture : {e}")))?;
        Ok(data.into_bytes().to_vec())
    }
}
