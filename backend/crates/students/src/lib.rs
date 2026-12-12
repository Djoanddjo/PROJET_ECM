//! Module élèves : domain → application → infrastructure.
//! La couche presentation (handlers HTTP) vit dans `apps/api/src/routes/v1/students.rs`,
//! car elle dépend de l'extracteur d'authentification et du contexte tenant de l'API.
pub mod application;
pub mod domain;
pub mod infrastructure;
