CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT NOT NULL UNIQUE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash','bank_transfer','mobile_money','cheque')),
  reference TEXT,
  paid_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'validated' CHECK (status IN ('validated','cancelled')),
  cancel_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  cancelled_by UUID REFERENCES users(id) ON DELETE SET NULL,
  -- Rejeu sûr d'une même requête (double-clic, nouvelle tentative réseau).
  client_request_id UUID UNIQUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX payments_invoice_idx ON payments (invoice_id);

-- Un paiement n'est jamais supprimé ni modifié dans son montant : on l'annule (trace conservée).
CREATE FUNCTION forbid_payment_tampering() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un paiement ne peut pas être supprimé : annulez-le.';
  END IF;
  IF NEW.amount <> OLD.amount OR NEW.invoice_id <> OLD.invoice_id OR NEW.receipt_number <> OLD.receipt_number THEN
    RAISE EXCEPTION 'Le montant, la facture et le numéro de reçu d''un paiement sont immuables.';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Un paiement annulé ne peut pas être réactivé.';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER payments_guard BEFORE UPDATE OR DELETE ON payments FOR EACH ROW EXECUTE FUNCTION forbid_payment_tampering();
