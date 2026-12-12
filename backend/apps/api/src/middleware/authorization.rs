//! Les permissions sont vérifiées côté serveur, dans chaque handler :
//!
//! ```ignore
//! async fn list_invoices(Authenticated(user): Authenticated, ...) -> Result<_, ApiError> {
//!     user.require("finance.invoice.read")?;
//!     ...
//! }
//! ```
//! `AuthUser::require` renvoie `AppError::Forbidden` (HTTP 403). Voir `ecm_auth::permissions`.
