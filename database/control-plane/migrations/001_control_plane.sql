-- =====================================================================
-- EduCloud CM — Base CONTROL PLANE — migration 001 (registre SaaS)
-- Document directeur v3.0, section 5 « Modèle de données — Control Plane »
-- Le Control Plane ne contient AUCUN dossier scolaire : uniquement le
-- registre de routage et de gouvernance (comptes plateforme, établissements,
-- bâtiments, références de bases, abonnements, provisionnement, audit SaaS).
-- Les secrets de connexion ne sont JAMAIS stockés ici : seulement leur référence (secret_ref).
-- =====================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS cp;
SET search_path = cp, public;

CREATE TABLE schema_migrations (
    version    text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now(),
    checksum   text
);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Table % en ajout seul (UPDATE/DELETE interdits)', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;

-- Suppressions logiques et états de cycle de vie préférés aux suppressions physiques (§5.1)
CREATE OR REPLACE FUNCTION forbid_delete() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Suppression physique interdite sur % : passer à l''état ARCHIVED', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- Comptes, rôles et permissions de la plateforme
-- ---------------------------------------------------------------------
CREATE TABLE platform_users (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email             text NOT NULL,
    password_hash     text,                         -- Argon2id si authentification locale
    identity_provider text,                         -- OIDC éventuel
    display_name      text NOT NULL,
    status            text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','DISABLED')),
    mfa_state         text NOT NULL DEFAULT 'NONE'  CHECK (mfa_state IN ('NONE','ENROLLED','REQUIRED')),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CHECK (password_hash IS NOT NULL OR identity_provider IS NOT NULL)
);
CREATE UNIQUE INDEX ux_platform_users_email ON platform_users (lower(email));
CREATE TRIGGER trg_platform_users_upd BEFORE UPDATE ON platform_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE platform_roles (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code      text NOT NULL UNIQUE,
    name      text NOT NULL,
    scope     text NOT NULL CHECK (scope IN ('PLATFORM','ESTABLISHMENT','BUILDING')),
    is_system boolean NOT NULL DEFAULT true
);
CREATE TABLE platform_permissions (
    id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code   text NOT NULL UNIQUE,                    -- ex. platform.establishment.create
    module text NOT NULL,
    action text NOT NULL
);
CREATE TABLE platform_role_permissions (
    role_id       uuid NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
    permission_id uuid NOT NULL REFERENCES platform_permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE platform_user_roles (
    user_id     uuid NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    role_id     uuid NOT NULL REFERENCES platform_roles(id),
    valid_from  timestamptz NOT NULL DEFAULT now(),
    valid_until timestamptz,
    PRIMARY KEY (user_id, role_id)
);

-- ---------------------------------------------------------------------
-- Registre : établissements, bâtiments, bases
-- États de cycle de vie (§12.4) : voir migration 002 (table lifecycle_transitions).
-- ---------------------------------------------------------------------
CREATE TABLE establishments (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    legal_name    text NOT NULL,
    display_name  text NOT NULL,
    slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    status        text NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','PROVISIONING','ACTIVE','DEGRADED','SUSPENDED','MIGRATING','RESTORING','ARCHIVED','FAILED')),
    country_code  char(2) NOT NULL DEFAULT 'CM',
    timezone      text NOT NULL DEFAULT 'Africa/Douala',
    database_ref  uuid,                             -- → database_registry.id (FK posée plus bas)
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    archived_at   timestamptz
);
CREATE TRIGGER trg_establishments_upd BEFORE UPDATE ON establishments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_establishments_nodel BEFORE DELETE ON establishments FOR EACH ROW EXECUTE FUNCTION forbid_delete();

-- Un bâtiment n'est rattaché qu'à UN établissement (colonne unique, NOT NULL, jamais réaffecté)
CREATE TABLE buildings (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    establishment_id uuid NOT NULL REFERENCES establishments(id),
    code             text NOT NULL CHECK (code ~ '^[A-Z0-9_-]{2,20}$'),
    name             text NOT NULL,
    address          text,
    status           text NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING','PROVISIONING','ACTIVE','DEGRADED','SUSPENDED','MIGRATING','RESTORING','ARCHIVED','FAILED')),
    database_ref     uuid,                          -- → database_registry.id
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    archived_at      timestamptz,
    UNIQUE (establishment_id, code)
);
CREATE INDEX ix_buildings_establishment ON buildings (establishment_id);
CREATE TRIGGER trg_buildings_upd BEFORE UPDATE ON buildings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_buildings_nodel BEFORE DELETE ON buildings FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE OR REPLACE FUNCTION forbid_building_move() RETURNS trigger AS $$
BEGIN
    IF NEW.establishment_id <> OLD.establishment_id THEN
        RAISE EXCEPTION 'Un bâtiment ne peut pas changer d''établissement (%).', OLD.id;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_buildings_nomove BEFORE UPDATE OF establishment_id ON buildings
    FOR EACH ROW EXECUTE FUNCTION forbid_building_move();

CREATE TABLE database_registry (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type     text NOT NULL CHECK (owner_type IN ('platform','establishment','building')),
    owner_id       uuid,                            -- NULL uniquement pour le Control Plane lui-même
    engine         text NOT NULL DEFAULT 'postgresql',
    host_ref       text NOT NULL,                   -- référence logique d'hôte/cluster (pas d'adresse brute)
    db_name_ref    text NOT NULL,
    secret_ref     text NOT NULL,                   -- référence coffre de secrets, jamais un mot de passe
    schema_version text,                            -- dernière version de migration appliquée
    status         text NOT NULL DEFAULT 'PENDING'
                   CHECK (status IN ('PENDING','PROVISIONING','ACTIVE','DEGRADED','SUSPENDED','MIGRATING','RESTORING','ARCHIVED','FAILED')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK ((owner_type = 'platform') = (owner_id IS NULL)),
    -- garde-fou : refuser les chaînes de connexion et mots de passe en clair
    CHECK (secret_ref ~ '^(vault|kms|secretsmanager)://[A-Za-z0-9/_.-]+$'),
    CHECK (db_name_ref ~ '^[a-z][a-z0-9_]{2,62}$'),
    CHECK (host_ref !~* '(password|passwd|pwd)=' AND host_ref !~ '://')
);
-- « exactement une base active » par propriétaire : au plus une base vivante (index) ;
-- la présence d'une base ACTIVE est exigée à l'activation (migration 002).
CREATE UNIQUE INDEX ux_registry_one_live_db ON database_registry (owner_type, COALESCE(owner_id, '00000000-0000-0000-0000-000000000000'::uuid))
    WHERE status NOT IN ('ARCHIVED','FAILED');
CREATE UNIQUE INDEX ux_registry_dbname ON database_registry (host_ref, db_name_ref) WHERE status <> 'ARCHIVED';
CREATE TRIGGER trg_registry_upd BEFORE UPDATE ON database_registry FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_registry_nodel BEFORE DELETE ON database_registry FOR EACH ROW EXECUTE FUNCTION forbid_delete();

ALTER TABLE establishments ADD CONSTRAINT fk_est_database FOREIGN KEY (database_ref) REFERENCES database_registry(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE buildings      ADD CONSTRAINT fk_bld_database FOREIGN KEY (database_ref) REFERENCES database_registry(id) DEFERRABLE INITIALLY DEFERRED;

-- Le propriétaire d'une base doit exister (pas de FK polymorphe possible)
CREATE OR REPLACE FUNCTION check_registry_owner() RETURNS trigger AS $$
BEGIN
    IF NEW.owner_type = 'establishment' AND NOT EXISTS (SELECT 1 FROM establishments WHERE id = NEW.owner_id) THEN
        RAISE EXCEPTION 'Établissement propriétaire % introuvable', NEW.owner_id;
    ELSIF NEW.owner_type = 'building' AND NOT EXISTS (SELECT 1 FROM buildings WHERE id = NEW.owner_id) THEN
        RAISE EXCEPTION 'Bâtiment propriétaire % introuvable', NEW.owner_id;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_registry_owner BEFORE INSERT OR UPDATE OF owner_type, owner_id ON database_registry
    FOR EACH ROW EXECUTE FUNCTION check_registry_owner();

-- ---------------------------------------------------------------------
-- Affectations d'administrateurs
-- ---------------------------------------------------------------------
CREATE TABLE establishment_admin_assignments (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          uuid NOT NULL REFERENCES platform_users(id),
    establishment_id uuid NOT NULL REFERENCES establishments(id),
    role_id          uuid NOT NULL REFERENCES platform_roles(id),
    valid_from       timestamptz NOT NULL DEFAULT now(),
    valid_until      timestamptz,
    status           text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','REVOKED')),
    CHECK (valid_until IS NULL OR valid_until > valid_from)
);
CREATE UNIQUE INDEX ux_est_admin_active ON establishment_admin_assignments (user_id, establishment_id, role_id) WHERE status = 'ACTIVE';

CREATE TABLE building_admin_assignments (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES platform_users(id),
    building_id uuid NOT NULL REFERENCES buildings(id),
    role_id     uuid NOT NULL REFERENCES platform_roles(id),
    valid_from  timestamptz NOT NULL DEFAULT now(),
    valid_until timestamptz,
    status      text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','REVOKED')),
    CHECK (valid_until IS NULL OR valid_until > valid_from)
);
CREATE UNIQUE INDEX ux_bld_admin_active ON building_admin_assignments (user_id, building_id, role_id) WHERE status = 'ACTIVE';

-- ---------------------------------------------------------------------
-- Abonnements et quotas
-- ---------------------------------------------------------------------
CREATE TABLE subscription_plans (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code             text NOT NULL UNIQUE,
    name             text NOT NULL,
    max_buildings    int  NOT NULL CHECK (max_buildings > 0),
    storage_quota_mb int  NOT NULL CHECK (storage_quota_mb > 0),
    max_pool_size    int  NOT NULL DEFAULT 10 CHECK (max_pool_size > 0),   -- quota de pool par base
    price_monthly    numeric(14,2) NOT NULL DEFAULT 0,
    currency         char(3) NOT NULL DEFAULT 'XAF',
    is_active        boolean NOT NULL DEFAULT true
);
CREATE TABLE subscriptions (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    establishment_id uuid NOT NULL REFERENCES establishments(id),
    plan_id          uuid NOT NULL REFERENCES subscription_plans(id),
    period_start     date NOT NULL,
    period_end       date,
    status           text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('TRIAL','ACTIVE','PAST_DUE','CANCELLED','EXPIRED')),
    CHECK (period_end IS NULL OR period_end > period_start)
);
CREATE UNIQUE INDEX ux_subscription_one_live ON subscriptions (establishment_id) WHERE status IN ('TRIAL','ACTIVE','PAST_DUE');

-- Limite de bâtiments selon l'abonnement (bâtiments non archivés)
CREATE OR REPLACE FUNCTION check_building_quota() RETURNS trigger AS $$
DECLARE lim int; cur int;
BEGIN
    SELECT p.max_buildings INTO lim
      FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.establishment_id = NEW.establishment_id AND s.status IN ('TRIAL','ACTIVE','PAST_DUE');
    IF lim IS NULL THEN
        RAISE EXCEPTION 'Aucun abonnement actif pour l''établissement %', NEW.establishment_id;
    END IF;
    SELECT count(*) INTO cur FROM buildings WHERE establishment_id = NEW.establishment_id AND status <> 'ARCHIVED';
    IF cur >= lim THEN
        RAISE EXCEPTION 'Quota de bâtiments atteint (% / %)', cur, lim;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_buildings_quota BEFORE INSERT ON buildings FOR EACH ROW EXECUTE FUNCTION check_building_quota();

-- ---------------------------------------------------------------------
-- Audit SaaS et accès de support exceptionnel (break-glass : structure de données seulement)
-- ---------------------------------------------------------------------
CREATE TABLE platform_audit_logs (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at    timestamptz NOT NULL DEFAULT now(),
    actor_id       uuid,
    actor_label    text,
    target_type    text,
    target_id      uuid,
    action         text NOT NULL,
    justification  text,
    correlation_id uuid,
    result         text NOT NULL CHECK (result IN ('SUCCESS','DENIED','FAILURE')),
    details        jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX ix_platform_audit_target ON platform_audit_logs (target_type, target_id, occurred_at DESC);
CREATE TRIGGER trg_platform_audit_immutable BEFORE UPDATE OR DELETE ON platform_audit_logs
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE support_access_grants (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grantee_id    uuid NOT NULL REFERENCES platform_users(id),
    target_type   text NOT NULL CHECK (target_type IN ('establishment','building')),
    target_id     uuid NOT NULL,
    reason        text NOT NULL CHECK (length(btrim(reason)) >= 10),
    approved_by   uuid REFERENCES platform_users(id),
    status        text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','EXPIRED','REVOKED','DENIED')),
    granted_at    timestamptz,
    expires_at    timestamptz,
    revoked_at    timestamptz,
    CHECK (status <> 'APPROVED' OR (approved_by IS NOT NULL AND expires_at IS NOT NULL)),
    CHECK (approved_by IS NULL OR approved_by <> grantee_id)
);

INSERT INTO schema_migrations (version) VALUES ('cp-001');
COMMIT;
