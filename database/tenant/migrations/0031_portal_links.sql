-- Portail : un compte « élève » peut être lié à sa fiche ; un compte « parent » à sa fiche de responsable (déjà prévue : guardians.user_id).
ALTER TABLE students ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX students_user_uq ON students (user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX guardians_user_uq ON guardians (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX student_guardians_guardian_idx ON student_guardians (guardian_id);
