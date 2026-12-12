use ecm_core::error::AppError;
use serde::Serialize;

/// Matricule au format `ECM-AAAA-NNNN` (ex. ECM-2026-0001).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StudentNumber(String);

impl StudentNumber {
    pub fn new(year: i32, sequence: u32) -> Result<Self, AppError> {
        if !(2000..=2999).contains(&year) {
            return Err(AppError::validation("student_number", "Année invalide."));
        }
        if sequence == 0 || sequence > 999_999 {
            return Err(AppError::validation("student_number", "Séquence invalide."));
        }
        Ok(Self(format!("ECM-{year}-{sequence:04}")))
    }

    pub fn parse(raw: &str) -> Result<Self, AppError> {
        let invalid = || AppError::validation("student_number", "Format attendu : ECM-AAAA-NNNN.");
        let parts: Vec<&str> = raw.split('-').collect();
        match parts.as_slice() {
            ["ECM", y, s] => Self::new(y.parse().map_err(|_| invalid())?, s.parse().map_err(|_| invalid())?),
            _ => Err(invalid()),
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_with_zero_padding() {
        assert_eq!(StudentNumber::new(2026, 1).unwrap().as_str(), "ECM-2026-0001");
    }

    #[test]
    fn parse_roundtrip_and_rejects_garbage() {
        assert_eq!(StudentNumber::parse("ECM-2026-0042").unwrap().as_str(), "ECM-2026-0042");
        assert!(StudentNumber::parse("XYZ-2026-1").is_err());
        assert!(StudentNumber::new(2026, 0).is_err());
    }
}
