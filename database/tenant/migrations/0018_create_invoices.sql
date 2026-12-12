-- Numérotation continue par type et par année (écrite dans la même transaction que le document : pas de trou).
CREATE TABLE document_sequences (
  kind TEXT NOT NULL,
  year INTEGER NOT NULL,
  last_value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, year)
);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','cancelled')),
  total NUMERIC(14,2) NOT NULL CHECK (total > 0),
  issued_on DATE NOT NULL,
  due_on DATE NOT NULL,
  cancel_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (due_on >= issued_on)
);
-- Une seule facture émise par inscription.
CREATE UNIQUE INDEX invoices_one_issued_per_enrollment ON invoices (enrollment_id) WHERE status = 'issued';
CREATE INDEX invoices_student_idx ON invoices (student_id);

CREATE TABLE invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  fee_structure_id UUID REFERENCES fee_structures(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0)
);
CREATE INDEX invoice_lines_invoice_idx ON invoice_lines (invoice_id);

-- Garde-fous en base : une facture n'est jamais supprimée et son montant ne change pas (on l'annule).
CREATE FUNCTION forbid_invoice_tampering() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une facture ne peut pas être supprimée : annulez-la.';
  END IF;
  IF NEW.total <> OLD.total OR NEW.number <> OLD.number OR NEW.enrollment_id <> OLD.enrollment_id THEN
    RAISE EXCEPTION 'Le montant, le numéro et l''inscription d''une facture sont immuables.';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER invoices_guard BEFORE UPDATE OR DELETE ON invoices FOR EACH ROW EXECUTE FUNCTION forbid_invoice_tampering();
