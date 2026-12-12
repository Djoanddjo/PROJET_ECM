CREATE TABLE enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
  academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT, -- dénormalisé pour l'unicité
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','withdrawn','transferred')),
  enrolled_on DATE NOT NULL,
  ended_on DATE,
  CHECK (ended_on IS NULL OR ended_on >= enrolled_on)
);
-- Un élève n'a qu'une inscription active par année scolaire.
CREATE UNIQUE INDEX enrollments_one_active ON enrollments (student_id, academic_year_id) WHERE status = 'active';
CREATE INDEX enrollments_class_idx ON enrollments (class_id) WHERE status = 'active';
