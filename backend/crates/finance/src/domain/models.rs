use chrono::NaiveDate;
use ecm_core::{error::AppError, validation::Check};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub fn valid_money(d: Decimal) -> bool {
    d > Decimal::ZERO && d.scale() <= 2 && d < Decimal::from(1_000_000_000)
}

// ---------- Frais ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FeeStructure {
    pub id: Uuid,
    pub academic_year_id: Uuid,
    pub name: String,
    pub level: Option<String>,
    pub amount: Decimal,
    pub is_active: bool,
}

#[derive(Debug, Deserialize)]
pub struct NewFeeStructure {
    pub academic_year_id: Uuid,
    pub name: String,
    pub level: Option<String>,
    pub amount: Decimal,
}

impl NewFeeStructure {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let name = c.text("name", &self.name, 1, 100);
        let level = self.level.as_deref().map(|l| c.text("level", l, 0, 50)).filter(|l| !l.is_empty());
        if !valid_money(self.amount) {
            c.fail("amount", "Montant > 0, 2 décimales maximum.");
        }
        c.done()?;
        Ok(Self { name, level, ..self })
    }
}

// ---------- Factures ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Invoice {
    pub id: Uuid,
    pub number: String,
    pub enrollment_id: Uuid,
    pub student_id: Uuid,
    pub student_number: String,
    pub student_name: String,
    pub academic_year_id: Uuid,
    pub status: String,
    pub total: Decimal,
    pub issued_on: NaiveDate,
    pub due_on: NaiveDate,
    pub paid: Decimal,
    pub balance: Decimal,
    /// unpaid | partial | paid | cancelled (calculé en SQL à partir des paiements validés)
    pub payment_status: String,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct InvoiceLine {
    pub id: Uuid,
    pub description: String,
    pub amount: Decimal,
}

#[derive(Debug, Serialize)]
pub struct InvoiceDetail {
    pub invoice: Invoice,
    pub lines: Vec<InvoiceLine>,
    pub payments: Vec<Payment>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateInvoice {
    pub enrollment_id: Uuid,
    pub due_on: NaiveDate,
    /// Par défaut : tous les frais actifs applicables (année + niveau de la classe).
    pub fee_structure_ids: Option<Vec<Uuid>>,
}

#[derive(Debug, Default, Deserialize)]
pub struct InvoiceFilter {
    pub student_id: Option<Uuid>,
    pub payment_status: Option<String>,
    pub q: Option<String>,
    #[serde(default)]
    pub overdue: bool,
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct CancelRequest {
    pub reason: String,
}

impl CancelRequest {
    pub fn validate(self) -> Result<String, AppError> {
        let mut c = Check::default();
        let reason = c.text("reason", &self.reason, 3, 300);
        c.done()?;
        Ok(reason)
    }
}

// ---------- Paiements ----------
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    Cash,
    BankTransfer,
    MobileMoney,
    Cheque,
}

impl PaymentMethod {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cash => "cash",
            Self::BankTransfer => "bank_transfer",
            Self::MobileMoney => "mobile_money",
            Self::Cheque => "cheque",
        }
    }
}

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Payment {
    pub id: Uuid,
    pub receipt_number: String,
    pub invoice_id: Uuid,
    pub amount: Decimal,
    pub method: String,
    pub reference: Option<String>,
    pub paid_on: NaiveDate,
    pub status: String,
    pub cancel_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct NewPayment {
    pub invoice_id: Uuid,
    pub amount: Decimal,
    pub method: PaymentMethod,
    pub reference: Option<String>,
    pub paid_on: Option<NaiveDate>,
    /// Identifiant généré par le client : un rejeu renvoie le même paiement au lieu d'en créer un second.
    pub client_request_id: Option<Uuid>,
}

impl NewPayment {
    /// Renvoie la date de paiement effective (aujourd'hui par défaut, jamais dans le futur).
    pub fn validate(&mut self, today: NaiveDate) -> Result<NaiveDate, AppError> {
        let mut c = Check::default();
        if !valid_money(self.amount) {
            c.fail("amount", "Montant > 0, 2 décimales maximum.");
        }
        let paid_on = self.paid_on.unwrap_or(today);
        if paid_on > today {
            c.fail("paid_on", "La date de paiement ne peut pas être future.");
        }
        self.reference = self.reference.as_deref().map(|r| c.text("reference", r, 0, 100)).filter(|r| !r.is_empty());
        c.done()?;
        Ok(paid_on)
    }
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Receipt {
    pub receipt_number: String,
    pub payment_id: Uuid,
    pub amount: Decimal,
    pub method: String,
    pub reference: Option<String>,
    pub paid_on: NaiveDate,
    pub status: String,
    pub invoice_number: String,
    pub invoice_total: Decimal,
    pub student_number: String,
    pub student_name: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Decimal {
        s.parse().unwrap()
    }

    #[test]
    fn money_validation() {
        assert!(valid_money(d("0.01")) && valid_money(d("150000")) && valid_money(d("999999999.99")));
        assert!(!valid_money(d("0")) && !valid_money(d("-5")) && !valid_money(d("10.001")) && !valid_money(d("1000000000")));
    }

    #[test]
    fn payment_date_cannot_be_future_and_defaults_to_today() {
        let today = NaiveDate::from_ymd_opt(2026, 10, 1).unwrap();
        let mk = |paid_on| NewPayment { invoice_id: Uuid::nil(), amount: d("100"), method: PaymentMethod::Cash, reference: Some("  ".into()), paid_on, client_request_id: None };
        let mut ok = mk(None);
        assert_eq!(ok.validate(today).unwrap(), today);
        assert!(ok.reference.is_none());
        assert!(mk(Some(today.succ_opt().unwrap())).validate(today).is_err());
        let mut bad = mk(None);
        bad.amount = d("0");
        assert!(bad.validate(today).is_err());
    }
}
