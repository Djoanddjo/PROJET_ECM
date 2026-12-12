//! Finances scolaires : frais, factures, paiements, reçus.
//! Montants : `Decimal` côté Rust, `NUMERIC(14,2)` côté SQL, chaînes en JSON — jamais de flottant.
//! La couche presentation vit dans `apps/api/src/routes/v1/finance.rs`.
pub mod application;
pub mod domain;
pub mod infrastructure;
