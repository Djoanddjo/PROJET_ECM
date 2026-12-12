use chrono::NaiveDate;
use uuid::Uuid;

/// Modèle de persistance (table `students`), distinct de l'entité du domaine.
#[derive(sqlx::FromRow)]
pub struct StudentRow {
    pub id: Uuid,
    pub student_number: String,
    pub first_name: String,
    pub last_name: String,
    pub birth_date: NaiveDate,
    pub gender: Option<String>,
    pub status: String,
}
