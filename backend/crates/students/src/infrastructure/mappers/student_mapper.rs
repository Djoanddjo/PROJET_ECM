use ecm_core::error::AppError;

use crate::{
    domain::{
        entities::Student,
        value_objects::{Gender, StudentNumber, StudentStatus},
    },
    infrastructure::persistence::student_model::StudentRow,
};

pub fn to_entity(r: StudentRow) -> Result<Student, AppError> {
    let status = StudentStatus::parse(&r.status).ok_or_else(|| AppError::Internal(format!("statut inconnu en base : {}", r.status)))?;
    Ok(Student {
        id: r.id,
        number: StudentNumber::parse(&r.student_number)?,
        first_name: r.first_name,
        last_name: r.last_name,
        birth_date: r.birth_date,
        gender: r.gender.as_deref().and_then(Gender::parse),
        status,
    })
}
