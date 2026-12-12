use chrono::NaiveDate;
use ecm_core::error::{AppError, FieldError};
use uuid::Uuid;

use crate::domain::value_objects::{Gender, StudentNumber, StudentStatus};

#[derive(Debug, Clone)]
pub struct Student {
    pub id: Uuid,
    pub number: StudentNumber,
    pub first_name: String,
    pub last_name: String,
    pub birth_date: NaiveDate,
    pub gender: Option<Gender>,
    pub status: StudentStatus,
}

impl Student {
    /// Valide l'état civil et renvoie prénom/nom nettoyés. Appelé avant de réserver un matricule (pas de trou inutile).
    pub fn validate_profile(first: &str, last: &str, birth: NaiveDate, today: NaiveDate) -> Result<(String, String), AppError> {
        let (first, last) = (first.trim(), last.trim());
        let mut errors = Vec::new();
        let mut bad = |field: &str, message: &str| errors.push(FieldError { field: field.into(), message: message.into() });
        if first.is_empty() { bad("first_name", "Ce champ est obligatoire."); }
        if last.is_empty() { bad("last_name", "Ce champ est obligatoire."); }
        if first.chars().count() > 100 { bad("first_name", "100 caractères maximum."); }
        if last.chars().count() > 100 { bad("last_name", "100 caractères maximum."); }
        if birth >= today { bad("birth_date", "La date de naissance doit être passée."); }
        if errors.is_empty() { Ok((first.into(), last.into())) } else { Err(AppError::Validation(errors)) }
    }

    pub fn admit(
        number: StudentNumber,
        first_name: &str,
        last_name: &str,
        birth_date: NaiveDate,
        gender: Option<Gender>,
        today: NaiveDate,
    ) -> Result<Self, AppError> {
        let (first, last) = Self::validate_profile(first_name, last_name, birth_date, today)?;
        Ok(Self { id: Uuid::new_v4(), number, first_name: first, last_name: last, birth_date, gender, status: StudentStatus::Admitted })
    }

    pub fn update_profile(
        &mut self,
        first: Option<&str>,
        last: Option<&str>,
        birth: Option<NaiveDate>,
        gender: Option<Gender>,
        today: NaiveDate,
    ) -> Result<(), AppError> {
        if self.status == StudentStatus::Archived {
            return Err(AppError::Conflict("Un dossier archivé ne peut plus être modifié.".into()));
        }
        let birth = birth.unwrap_or(self.birth_date);
        let (f, l) = Self::validate_profile(first.unwrap_or(&self.first_name), last.unwrap_or(&self.last_name), birth, today)?;
        self.first_name = f;
        self.last_name = l;
        self.birth_date = birth;
        if gender.is_some() { self.gender = gender; }
        Ok(())
    }

    pub fn change_status(&mut self, next: StudentStatus) -> Result<(), AppError> {
        if !self.status.can_transition_to(next) {
            return Err(AppError::Conflict(format!("transition {} → {} interdite", self.status.as_str(), next.as_str())));
        }
        self.status = next;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    #[test]
    fn rejects_blank_names_and_future_birth() {
        let n = StudentNumber::new(2026, 1).unwrap();
        match Student::admit(n, " ", "Dupont", d(2030, 1, 1), None, d(2026, 9, 1)).unwrap_err() {
            AppError::Validation(v) => assert_eq!(v.len(), 2),
            _ => panic!("validation attendue"),
        }
    }

    #[test]
    fn lifecycle_and_archived_is_frozen() {
        let n = StudentNumber::new(2026, 1).unwrap();
        let mut s = Student::admit(n, "Jean", "Dupont", d(2014, 3, 2), Some(Gender::M), d(2026, 9, 1)).unwrap();
        s.change_status(StudentStatus::Active).unwrap();
        assert!(s.change_status(StudentStatus::Admitted).is_err());
        s.change_status(StudentStatus::Archived).unwrap();
        assert!(s.update_profile(Some("Paul"), None, None, None, d(2026, 9, 1)).is_err());
    }

    #[test]
    fn partial_update_keeps_other_fields() {
        let n = StudentNumber::new(2026, 2).unwrap();
        let mut s = Student::admit(n, "Awa", "Mbarga", d(2013, 5, 5), None, d(2026, 9, 1)).unwrap();
        s.update_profile(Some(" Awa-Marie "), None, None, Some(Gender::F), d(2026, 9, 1)).unwrap();
        assert_eq!((s.first_name.as_str(), s.last_name.as_str()), ("Awa-Marie", "Mbarga"));
        assert_eq!(s.gender, Some(Gender::F));
    }
}
