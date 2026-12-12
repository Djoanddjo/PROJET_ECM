CREATE TABLE assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_subject_id UUID NOT NULL REFERENCES class_subjects(id) ON DELETE RESTRICT,
  term_id UUID NOT NULL REFERENCES terms(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('quiz','homework','test','exam')),
  max_score NUMERIC(5,2) NOT NULL CHECK (max_score > 0 AND max_score <= 100),
  weight NUMERIC(4,2) NOT NULL DEFAULT 1 CHECK (weight > 0 AND weight <= 10),
  held_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX assessments_cs_idx ON assessments (class_subject_id, term_id);
