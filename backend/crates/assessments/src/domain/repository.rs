use async_trait::async_trait;
use ecm_core::error::AppError;
use uuid::Uuid;

use super::{averages::ScoreRow, models::*};

#[async_trait]
pub trait AssessmentRepository: Send + Sync {
    async fn list_terms(&self, academic_year_id: Option<Uuid>) -> Result<Vec<Term>, AppError>;
    async fn create_term(&self, t: &NewTerm) -> Result<Term, AppError>;

    /// `only_user` : se limite aux évaluations des matières enseignées par cet utilisateur.
    async fn list_assessments(&self, f: &AssessmentFilter, only_user: Option<Uuid>) -> Result<Vec<Assessment>, AppError>;
    async fn get_assessment(&self, id: Uuid) -> Result<Option<Assessment>, AppError>;
    /// L'utilisateur est-il l'enseignant (actif) de cette matière dans cette classe ?
    async fn is_owner(&self, class_subject_id: Uuid, user_id: Uuid) -> Result<bool, AppError>;
    async fn create_assessment(&self, a: &NewAssessment, created_by: Uuid) -> Result<Assessment, AppError>;

    async fn roster_grades(&self, assessment_id: Uuid) -> Result<Vec<GradeRow>, AppError>;
    /// Transaction : verrouille l'évaluation, refuse si publiée, vérifie les inscriptions, upsert/efface.
    async fn save_grades(&self, assessment_id: Uuid, entered_by: Uuid, grades: &[GradeInput]) -> Result<(), AppError>;
    /// Publication refusée tant qu'un élève actif n'a ni note ni absence.
    async fn set_published(&self, assessment_id: Uuid, published: bool) -> Result<Assessment, AppError>;

    async fn score_rows(&self, class_id: Uuid, term_id: Uuid) -> Result<Vec<ScoreRow>, AppError>;
}
