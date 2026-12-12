use ecm_core::error::AppError;
use uuid::Uuid;

use crate::domain::{
    averages::{compute_averages, StudentAverages},
    models::*,
    repository::AssessmentRepository,
};

/// Qui agit, et avec quelle étendue :
/// - `manage_all` : écrit partout (administrateur) ; `view_all` : lit partout (direction) ;
/// - sinon, l'enseignant n'agit que sur les matières qui lui sont affectées.
pub struct Actor {
    pub user_id: Uuid,
    pub view_all: bool,
    pub manage_all: bool,
}

impl Actor {
    fn reads_all(&self) -> bool {
        self.view_all || self.manage_all
    }
}

pub struct AssessmentUseCases<'a> {
    repo: &'a dyn AssessmentRepository,
}

impl<'a> AssessmentUseCases<'a> {
    pub fn new(repo: &'a dyn AssessmentRepository) -> Self {
        Self { repo }
    }

    async fn ensure_write(&self, actor: &Actor, class_subject_id: Uuid) -> Result<(), AppError> {
        if actor.manage_all || self.repo.is_owner(class_subject_id, actor.user_id).await? { Ok(()) } else { Err(AppError::Forbidden) }
    }

    async fn ensure_read(&self, actor: &Actor, class_subject_id: Uuid) -> Result<(), AppError> {
        if actor.reads_all() || self.repo.is_owner(class_subject_id, actor.user_id).await? { Ok(()) } else { Err(AppError::Forbidden) }
    }

    async fn load(&self, id: Uuid) -> Result<Assessment, AppError> {
        self.repo.get_assessment(id).await?.ok_or_else(|| AppError::NotFound("évaluation".into()))
    }

    pub async fn list_terms(&self, year: Option<Uuid>) -> Result<Vec<Term>, AppError> {
        self.repo.list_terms(year).await
    }
    pub async fn create_term(&self, t: NewTerm) -> Result<Term, AppError> {
        self.repo.create_term(&t.validate()?).await
    }

    pub async fn list_assessments(&self, actor: &Actor, f: AssessmentFilter) -> Result<Vec<Assessment>, AppError> {
        let only = if actor.reads_all() { None } else { Some(actor.user_id) };
        self.repo.list_assessments(&f, only).await
    }

    pub async fn get_assessment(&self, actor: &Actor, id: Uuid) -> Result<Assessment, AppError> {
        let a = self.load(id).await?;
        self.ensure_read(actor, a.class_subject_id).await?;
        Ok(a)
    }

    pub async fn create_assessment(&self, actor: &Actor, a: NewAssessment) -> Result<Assessment, AppError> {
        let a = a.validate()?;
        self.ensure_write(actor, a.class_subject_id).await?;
        self.repo.create_assessment(&a, actor.user_id).await
    }

    pub async fn grades(&self, actor: &Actor, id: Uuid) -> Result<Vec<GradeRow>, AppError> {
        let a = self.load(id).await?;
        self.ensure_read(actor, a.class_subject_id).await?;
        self.repo.roster_grades(id).await
    }

    pub async fn save_grades(&self, actor: &Actor, id: Uuid, body: SaveGrades) -> Result<Vec<GradeRow>, AppError> {
        let a = self.load(id).await?;
        self.ensure_write(actor, a.class_subject_id).await?;
        let grades = body.validate(a.max_score)?;
        self.repo.save_grades(id, actor.user_id, &grades).await?;
        self.repo.roster_grades(id).await
    }

    pub async fn set_published(&self, actor: &Actor, id: Uuid, published: bool) -> Result<Assessment, AppError> {
        let a = self.load(id).await?;
        self.ensure_write(actor, a.class_subject_id).await?;
        self.repo.set_published(id, published).await
    }

    /// Moyennes d'une classe pour une période (évaluations publiées uniquement) : vue direction/administration.
    pub async fn averages(&self, actor: &Actor, class_id: Uuid, term_id: Uuid) -> Result<Vec<StudentAverages>, AppError> {
        if !actor.reads_all() {
            return Err(AppError::Forbidden);
        }
        Ok(compute_averages(&self.repo.score_rows(class_id, term_id).await?))
    }
}
