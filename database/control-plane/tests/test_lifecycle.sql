-- Tests de comportement Control Plane (exécuter sur une base vierge migrée+seedée). Échoue (ON_ERROR_STOP) si une attente n'est pas satisfaite.
SET search_path = cp, public;
CREATE TEMP TABLE r(name text, ok boolean);
CREATE FUNCTION pg_temp.expect_err(sql text, name text) RETURNS void AS $$
BEGIN
  BEGIN EXECUTE sql; INSERT INTO r VALUES (name,false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO r VALUES (name,true); END;
END $$ LANGUAGE plpgsql;
SELECT init_deployment('secondaire');
DO $$
DECLARE e uuid; b uuid; b2 uuid; db_e uuid; db_b uuid; j uuid; run uuid; n int;
BEGIN
  INSERT INTO establishments (legal_name,display_name,slug) VALUES ('Collège X SARL','Collège X','college-x') RETURNING id INTO e;
  INSERT INTO subscriptions (establishment_id,plan_id,period_start) SELECT e,id,current_date FROM subscription_plans WHERE code='STARTER';
  INSERT INTO buildings (establishment_id,code,name) VALUES (e,'A1','Site A1') RETURNING id INTO b;
  BEGIN INSERT INTO buildings (establishment_id,code,name) VALUES (e,'A2','Site A2'); INSERT INTO r VALUES ('quota bâtiments',false);
  EXCEPTION WHEN OTHERS THEN INSERT INTO r VALUES ('quota bâtiments',true); END;
  INSERT INTO database_registry (owner_type,owner_id,host_ref,db_name_ref,secret_ref) VALUES ('establishment',e,'pg-cluster-1','est_secondaire_college_x','vault://educloud/est/college-x') RETURNING id INTO db_e;
  INSERT INTO database_registry (owner_type,owner_id,host_ref,db_name_ref,secret_ref) VALUES ('building',b,'pg-cluster-1','bld_secondaire_college_x_a1','vault://educloud/bld/a1') RETURNING id INTO db_b;
  UPDATE establishments SET database_ref=db_e WHERE id=e; UPDATE buildings SET database_ref=db_b WHERE id=b;
  PERFORM pg_temp.expect_err($q$INSERT INTO database_registry (owner_type,owner_id,host_ref,db_name_ref,secret_ref) VALUES ('platform',NULL,'h','cp_secondaire','postgres://u:p@h/db')$q$,'secret en clair refusé');
  PERFORM pg_temp.expect_err(format('INSERT INTO database_registry (owner_type,owner_id,host_ref,db_name_ref,secret_ref) VALUES (''building'',%L,''h'',''bld_secondaire_autre'',''vault://x/y'')', b),'une seule base vivante par bâtiment');
  PERFORM pg_temp.expect_err(format('UPDATE establishments SET status=''ACTIVE'' WHERE id=%L', e),'PENDING->ACTIVE interdit');
  UPDATE establishments SET status='PROVISIONING' WHERE id=e;
  PERFORM pg_temp.expect_err(format('UPDATE establishments SET status=''ACTIVE'' WHERE id=%L', e),'activation sans base ACTIVE refusée');
  UPDATE database_registry SET status='PROVISIONING' WHERE id=db_e; UPDATE database_registry SET schema_version='est-001' WHERE id=db_e; UPDATE database_registry SET status='ACTIVE' WHERE id=db_e;
  UPDATE establishments SET status='ACTIVE' WHERE id=e;
  PERFORM pg_temp.expect_err(format('UPDATE establishments SET status=''SUSPENDED'' WHERE id=%L', e),'suspension sans justification refusée');
  PERFORM set_config('educloud.reason','Impayé abonnement',true);
  UPDATE establishments SET status='SUSPENDED' WHERE id=e;
  SELECT count(*) INTO n FROM lifecycle_events WHERE entity_id=e; INSERT INTO r VALUES ('journal des transitions (3)', n=3);
  PERFORM pg_temp.expect_err(format('DELETE FROM establishments WHERE id=%L', e),'DELETE physique interdit');
  PERFORM pg_temp.expect_err(format('UPDATE buildings SET establishment_id=gen_random_uuid() WHERE id=%L', b),'bâtiment non déplaçable');
  -- isolation par catégorie
  PERFORM pg_temp.expect_err($q$INSERT INTO establishments (legal_name,display_name,slug,category) VALUES ('Autre','Autre','autre','primaire')$q$,'catégorie étrangère refusée (établissement)');
  PERFORM pg_temp.expect_err(format('INSERT INTO database_registry (owner_type,owner_id,host_ref,db_name_ref,secret_ref) VALUES (''establishment'',%L,''h'',''est_primaire_x'',''vault://x/y'')', e),'base d''une autre catégorie refusée');
  PERFORM pg_temp.expect_err($q$SELECT init_deployment('primaire')$q$,'catégorie du Control Plane définitive');
  INSERT INTO r VALUES ('catégorie héritée du déploiement', (SELECT category FROM establishments WHERE id=e)='secondaire' AND (SELECT category FROM buildings WHERE id=b)='secondaire');
  -- provisionnement idempotent
  j := start_provisioning_job('CREATE_BUILDING','building',b,'k1'); INSERT INTO r VALUES ('job idempotent', j = start_provisioning_job('CREATE_BUILDING','building',b,'k1'));
  UPDATE provisioning_job_steps SET status='SUCCEEDED' WHERE job_id=j AND step_no<=3;
  INSERT INTO r VALUES ('reprise à l''étape 4', next_provisioning_step(j)=4);
  -- migrations
  INSERT INTO migration_catalog VALUES ('building-template','bld-099','Test destructif','x',true);
  PERFORM pg_temp.expect_err($q$INSERT INTO migration_runs (chain,target_version,is_destructive,status) VALUES ('building-template','bld-099',true,'RUNNING')$q$,'destructif sans sauvegarde refusé');
  INSERT INTO migration_runs (chain,target_version,max_parallel,status) VALUES ('building-template','bld-001',1,'RUNNING') RETURNING id INTO run;
  INSERT INTO migration_run_items (run_id,registry_id) VALUES (run,db_b);
  SELECT count(*) INTO n FROM claim_migration_items(run); INSERT INTO r VALUES ('claim respecte le quota', n=1);
  SELECT count(*) INTO n FROM claim_migration_items(run); INSERT INTO r VALUES ('claim vide quand quota plein', n=0);
  PERFORM pg_temp.expect_err($q$INSERT INTO database_migrations (registry_id,chain,version,status) SELECT id,'establishment','est-001','APPLIED' FROM database_registry WHERE owner_type='building' LIMIT 1$q$,'chaîne incompatible refusée');
END $$;
SELECT CASE WHEN ok THEN 'OK   ' ELSE 'ÉCHEC' END AS res, name FROM r;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_temp.r WHERE NOT ok) THEN RAISE EXCEPTION 'tests en échec'; END IF; END $$;
