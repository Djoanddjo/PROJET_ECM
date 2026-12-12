use std::collections::BTreeSet;

use ecm_core::error::AppError;
use serde::Serialize;
use uuid::Uuid;

/// Utilisateur authentifié et ses permissions effectives (rôles à portée globale).
#[derive(Debug, Clone, Serialize)]
pub struct AuthUser {
    pub id: Uuid,
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub permissions: BTreeSet<String>,
    /// Mot de passe temporaire : seules /auth/me, /auth/logout et /auth/change-password restent accessibles.
    pub must_change_password: bool,
}

impl AuthUser {
    pub fn can(&self, permission: &str) -> bool {
        self.permissions.contains(permission)
    }

    /// Contrôle serveur : à appeler au début de chaque cas d'usage protégé.
    pub fn require(&self, permission: &str) -> Result<(), AppError> {
        if self.can(permission) { Ok(()) } else { Err(AppError::Forbidden) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn require_checks_exact_permission() {
        let u = AuthUser {
            id: Uuid::nil(),
            email: "a@b.c".into(),
            first_name: "A".into(),
            last_name: "B".into(),
            permissions: ["finance.payment.read".to_string()].into(),
            must_change_password: false,
        };
        assert!(u.require("finance.payment.read").is_ok());
        assert!(matches!(u.require("finance.payment.create"), Err(AppError::Forbidden)));
    }
}
