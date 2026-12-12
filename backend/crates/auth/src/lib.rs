//! Authentification (Argon2id, sessions opaques) et autorisation RBAC.
pub mod admin;
pub mod password;
pub mod permissions;
pub mod service;
pub mod token;

pub use permissions::AuthUser;
