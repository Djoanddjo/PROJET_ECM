use chrono::NaiveDate;
use ecm_core::{error::AppError, response::PageMeta};
use uuid::Uuid;

use crate::domain::{models::*, repository::FinanceRepository};

pub struct FinanceUseCases<'a> {
    repo: &'a dyn FinanceRepository,
}

const STATUSES: [&str; 4] = ["unpaid", "partial", "paid", "cancelled"];

impl<'a> FinanceUseCases<'a> {
    pub fn new(repo: &'a dyn FinanceRepository) -> Self {
        Self { repo }
    }

    pub async fn list_fees(&self, year: Option<Uuid>) -> Result<Vec<FeeStructure>, AppError> {
        self.repo.list_fees(year).await
    }
    pub async fn create_fee(&self, f: NewFeeStructure) -> Result<FeeStructure, AppError> {
        self.repo.create_fee(&f.validate()?).await
    }

    pub async fn generate_invoice(&self, g: GenerateInvoice, today: NaiveDate, by: Uuid) -> Result<InvoiceDetail, AppError> {
        if g.due_on < today {
            return Err(AppError::validation("due_on", "L'échéance ne peut pas être passée."));
        }
        if g.fee_structure_ids.as_ref().is_some_and(|v| v.is_empty()) {
            return Err(AppError::validation("fee_structure_ids", "Liste vide : omettez le champ pour appliquer tous les frais."));
        }
        self.repo.generate_invoice(&g, today, by).await
    }

    pub async fn list_invoices(&self, f: InvoiceFilter, today: NaiveDate) -> Result<(Vec<Invoice>, PageMeta), AppError> {
        if f.payment_status.as_deref().is_some_and(|s| !STATUSES.contains(&s)) {
            return Err(AppError::validation("payment_status", "Valeurs : unpaid, partial, paid, cancelled."));
        }
        let page = f.page.unwrap_or(1).max(1);
        let per_page = f.per_page.unwrap_or(20).clamp(1, 100);
        let (items, total) = self.repo.list_invoices(&f, page, per_page, today).await?;
        Ok((items, PageMeta::new(page, per_page, total)))
    }

    pub async fn get_invoice(&self, id: Uuid) -> Result<InvoiceDetail, AppError> {
        self.repo.get_invoice(id).await?.ok_or_else(|| AppError::NotFound("facture".into()))
    }

    pub async fn cancel_invoice(&self, id: Uuid, req: CancelRequest) -> Result<InvoiceDetail, AppError> {
        self.repo.cancel_invoice(id, &req.validate()?).await
    }

    pub async fn register_payment(&self, mut p: NewPayment, today: NaiveDate, by: Uuid) -> Result<(Payment, bool), AppError> {
        let paid_on = p.validate(today)?;
        self.repo.register_payment(&p, paid_on, by).await
    }

    pub async fn cancel_payment(&self, id: Uuid, req: CancelRequest, by: Uuid) -> Result<Payment, AppError> {
        self.repo.cancel_payment(id, &req.validate()?, by).await
    }

    pub async fn receipt(&self, payment_id: Uuid) -> Result<Receipt, AppError> {
        self.repo.receipt(payment_id).await?.ok_or_else(|| AppError::NotFound("paiement".into()))
    }
}
