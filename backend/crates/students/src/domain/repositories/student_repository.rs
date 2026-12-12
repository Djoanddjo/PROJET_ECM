use async_trait::async_trait;
use ecm_core::error::AppError;
use uuid::Uuid;

use crate::domain::{
    entities::Student,
    value_objects::{StudentNumber, StudentStatus},
};

pub struct ListFilter {
    pub q: Option<String>,
    pub status: Option<StudentStatus>,
    pub page: u32,
    pub per_page: u32,
}

/// Port du domaine ; implémentation SQLx dans `infrastructure/`.
#[async_trait]
pub trait StudentRepository: Send + Sync {
    /// Réserve atomiquement le prochain matricule de l'année.
    async fn next_number(&self, year: i32) -> Result<StudentNumber, AppError>;
    async fn insert(&self, student: &Student) -> Result<(), AppError>;
    async fn find_by_id(&self, id: Uuid) -> Result<Option<Student>, AppError>;
    async fn update(&self, student: &Student) -> Result<(), AppError>;
    /// Sans filtre de statut, les dossiers archivés sont masqués.
    async fn list(&self, filter: &ListFilter) -> Result<(Vec<Student>, u64), AppError>;
}
