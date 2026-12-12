//! Documents PDF (reçus, bulletins) : demande synchrone → file `documents` → génération par le worker → stockage objet.
pub mod models;
pub mod pdf;
pub mod render;
pub mod service;
pub mod worker;
