-- Seeds Control Plane : rôles de périmètre, plans d'abonnement, catalogue des migrations des 3 chaînes
SET search_path = cp, public;
INSERT INTO platform_roles (code, name, scope) VALUES
 ('SUPER_ADMIN','Super Administrateur SaaS','PLATFORM'),
 ('ESTABLISHMENT_ADMIN','Administrateur d''établissement','ESTABLISHMENT'),
 ('BUILDING_ADMIN','Administrateur de bâtiment','BUILDING')
ON CONFLICT DO NOTHING;
INSERT INTO subscription_plans (code,name,max_buildings,storage_quota_mb,max_pool_size,price_monthly) VALUES
 ('STARTER','Starter',1,5120,5,50000),
 ('STANDARD','Standard',5,51200,10,200000),
 ('NETWORK','Réseau',50,512000,20,900000)
ON CONFLICT DO NOTHING;
INSERT INTO migration_catalog (chain, version, description, is_destructive) VALUES
 ('control-plane','cp-001','Registre SaaS',false),
 ('control-plane','cp-002','Cycle de vie, provisionnement, migrations',false),
 ('control-plane','cp-003','Isolation par catégorie',false),
 ('establishment','est-001','Base établissement',false),
 ('establishment','est-002','Catégorie et règles de placement des données (§4.2/§4.3)',false),
 ('building-template','bld-001','Base bâtiment (template)',false),
 ('building-template','bld-002','Catégorie du bâtiment',false)
ON CONFLICT DO NOTHING;
