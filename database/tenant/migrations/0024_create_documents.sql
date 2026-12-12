-- Documents générés (PDF) : le fichier vit dans le stockage objet, seule sa référence est ici.
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('receipt','report_card')),
  payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT,
  enrollment_id UUID REFERENCES enrollments(id) ON DELETE RESTRICT,
  term_id UUID REFERENCES terms(id) ON DELETE RESTRICT,
  filename TEXT NOT NULL,
  storage_key TEXT,
  content_type TEXT NOT NULL DEFAULT 'application/pdf',
  size_bytes BIGINT,
  sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  run_after TIMESTAMPTZ NOT NULL DEFAULT now(),
  requested_by UUID REFERENCES users(id) ON DELETE SET NULL,
  generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((kind = 'receipt' AND payment_id IS NOT NULL AND enrollment_id IS NULL AND term_id IS NULL)
      OR (kind = 'report_card' AND payment_id IS NULL AND enrollment_id IS NOT NULL AND term_id IS NOT NULL))
);
CREATE UNIQUE INDEX documents_one_receipt ON documents (payment_id) WHERE kind = 'receipt';
CREATE UNIQUE INDEX documents_one_report_card ON documents (enrollment_id, term_id) WHERE kind = 'report_card';
CREATE INDEX documents_claim_idx ON documents (status, run_after);
