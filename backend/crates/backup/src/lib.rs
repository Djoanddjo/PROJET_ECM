//! Sauvegardes : pg_dump → chiffrement AES-256-GCM en flux (aucun clair sur disque) → stockage distinct de la production,
//! catalogue, rétention, restauration de test planifiée. Voir docs/deployment/backup-restore.md.
pub mod crypto;
pub mod pg;
pub mod retention;
pub mod service;
