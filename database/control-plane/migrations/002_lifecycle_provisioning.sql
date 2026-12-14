-- =====================================================================
-- EduCloud CM — Control Plane — migration 002
-- Document directeur v3.0, section 12 « Provisionnement, migrations et cycle de vie »
--   12.1 création d'un établissement (6 étapes)   12.2 création d'un bâtiment (8 étapes)
--   12.3 trois chaînes de migrations indépendantes, suivi par base, déploiement progressif
--   12.4 états PENDING … FAILED : workflow explicite et journalisé
-- =====================================================================
BEGIN;
SET search_path = cp, public;

-- ---------------------------------------------------------------------
-- 12.4 Cycle de vie : transitions autorisées (workflow explicite) + journal
-- ---------------------------------------------------------------------
CREATE TABLE lifecycle_transitions (
    entity_type text NOT NULL CHECK (entity_type IN ('establishment','building','database')),
    from_state  text NOT NULL,
    to_state    text NOT NULL,
    needs_reason boolean NOT NULL DEFAULT false,   -- justification obligatoire (suspension, restauration, archivage…)
    PRIMARY KEY (entity_type, from_state, to_state)
);

-- Le même graphe s'applique aux trois types d'entités
INSERT INTO lifecycle_transitions (entity_type, from_state, to_state, needs_reason)
SELECT t.e, x.f, x.t, x.r
FROM (VALUES ('establishment'),('building'),('database')) AS t(e)
CROSS JOIN (VALUES
    ('PENDING',      'PROVISIONING', false),
    ('PENDING',      'ARCHIVED',     true ),   -- annulation avant provisionnement
    ('PROVISIONING', 'ACTIVE',       false),
    ('PROVISIONING', 'FAILED',       false),
    ('ACTIVE',       'DEGRADED',     false),
    ('ACTIVE',       'SUSPENDED',    true ),
    ('ACTIVE',       'MIGRATING',    false),
    ('ACTIVE',       'RESTORING',    true ),
    ('ACTIVE',       'ARCHIVED',     true ),
    ('DEGRADED',     'ACTIVE',       false),
    ('DEGRADED',     'SUSPENDED',    true ),
    ('DEGRADED',     'RESTORING',    true ),
    ('SUSPENDED',    'ACTIVE',       true ),
    ('SUSPENDED',    'RESTORING',    true ),
    ('SUSPENDED',    'ARCHIVED',     true ),
    ('MIGRATING',    'ACTIVE',       false),
    ('MIGRATING',    'FAILED',       false),
    ('MIGRATING',    'RESTORING',    true ),   -- rollback par restauration
    ('RESTORING',    'ACTIVE',       false),
    ('RESTORING',    'FAILED',       false),
    ('FAILED',       'PROVISIONING', false),   -- reprise idempotente
    ('FAILED',       'RESTORING',    true ),
    ('FAILED',       'ARCHIVED',     true )
) AS x(f, t, r);

CREATE TABLE lifecycle_events (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at    timestamptz NOT NULL DEFAULT now(),
    entity_type    text NOT NULL,
    entity_id      uuid NOT NULL,
    from_state     text NOT NULL,
    to_state       text NOT NULL,
    reason         text,
    actor_label    text,
    correlation_id uuid
);
CREATE INDEX ix_lifecycle_entity ON lifecycle_events (entity_type, entity_id, occurred_at);
CREATE TRIGGER trg_lifecycle_immutable BEFORE UPDATE OR DELETE ON lifecycle_events
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Contexte de la transition fourni par l'application : SELECT set_config('educloud.reason', '...', true)
CREATE OR REPLACE FUNCTION enforce_lifecycle() RETURNS trigger AS $$
DECLARE
    etype   text := CASE TG_TABLE_NAME WHEN 'establishments' THEN 'establishment'
                                       WHEN 'buildings'      THEN 'building'
                                       ELSE 'database' END;
    need    boolean;
    reason  text := nullif(current_setting('educloud.reason', true), '');
    corr    uuid;
    parent_status text;
    reg_status    text;
    reg_version   text;
BEGIN
    IF NEW.status = OLD.status THEN RETURN NEW; END IF;

    SELECT needs_reason INTO need FROM lifecycle_transitions
     WHERE entity_type = etype AND from_state = OLD.status AND to_state = NEW.status;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transition interdite % : % -> %', etype, OLD.status, NEW.status
            USING ERRCODE = 'check_violation';
    END IF;
    IF need AND reason IS NULL THEN
        RAISE EXCEPTION 'Justification obligatoire pour % : % -> % (educloud.reason)', etype, OLD.status, NEW.status
            USING ERRCODE = 'check_violation';
    END IF;

    -- Activation : la base associée doit exister, être ACTIVE et versionnée ; le parent doit être ACTIVE
    IF NEW.status = 'ACTIVE' AND etype IN ('establishment','building') THEN
        IF NEW.database_ref IS NULL THEN
            RAISE EXCEPTION 'Activation refusée : aucune base enregistrée pour % %', etype, NEW.id;
        END IF;
        SELECT status, schema_version INTO reg_status, reg_version FROM database_registry WHERE id = NEW.database_ref;
        IF reg_status IS DISTINCT FROM 'ACTIVE' OR reg_version IS NULL THEN
            RAISE EXCEPTION 'Activation refusée : la base % n''est pas ACTIVE/versionnée (état=%, version=%)',
                NEW.database_ref, reg_status, reg_version;
        END IF;
        IF etype = 'building' THEN
            SELECT status INTO parent_status FROM establishments WHERE id = NEW.establishment_id;
            IF parent_status <> 'ACTIVE' THEN
                RAISE EXCEPTION 'Activation refusée : l''établissement parent est %', parent_status;
            END IF;
        END IF;
    END IF;

    IF NEW.status = 'ARCHIVED' AND etype IN ('establishment','building') THEN
        NEW.archived_at := now();
    END IF;

    BEGIN corr := nullif(current_setting('educloud.correlation_id', true), '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN corr := NULL; END;

    INSERT INTO lifecycle_events (entity_type, entity_id, from_state, to_state, reason, actor_label, correlation_id)
    VALUES (etype, NEW.id, OLD.status, NEW.status, reason, nullif(current_setting('educloud.actor', true), ''), corr);
    RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_est_lifecycle BEFORE UPDATE OF status ON establishments FOR EACH ROW EXECUTE FUNCTION enforce_lifecycle();
CREATE TRIGGER trg_bld_lifecycle BEFORE UPDATE OF status ON buildings      FOR EACH ROW EXECUTE FUNCTION enforce_lifecycle();
CREATE TRIGGER trg_reg_lifecycle BEFORE UPDATE OF status ON database_registry FOR EACH ROW EXECUTE FUNCTION enforce_lifecycle();

-- ---------------------------------------------------------------------
-- 12.1 / 12.2 Provisionnement : travaux, étapes, reprise idempotente
-- ---------------------------------------------------------------------
CREATE TABLE provisioning_jobs (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    job_type        text NOT NULL CHECK (job_type IN ('CREATE_ESTABLISHMENT','CREATE_BUILDING','INITIALIZE','MIGRATE')),
    target_type     text NOT NULL CHECK (target_type IN ('establishment','building','database')),
    target_id       uuid NOT NULL,
    status          text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED')),
    total_steps     smallint NOT NULL CHECK (total_steps > 0),
    current_step    smallint NOT NULL DEFAULT 0,
    attempts        int NOT NULL DEFAULT 0,
    max_attempts    int NOT NULL DEFAULT 3,
    last_error      text,
    idempotency_key text NOT NULL UNIQUE,
    correlation_id  uuid NOT NULL DEFAULT gen_random_uuid(),
    requested_by    uuid REFERENCES platform_users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    started_at      timestamptz,
    finished_at     timestamptz,
    CHECK (current_step BETWEEN 0 AND total_steps),
    CHECK (attempts <= max_attempts)
);
CREATE INDEX ix_prov_jobs_target ON provisioning_jobs (target_type, target_id);
CREATE INDEX ix_prov_jobs_open   ON provisioning_jobs (created_at) WHERE status IN ('QUEUED','RUNNING');

CREATE TABLE provisioning_job_steps (
    job_id      uuid NOT NULL REFERENCES provisioning_jobs(id) ON DELETE CASCADE,
    step_no     smallint NOT NULL CHECK (step_no > 0),
    step_code   text NOT NULL,
    status      text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','SUCCEEDED','FAILED','SKIPPED')),
    attempts    int NOT NULL DEFAULT 0,
    started_at  timestamptz,
    finished_at timestamptz,
    error       text,
    PRIMARY KEY (job_id, step_no)
);

-- Plans d'étapes de référence (document §12.1 et §12.2)
CREATE TABLE provisioning_step_templates (
    job_type  text NOT NULL,
    step_no   smallint NOT NULL,
    step_code text NOT NULL,
    label     text NOT NULL,
    PRIMARY KEY (job_type, step_no)
);
INSERT INTO provisioning_step_templates (job_type, step_no, step_code, label) VALUES
 ('CREATE_ESTABLISHMENT',1,'REGISTER_PENDING',   'Créer l''enregistrement établissement dans le Control Plane (PENDING)'),
 ('CREATE_ESTABLISHMENT',2,'ALLOCATE_DB',        'Allouer une base établissement et son compte de service'),
 ('CREATE_ESTABLISHMENT',3,'APPLY_MIGRATIONS',   'Appliquer les migrations et seeds établissement'),
 ('CREATE_ESTABLISHMENT',4,'REGISTER_DB_SECRET', 'Enregistrer la référence de base et le secret dans le coffre'),
 ('CREATE_ESTABLISHMENT',5,'CREATE_ADMIN',       'Créer l''administrateur d''établissement et ses affectations'),
 ('CREATE_ESTABLISHMENT',6,'HEALTH_AND_ACTIVATE','Activer l''établissement après contrôles de santé'),
 ('CREATE_BUILDING',1,'CHECK_SCOPE',        'Vérifier le rôle et le périmètre de l''administrateur d''établissement'),
 ('CREATE_BUILDING',2,'REGISTER_PENDING',   'Créer le bâtiment dans le Control Plane (PENDING)'),
 ('CREATE_BUILDING',3,'CREATE_DB_FROM_TEMPLATE','Créer une base bâtiment dédiée depuis building-template'),
 ('CREATE_BUILDING',4,'APPLY_MIGRATIONS',   'Appliquer migrations et données de référence'),
 ('CREATE_BUILDING',5,'REGISTER_DB_SECRET', 'Enregistrer database_ref / secret_ref dans le registre'),
 ('CREATE_BUILDING',6,'CREATE_ADMIN',       'Créer l''administrateur de bâtiment et son périmètre'),
 ('CREATE_BUILDING',7,'TEST_CONNECTION',    'Tester connexion, permissions, sauvegarde et santé'),
 ('CREATE_BUILDING',8,'ACTIVATE',           'Activer le bâtiment');

CREATE OR REPLACE FUNCTION start_provisioning_job(p_type text, p_target_type text, p_target uuid,
                                                  p_idem text, p_actor uuid DEFAULT NULL) RETURNS uuid AS $$
DECLARE jid uuid; n smallint;
BEGIN
    SELECT id INTO jid FROM provisioning_jobs WHERE idempotency_key = p_idem;
    IF FOUND THEN RETURN jid; END IF;                       -- rejeu : même travail, pas de doublon
    SELECT count(*) INTO n FROM provisioning_step_templates WHERE job_type = p_type;
    IF n = 0 THEN RAISE EXCEPTION 'Type de travail inconnu : %', p_type; END IF;
    INSERT INTO provisioning_jobs (job_type, target_type, target_id, total_steps, idempotency_key, requested_by)
    VALUES (p_type, p_target_type, p_target, n, p_idem, p_actor) RETURNING id INTO jid;
    INSERT INTO provisioning_job_steps (job_id, step_no, step_code)
    SELECT jid, step_no, step_code FROM provisioning_step_templates WHERE job_type = p_type;
    RETURN jid;
END; $$ LANGUAGE plpgsql;

-- Reprise : les étapes SUCCEEDED ne sont jamais rejouées ; on repart de la première non réussie
CREATE OR REPLACE FUNCTION next_provisioning_step(p_job uuid) RETURNS smallint AS $$
    SELECT min(step_no) FROM provisioning_job_steps WHERE job_id = p_job AND status <> 'SUCCEEDED';
$$ LANGUAGE sql STABLE;

-- ---------------------------------------------------------------------
-- 12.3 Migrations : trois chaînes indépendantes, état par base, déploiement progressif
-- ---------------------------------------------------------------------
CREATE TABLE migration_catalog (
    chain          text NOT NULL CHECK (chain IN ('control-plane','establishment','building-template')),
    version        text NOT NULL,
    description    text NOT NULL,
    checksum       text,
    is_destructive boolean NOT NULL DEFAULT false,
    PRIMARY KEY (chain, version)
);

-- Une base ne suit que SA chaîne : control-plane / establishment / building-template
CREATE TABLE database_migrations (
    registry_id uuid NOT NULL REFERENCES database_registry(id),
    chain       text NOT NULL,
    version     text NOT NULL,
    status      text NOT NULL CHECK (status IN ('RUNNING','APPLIED','FAILED','ROLLED_BACK')),
    applied_at  timestamptz,
    duration_ms int,
    error       text,
    PRIMARY KEY (registry_id, chain, version),
    FOREIGN KEY (chain, version) REFERENCES migration_catalog(chain, version)
);

CREATE OR REPLACE FUNCTION check_chain_matches_owner() RETURNS trigger AS $$
DECLARE ot text; expected text;
BEGIN
    SELECT owner_type INTO ot FROM database_registry WHERE id = NEW.registry_id;
    expected := CASE ot WHEN 'platform' THEN 'control-plane' WHEN 'establishment' THEN 'establishment' ELSE 'building-template' END;
    IF NEW.chain <> expected THEN
        RAISE EXCEPTION 'Chaîne % incompatible avec une base de type % (attendu : %)', NEW.chain, ot, expected;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_dbmig_chain BEFORE INSERT ON database_migrations FOR EACH ROW EXECUTE FUNCTION check_chain_matches_owner();

CREATE TABLE migration_runs (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chain              text NOT NULL CHECK (chain IN ('control-plane','establishment','building-template')),
    target_version     text NOT NULL,
    status             text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','RUNNING','PAUSED','COMPLETED','COMPLETED_WITH_ERRORS','ABORTED')),
    max_parallel       int  NOT NULL DEFAULT 4 CHECK (max_parallel BETWEEN 1 AND 64),   -- quota de parallélisme
    batch_wave_size    int  NOT NULL DEFAULT 10 CHECK (batch_wave_size > 0),              -- déploiement progressif
    is_destructive     boolean NOT NULL DEFAULT false,
    backup_verified_at timestamptz,
    rollback_plan      text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    started_at         timestamptz,
    finished_at        timestamptz,
    FOREIGN KEY (chain, target_version) REFERENCES migration_catalog(chain, version),
    -- « Ne jamais lancer une migration destructive sans sauvegarde vérifiée et plan de restauration »
    CHECK (NOT is_destructive OR status = 'PLANNED' OR (backup_verified_at IS NOT NULL AND rollback_plan IS NOT NULL))
);

CREATE TABLE migration_run_items (
    run_id      uuid NOT NULL REFERENCES migration_runs(id) ON DELETE CASCADE,
    registry_id uuid NOT NULL REFERENCES database_registry(id),
    status      text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','DONE','FAILED','SKIPPED')),
    attempts    int NOT NULL DEFAULT 0,
    last_error  text,
    started_at  timestamptz,
    finished_at timestamptz,
    PRIMARY KEY (run_id, registry_id)
);
CREATE INDEX ix_run_items_pending ON migration_run_items (run_id, status);

-- Prise en charge de lots : respecte le quota max_parallel, reprise idempotente (SKIP LOCKED)
CREATE OR REPLACE FUNCTION claim_migration_items(p_run uuid, p_limit int DEFAULT NULL)
RETURNS SETOF migration_run_items AS $$
DECLARE quota int; running int; want int;
BEGIN
    SELECT max_parallel INTO quota FROM migration_runs WHERE id = p_run AND status = 'RUNNING';
    IF quota IS NULL THEN RAISE EXCEPTION 'Déploiement % absent ou non RUNNING', p_run; END IF;
    SELECT count(*) INTO running FROM migration_run_items WHERE run_id = p_run AND status = 'RUNNING';
    want := LEAST(COALESCE(p_limit, quota), quota - running);
    IF want <= 0 THEN RETURN; END IF;
    RETURN QUERY
    UPDATE migration_run_items i SET status = 'RUNNING', attempts = i.attempts + 1, started_at = now()
     WHERE (i.run_id, i.registry_id) IN (
        SELECT run_id, registry_id FROM migration_run_items
         WHERE run_id = p_run AND status = 'PENDING'
         ORDER BY registry_id LIMIT want FOR UPDATE SKIP LOCKED)
    RETURNING i.*;
END; $$ LANGUAGE plpgsql;

-- Un élément resté RUNNING (travailleur mort) redevient PENDING : reprise sans effet double
CREATE OR REPLACE FUNCTION requeue_stale_migration_items(p_run uuid, p_older interval DEFAULT interval '15 minutes')
RETURNS int AS $$
DECLARE n int;
BEGIN
    UPDATE migration_run_items SET status = 'PENDING'
     WHERE run_id = p_run AND status = 'RUNNING' AND started_at < now() - p_older;
    GET DIAGNOSTICS n = ROW_COUNT;
    RETURN n;
END; $$ LANGUAGE plpgsql;

-- Vue d'ensemble : version de schéma par base et retard sur la dernière migration de sa chaîne
CREATE VIEW v_schema_drift AS
SELECT r.id AS registry_id, r.owner_type, r.owner_id, r.db_name_ref, r.status, r.schema_version,
       c.latest AS latest_version, (r.schema_version IS DISTINCT FROM c.latest) AS is_behind
  FROM database_registry r
  JOIN (SELECT chain, max(version) AS latest FROM migration_catalog GROUP BY chain) c
    ON c.chain = CASE r.owner_type WHEN 'platform' THEN 'control-plane' WHEN 'establishment' THEN 'establishment' ELSE 'building-template' END
 WHERE r.status <> 'ARCHIVED';

INSERT INTO schema_migrations (version) VALUES ('cp-002');
COMMIT;
