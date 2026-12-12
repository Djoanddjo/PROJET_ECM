use async_trait::async_trait;
use chrono::NaiveDate;
use ecm_core::error::AppError;
use uuid::Uuid;

use super::models::*;

#[async_trait]
pub trait AcademicRepository: Send + Sync {
    async fn list_years(&self) -> Result<Vec<AcademicYear>, AppError>;
    async fn create_year(&self, y: &NewAcademicYear) -> Result<AcademicYear, AppError>;
    /// Atomique : une seule année courante à tout instant.
    async fn set_current_year(&self, id: Uuid) -> Result<AcademicYear, AppError>;

    async fn list_campuses(&self) -> Result<Vec<Campus>, AppError>;
    async fn create_campus(&self, c: &NewCampus) -> Result<Campus, AppError>;

    async fn list_classes(&self, year: Option<Uuid>, campus: Option<Uuid>) -> Result<Vec<Class>, AppError>;
    async fn get_class(&self, id: Uuid) -> Result<Option<Class>, AppError>;
    async fn create_class(&self, c: &NewClass) -> Result<Class, AppError>;

    async fn list_subjects(&self) -> Result<Vec<Subject>, AppError>;
    async fn create_subject(&self, s: &NewSubject) -> Result<Subject, AppError>;

    /// Transaction : verrouille classe + élève, applique `rules::check_enrollment`, insère, active l'élève admis.
    async fn enroll(&self, e: &NewEnrollment, today: NaiveDate) -> Result<Enrollment, AppError>;
    async fn list_enrollments(&self, f: &EnrollmentFilter) -> Result<Vec<Enrollment>, AppError>;
    async fn withdraw(&self, id: Uuid, today: NaiveDate) -> Result<Enrollment, AppError>;

    async fn list_teachers(&self, q: Option<&str>, include_inactive: bool) -> Result<Vec<Teacher>, AppError>;
    async fn get_teacher(&self, id: Uuid) -> Result<Option<Teacher>, AppError>;
    async fn create_teacher(&self, t: &NewTeacher) -> Result<Teacher, AppError>;
    async fn update_teacher(&self, id: Uuid, t: &UpdateTeacher) -> Result<Teacher, AppError>;

    async fn list_assignments(&self, f: &AssignmentFilter) -> Result<Vec<ClassSubject>, AppError>;
    /// Verrouille l'enseignant (FOR SHARE) pour qu'il ne soit pas désactivé pendant l'affectation.
    async fn assign(&self, a: &NewAssignment) -> Result<ClassSubject, AppError>;
    async fn update_assignment(&self, id: Uuid, u: &UpdateAssignment) -> Result<ClassSubject, AppError>;
    async fn remove_assignment(&self, id: Uuid) -> Result<(), AppError>;
}
