CREATE TABLE platform_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID,
  tenant_id UUID,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','failure')),
  metadata JSONB NOT NULL DEFAULT '{}',
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX platform_audit_tenant_idx ON platform_audit_logs (tenant_id, created_at DESC);
