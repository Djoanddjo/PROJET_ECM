-- Catalogue des sauvegardes (les fichiers chiffrés vivent dans un stockage distinct de la production).
CREATE TABLE backups (
  id UUID PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('control','tenant')),
  tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
  storage_key TEXT,
  size_bytes BIGINT,
  sha256 TEXT,
  key_id INTEGER,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','pruned')),
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  verify_status TEXT CHECK (verify_status IN ('ok','failed')),
  verify_error TEXT,
  CHECK ((scope = 'control') = (tenant_id IS NULL))
);
CREATE INDEX backups_scope_idx ON backups (scope, tenant_id, started_at DESC);
