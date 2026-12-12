use chrono::NaiveDate;
use ecm_core::error::AppError;
use uuid::Uuid;

use crate::domain::{models::*, repository::AcademicRepository};

pub struct AcademicUseCases<'a> {
    repo: &'a dyn AcademicRepository,
}

impl<'a> AcademicUseCases<'a> {
    pub fn new(repo: &'a dyn AcademicRepository) -> Self {
        Self { repo }
    }

    pub async fn list_years(&self) -> Result<Vec<AcademicYear>, AppError> {
        self.repo.list_years().await
    }
    pub async fn create_year(&self, y: NewAcademicYear) -> Result<AcademicYear, AppError> {
        self.repo.create_year(&y.validate()?).await
    }
    pub async fn set_current_year(&self, id: Uuid) -> Result<AcademicYear, AppError> {
        self.repo.set_current_year(id).await
    }

    pub async fn list_campuses(&self) -> Result<Vec<Campus>, AppError> {
        self.repo.list_campuses().await
    }
    pub async fn create_campus(&self, c: NewCampus) -> Result<Campus, AppError> {
        self.repo.create_campus(&c.validate()?).await
    }

    pub async fn list_classes(&self, year: Option<Uuid>, campus: Option<Uuid>) -> Result<Vec<Class>, AppError> {
        self.repo.list_classes(year, campus).await
    }
    pub async fn get_class(&self, id: Uuid) -> Result<Class, AppError> {
        self.repo.get_class(id).await?.ok_or_else(|| AppError::NotFound("classe".into()))
    }
    pub async fn create_class(&self, c: NewClass) -> Result<Class, AppError> {
        self.repo.create_class(&c.validate()?).await
    }

    pub async fn list_subjects(&self) -> Result<Vec<Subject>, AppError> {
        self.repo.list_subjects().await
    }
    pub async fn create_subject(&self, s: NewSubject) -> Result<Subject, AppError> {
        self.repo.create_subject(&s.validate()?).await
    }

    pub async fn enroll(&self, e: NewEnrollment, today: NaiveDate) -> Result<Enrollment, AppError> {
        self.repo.enroll(&e, today).await
    }
    /// Au moins un filtre (classe, élève ou année) : pas de liste globale non bornée.
    pub async fn list_enrollments(&self, f: EnrollmentFilter) -> Result<Vec<Enrollment>, AppError> {
        if f.class_id.is_none() && f.student_id.is_none() && f.academic_year_id.is_none() {
            return Err(AppError::validation("filter", "Précisez class_id, student_id ou academic_year_id."));
        }
        self.repo.list_enrollments(&f).await
    }
    pub async fn withdraw(&self, id: Uuid, today: NaiveDate) -> Result<Enrollment, AppError> {
        self.repo.withdraw(id, today).await
    }

    pub async fn list_teachers(&self, q: Option<String>, include_inactive: bool) -> Result<Vec<Teacher>, AppError> {
        let q = q.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
        self.repo.list_teachers(q.as_deref(), include_inactive).await
    }
    pub async fn get_teacher(&self, id: Uuid) -> Result<Teacher, AppError> {
        self.repo.get_teacher(id).await?.ok_or_else(|| AppError::NotFound("enseignant".into()))
    }
    pub async fn create_teacher(&self, t: NewTeacher) -> Result<Teacher, AppError> {
        self.repo.create_teacher(&t.validate()?).await
    }
    pub async fn update_teacher(&self, id: Uuid, t: UpdateTeacher) -> Result<Teacher, AppError> {
        self.repo.update_teacher(id, &t.validate()?).await
    }

    /// Au moins un filtre (classe ou enseignant).
    pub async fn list_assignments(&self, f: AssignmentFilter) -> Result<Vec<ClassSubject>, AppError> {
        if f.class_id.is_none() && f.teacher_id.is_none() {
            return Err(AppError::validation("filter", "Précisez class_id ou teacher_id."));
        }
        self.repo.list_assignments(&f).await
    }
    pub async fn assign(&self, a: NewAssignment) -> Result<ClassSubject, AppError> {
        self.repo.assign(&a.validate()?).await
    }
    pub async fn update_assignment(&self, id: Uuid, u: UpdateAssignment) -> Result<ClassSubject, AppError> {
        self.repo.update_assignment(id, &u.validate()?).await
    }
    pub async fn remove_assignment(&self, id: Uuid) -> Result<(), AppError> {
        self.repo.remove_assignment(id).await
    }
}
