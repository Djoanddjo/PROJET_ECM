use ecm_core::error::AppError;
use rust_decimal::Decimal;

/// Règle d'encaissement (pure) ; la transaction qui l'appelle verrouille la facture.
pub fn check_payment(invoice_status: &str, total: Decimal, already_paid: Decimal, amount: Decimal) -> Result<(), AppError> {
    if invoice_status != "issued" {
        return Err(AppError::Conflict("Cette facture est annulée : aucun paiement possible.".into()));
    }
    let balance = total - already_paid;
    if balance <= Decimal::ZERO {
        return Err(AppError::Conflict("Cette facture est déjà entièrement réglée.".into()));
    }
    if amount > balance {
        return Err(AppError::Conflict(format!("Le montant dépasse le solde restant ({balance}).")));
    }
    Ok(())
}

/// Une facture ne s'annule que si aucun paiement validé ne subsiste.
pub fn check_invoice_cancellable(invoice_status: &str, validated_paid: Decimal) -> Result<(), AppError> {
    if invoice_status != "issued" {
        return Err(AppError::Conflict("Cette facture est déjà annulée.".into()));
    }
    if validated_paid > Decimal::ZERO {
        return Err(AppError::Conflict("Des paiements validés existent : annulez-les d'abord.".into()));
    }
    Ok(())
}

pub fn format_number(prefix: &str, year: i32, n: i32) -> String {
    format!("{prefix}-{year}-{n:05}")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Decimal {
        s.parse().unwrap()
    }

    #[test]
    fn payment_rules() {
        assert!(check_payment("issued", d("175000"), d("100000"), d("75000")).is_ok());
        assert!(check_payment("issued", d("175000"), d("100000"), d("75000.01")).is_err());
        assert!(check_payment("issued", d("175000"), d("175000"), d("1")).is_err());
        assert!(check_payment("cancelled", d("175000"), d("0"), d("1")).is_err());
    }

    #[test]
    fn cancellation_and_numbers() {
        assert!(check_invoice_cancellable("issued", d("0")).is_ok());
        assert!(check_invoice_cancellable("issued", d("0.01")).is_err());
        assert!(check_invoice_cancellable("cancelled", d("0")).is_err());
        assert_eq!(format_number("INV", 2026, 7), "INV-2026-00007");
    }
}
