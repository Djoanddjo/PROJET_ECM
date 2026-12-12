use std::sync::OnceLock;

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use ecm_core::error::AppError;

pub const MAX_PASSWORD_LEN: usize = 128;

/// Politique minimale : 12 à 128 caractères, au moins une lettre et un chiffre.
pub fn validate_policy(password: &str) -> Result<(), AppError> {
    let len = password.chars().count();
    if len < 12 || len > MAX_PASSWORD_LEN {
        return Err(AppError::validation("password", "Le mot de passe doit contenir entre 12 et 128 caractères."));
    }
    if !password.chars().any(char::is_alphabetic) || !password.chars().any(|c| c.is_ascii_digit()) {
        return Err(AppError::validation("password", "Le mot de passe doit contenir au moins une lettre et un chiffre."));
    }
    Ok(())
}

/// Argon2id (paramètres par défaut de la crate : m=19 Mio, t=2, p=1).
pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(e.to_string()))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    match PasswordHash::new(hash) {
        Ok(parsed) => Argon2::default().verify_password(password.as_bytes(), &parsed).is_ok(),
        Err(_) => false,
    }
}

/// Le calcul est coûteux : hors du thread async.
pub async fn verify_password_async(password: String, hash: String) -> bool {
    tokio::task::spawn_blocking(move || verify_password(&password, &hash)).await.unwrap_or(false)
}

/// Pour un e-mail inconnu, on dépense le même temps CPU afin de ne pas révéler l'existence du compte.
pub async fn verify_dummy_async(password: String) {
    static DUMMY: OnceLock<String> = OnceLock::new();
    let hash = DUMMY.get_or_init(|| hash_password("ecm-timing-equalizer-0").unwrap_or_default()).clone();
    let _ = verify_password_async(password, hash).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_then_verify() {
        let h = hash_password("correct horse 42").unwrap();
        assert!(h.starts_with("$argon2id$"));
        assert!(verify_password("correct horse 42", &h));
        assert!(!verify_password("wrong password 42", &h));
        assert!(!verify_password("x", "not-a-hash"));
    }

    #[test]
    fn policy() {
        assert!(validate_policy("short1").is_err());
        assert!(validate_policy("onlylettersonlyletters").is_err());
        assert!(validate_policy("123456789012345").is_err());
        assert!(validate_policy("bonMotDePasse2026").is_ok());
    }
}
