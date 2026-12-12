use async_trait::async_trait;
use chrono::NaiveDate;
use ecm_core::error::AppError;
use uuid::Uuid;

use super::models::*;

#[async_trait]
pub trait FinanceRepository: Send + Sync {
    async fn list_fees(&self, year: Option<Uuid>) -> Result<Vec<FeeStructure>, AppError>;
    async fn create_fee(&self, f: &NewFeeStructure) -> Result<FeeStructure, AppError>;

    /// Transaction : verrouille l'inscription, applique les frais, numérote, insère facture + lignes.
    async fn generate_invoice(&self, g: &GenerateInvoice, issued_on: NaiveDate, by: Uuid) -> Result<InvoiceDetail, AppError>;
    async fn list_invoices(&self, f: &InvoiceFilter, page: u32, per_page: u32, today: NaiveDate) -> Result<(Vec<Invoice>, u64), AppError>;
    async fn get_invoice(&self, id: Uuid) -> Result<Option<InvoiceDetail>, AppError>;
    async fn cancel_invoice(&self, id: Uuid, reason: &str) -> Result<InvoiceDetail, AppError>;

    /// Transaction : verrouille la facture, refuse tout dépassement du solde, numérote le reçu.
    /// Renvoie `(paiement, créé)` ; `créé = false` si `client_request_id` a déjà été traité.
    async fn register_payment(&self, p: &NewPayment, paid_on: NaiveDate, by: Uuid) -> Result<(Payment, bool), AppError>;
    async fn cancel_payment(&self, id: Uuid, reason: &str, by: Uuid) -> Result<Payment, AppError>;
    async fn receipt(&self, payment_id: Uuid) -> Result<Option<Receipt>, AppError>;
}
