-- Une ligne n'existe que si une note ou une absence est saisie. Absent ⇒ pas de note, exclu des moyennes.
CREATE TABLE grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  score NUMERIC(5,2) CHECK (score >= 0),
  absent BOOLEAN NOT NULL DEFAULT FALSE,
  comment TEXT,
  entered_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, enrollment_id),
  CHECK (absent OR score IS NOT NULL),
  CHECK (NOT (absent AND score IS NOT NULL))
);
