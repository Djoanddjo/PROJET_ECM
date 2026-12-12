use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::domain::{
    entities::Student,
    value_objects::{Gender, StudentStatus},
};

#[derive(Debug, Deserialize)]
pub struct CreateStudentDto {
    pub first_name: String,
    pub last_name: String,
    pub birth_date: NaiveDate,
    pub gender: Option<Gender>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateStudentDto {
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub birth_date: Option<NaiveDate>,
    pub gender: Option<Gender>,
}

#[derive(Debug, Deserialize)]
pub struct ChangeStatusDto {
    pub status: StudentStatus,
}

#[derive(Debug, Deserialize)]
pub struct ListStudentsQuery {
    pub page: Option<u32>,
    pub per_page: Option<u32>,
    pub q: Option<String>,
    pub status: Option<StudentStatus>,
}

#[derive(Debug, Serialize)]
pub struct StudentResponse {
    pub id: Uuid,
    pub student_number: String,
    pub first_name: String,
    pub last_name: String,
    pub birth_date: NaiveDate,
    pub gender: Option<Gender>,
    pub status: StudentStatus,
    /// Transitions autorisées par le domaine : le frontend n'a pas à dupliquer la règle.
    pub allowed_transitions: Vec<StudentStatus>,
}

impl From<&Student> for StudentResponse {
    fn from(s: &Student) -> Self {
        Self {
            id: s.id,
            student_number: s.number.as_str().to_owned(),
            first_name: s.first_name.clone(),
            last_name: s.last_name.clone(),
            birth_date: s.birth_date,
            gender: s.gender,
            status: s.status,
            allowed_transitions: s.status.next_states().to_vec(),
        }
    }
}
