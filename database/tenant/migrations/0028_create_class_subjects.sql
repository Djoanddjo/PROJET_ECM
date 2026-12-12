-- Une matière enseignée dans une classe, avec son enseignant (affectable plus tard).
CREATE TABLE class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  teacher_id UUID REFERENCES teachers(id) ON DELETE SET NULL,
  weekly_hours INTEGER NOT NULL CHECK (weekly_hours BETWEEN 1 AND 40),
  UNIQUE (class_id, subject_id)
);
CREATE INDEX class_subjects_teacher_idx ON class_subjects (teacher_id);
