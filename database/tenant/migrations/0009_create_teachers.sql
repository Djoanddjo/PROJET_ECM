CREATE TABLE teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,  -- compte de connexion optionnel (portail enseignant)
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX teachers_email_uq ON teachers (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX teachers_name_idx ON teachers (lower(last_name), lower(first_name));
CREATE UNIQUE INDEX teachers_user_uq ON teachers (user_id) WHERE user_id IS NOT NULL;
