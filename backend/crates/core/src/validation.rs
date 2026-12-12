use crate::error::{AppError, FieldError};

/// Accumulateur d'erreurs de validation : renvoie tous les champs fautifs d'un coup.
#[derive(Default)]
pub struct Check(Vec<FieldError>);

impl Check {
    pub fn fail(&mut self, field: &str, message: &str) {
        self.0.push(FieldError { field: field.into(), message: message.into() });
    }

    /// Texte nettoyé, longueur en caractères comprise entre `min` et `max`.
    pub fn text(&mut self, field: &str, value: &str, min: usize, max: usize) -> String {
        let t = value.trim();
        let n = t.chars().count();
        if n < min {
            self.fail(field, "Ce champ est obligatoire.");
        } else if n > max {
            self.fail(field, &format!("{max} caractères maximum."));
        }
        t.to_owned()
    }

    pub fn done(self) -> Result<(), AppError> {
        if self.0.is_empty() { Ok(()) } else { Err(AppError::Validation(self.0)) }
    }
}
