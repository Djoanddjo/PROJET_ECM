use ecm_core::error::AppError;

/// Règle d'inscription (pure, testable) ; la transaction qui l'appelle verrouille la classe et l'élève.
pub fn check_enrollment(student_status: &str, active_in_class: i64, capacity: i32) -> Result<(), AppError> {
    if !matches!(student_status, "admitted" | "active") {
        return Err(AppError::Conflict("Seul un élève admis ou actif peut être inscrit.".into()));
    }
    if active_in_class >= capacity as i64 {
        return Err(AppError::Conflict("La classe est complète.".into()));
    }
    Ok(())
}

/// Un enseignant désactivé (départ, congé long) ne reçoit plus de nouvelle affectation.
pub fn check_teacher_assignable(is_active: bool) -> Result<(), AppError> {
    if is_active { Ok(()) } else { Err(AppError::Conflict("Cet enseignant est désactivé.".into())) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capacity_and_status_rules() {
        assert!(check_enrollment("admitted", 39, 40).is_ok());
        assert!(check_enrollment("active", 40, 40).is_err());
        assert!(check_enrollment("archived", 0, 40).is_err());
        assert!(check_enrollment("graduated", 0, 40).is_err());
        assert!(check_teacher_assignable(true).is_ok() && check_teacher_assignable(false).is_err());
    }
}
