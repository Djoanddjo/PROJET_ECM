//! Socle académique : années scolaires, campus, classes, matières, inscriptions.
//! Choix pragmatique : les modèles de lecture (référentiels) servent aussi de réponses JSON.
//! La couche presentation vit dans `apps/api/src/routes/v1/academic.rs`.
pub mod application;
pub mod domain;
pub mod infrastructure;
