INSERT INTO platform_roles (code, name) VALUES ('super_admin','Super administrateur SaaS') ON CONFLICT DO NOTHING;
INSERT INTO platform_permissions (code, description) VALUES
 ('platform.tenant.read','Consulter les établissements'),
 ('platform.tenant.create','Créer un établissement'),
 ('platform.tenant.manage','Suspendre, réactiver, relancer un provisionnement'),
 ('platform.backup.read','Consulter le catalogue des sauvegardes')
ON CONFLICT DO NOTHING;
INSERT INTO platform_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM platform_roles r CROSS JOIN platform_permissions p WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;
INSERT INTO subscription_plans (code, name, price_monthly, max_students, max_campuses) VALUES
 ('starter','Starter',25000,300,1),
 ('standard','Standard',60000,1500,3),
 ('premium','Premium',150000,NULL,NULL)
ON CONFLICT DO NOTHING;
