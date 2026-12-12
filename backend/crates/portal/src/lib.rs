//! Responsables légaux et portail parent/élève.
//!
//! Règle d'or : **tout accès du portail passe par `access::ensure_child`**, qui n'autorise que les élèves liés au compte
//! connecté (comme responsable, ou comme l'élève lui-même). Un élève non lié répond « introuvable », jamais « interdit ».
pub mod access;
pub mod grades;
pub mod guardians;
