-- Jamais de mot de passe ici : secret_ref pointe vers le coffre de secrets.
CREATE TABLE tenant_databases (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  db_name TEXT NOT NULL UNIQUE,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 5432,
  secret_ref TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
