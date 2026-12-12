-- Développement uniquement : établissement « demo » pointant sur la base créée par scripts/setup/dev-init.sh.
INSERT INTO tenants (slug, name, status) VALUES ('demo','École de démonstration','active') ON CONFLICT DO NOTHING;
INSERT INTO tenant_databases (tenant_id, db_name, host, port, secret_ref)
SELECT id, 'ecm_tenant_demo', 'localhost', 5432, 'env:TENANT_DEMO_DATABASE_URL' FROM tenants WHERE slug='demo'
ON CONFLICT DO NOTHING;
