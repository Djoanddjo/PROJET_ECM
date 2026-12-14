-- =====================================================================
-- EduCloud CM — Base ÉTABLISSEMENT — migration 001 (§4.2, §6.1, §13)
-- Données communes ; les données détaillées restent dans les bases bâtiment.
-- Références vers bâtiments/personnes : UUID globaux SANS clé étrangère inter-bases (ADR-011).
-- =====================================================================
BEGIN;
CREATE SCHEMA IF NOT EXISTS est;
SET search_path = est, public;

CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now(), checksum text);
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;
CREATE FUNCTION forbid_mutation() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'Table % en ajout seul', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;

-- Organisation
CREATE TABLE establishment_profile (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    establishment_id uuid NOT NULL, legal_name text NOT NULL, display_name text NOT NULL,
    tax_id text, address text, phone text, email text, logo_object_key text,
    country_code char(2) NOT NULL DEFAULT 'CM', timezone text NOT NULL DEFAULT 'Africa/Douala',
    default_currency char(3) NOT NULL DEFAULT 'XAF', languages text[] NOT NULL DEFAULT '{fr,en}'
);
CREATE TABLE establishment_settings (
    category text NOT NULL, key text NOT NULL, value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (category, key)
);
CREATE TABLE buildings_catalog (
    building_id uuid PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL, address text,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROVISIONING','ACTIVE','DEGRADED','SUSPENDED','MIGRATING','RESTORING','ARCHIVED','FAILED')),
    database_ref uuid, updated_at timestamptz NOT NULL DEFAULT now()
);

-- Référentiels partagés
CREATE TABLE academic_cycles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
    start_date date NOT NULL, end_date date NOT NULL,
    status text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','ACTIVE','CLOSED')), CHECK (end_date > start_date)
);
CREATE TABLE shared_programs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
    section text NOT NULL CHECK (section IN ('PRIMAIRE','SECONDAIRE','SUPERIEUR')), duration_years smallint, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE subject_catalog (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name_fr text NOT NULL, name_en text, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE grading_policies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL,
    scale_max numeric(6,2) NOT NULL DEFAULT 20 CHECK (scale_max > 0), pass_mark numeric(6,2) NOT NULL DEFAULT 10,
    rounding_decimals smallint NOT NULL DEFAULT 2, rule_version text NOT NULL DEFAULT 'CM-DEMO-1.0', CHECK (pass_mark <= scale_max)
);
CREATE TABLE shared_calendar (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cycle_id uuid REFERENCES academic_cycles(id), title text NOT NULL,
    kind text NOT NULL, starts_on date NOT NULL, ends_on date, CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE TABLE document_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, object_key text NOT NULL, version int NOT NULL DEFAULT 1
);

-- Identité partagée : données maîtres minimales, UUID global immuable
CREATE TABLE global_persons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), last_name text NOT NULL, first_name text NOT NULL,
    birth_date date, sex char(1) CHECK (sex IN ('M','F')), nationality text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE global_student_refs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid NOT NULL REFERENCES global_persons(id),
    global_matricule text NOT NULL UNIQUE, home_building_id uuid,
    status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','TRANSFERRING','LEFT','GRADUATED'))
);
CREATE TABLE global_staff_refs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid NOT NULL REFERENCES global_persons(id),
    global_code text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LEAVE','LEFT'))
);
-- Fiche de gouvernance par donnée partagée (§13.4)
CREATE TABLE data_governance_sheets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_domain text NOT NULL UNIQUE, owner text NOT NULL,
    source_of_truth text NOT NULL CHECK (source_of_truth IN ('establishment','building')),
    copies text[] NOT NULL DEFAULT '{}', sync_rule text, conflict_policy text, retention text, access_policy text,
    CHECK (cardinality(copies) = 0 OR sync_rule IS NOT NULL)   -- aucun duplicata sans règle de synchronisation
);

-- Gouvernance (structure)
CREATE TABLE establishment_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), platform_user_id uuid, display_name text NOT NULL, email text,
    status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','DISABLED'))
);
CREATE TABLE building_admin_links (
    user_id uuid NOT NULL REFERENCES establishment_users(id), building_id uuid NOT NULL,
    valid_from timestamptz NOT NULL DEFAULT now(), valid_until timestamptz, PRIMARY KEY (user_id, building_id)
);
CREATE TABLE cross_building_permissions (   -- consultation, correction, export : droits séparés
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES establishment_users(id), building_id uuid NOT NULL,
    can_view boolean NOT NULL DEFAULT false, can_correct boolean NOT NULL DEFAULT false, can_export boolean NOT NULL DEFAULT false,
    valid_until timestamptz, UNIQUE (user_id, building_id)
);
CREATE TABLE shared_resource_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), resource_type text NOT NULL, resource_id uuid NOT NULL, building_id uuid NOT NULL,
    starts_on date NOT NULL, ends_on date, UNIQUE (resource_type, resource_id, building_id, starts_on)
);

-- Flux inter-bâtiments : transfert d'un élève (§6.4), Saga idempotente
CREATE TABLE transfer_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_ref_id uuid NOT NULL REFERENCES global_student_refs(id),
    source_building_id uuid NOT NULL, target_building_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN
        ('REQUESTED','VERIFIED','APPROVED','EXPORTED','IMPORTED','COMPLETED','REJECTED','FAILED','COMPENSATING','COMPENSATED')),
    idempotency_key text NOT NULL UNIQUE, correlation_id uuid NOT NULL DEFAULT gen_random_uuid(),
    checks jsonb NOT NULL DEFAULT '{}', reason text, requested_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
    CHECK (source_building_id <> target_building_id)
);
CREATE UNIQUE INDEX ux_transfer_one_open ON transfer_requests (student_ref_id)
    WHERE status NOT IN ('COMPLETED','REJECTED','COMPENSATED','FAILED');
CREATE TRIGGER trg_transfer_upd BEFORE UPDATE ON transfer_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TABLE transfer_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, transfer_id uuid NOT NULL REFERENCES transfer_requests(id),
    seq int NOT NULL, step text NOT NULL, event_type text NOT NULL, payload jsonb NOT NULL DEFAULT '{}',
    signature text, occurred_at timestamptz NOT NULL DEFAULT now(), UNIQUE (transfer_id, seq)
);
CREATE TRIGGER trg_transfer_events_imm BEFORE UPDATE OR DELETE ON transfer_events FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE shared_staff_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_ref_id uuid NOT NULL REFERENCES global_staff_refs(id),
    building_id uuid NOT NULL, role_label text, starts_on date NOT NULL, ends_on date, weekly_hours numeric(4,1)
);

-- Consolidation (§13.3) : pas de SQL fédéré ; lectures orchestrées puis snapshots
CREATE TABLE reporting_access_policies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report_type text NOT NULL UNIQUE,
    max_concurrency smallint NOT NULL DEFAULT 4 CHECK (max_concurrency BETWEEN 1 AND 32),
    max_staleness interval NOT NULL DEFAULT interval '24 hours', requires_cross_building_view boolean NOT NULL DEFAULT true
);
CREATE TABLE consolidated_report_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report_type text NOT NULL, requested_by uuid,
    scope_building_ids uuid[] NOT NULL CHECK (cardinality(scope_building_ids) > 0),
    status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','COMPLETED','PARTIAL','FAILED')),
    max_concurrency smallint NOT NULL DEFAULT 4, buildings_included uuid[] NOT NULL DEFAULT '{}',
    buildings_failed jsonb NOT NULL DEFAULT '[]', result jsonb, correlation_id uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
    freshness_at timestamptz,   -- date de fraîcheur affichée dans le rapport
    CHECK (buildings_included <@ scope_building_ids)
);
CREATE TABLE building_kpi_snapshots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), building_id uuid NOT NULL, report_job_id uuid REFERENCES consolidated_report_jobs(id),
    kpi_code text NOT NULL, period text NOT NULL, value numeric(18,4) NOT NULL, computed_at timestamptz NOT NULL DEFAULT now(),
    source_schema_version text, UNIQUE (building_id, kpi_code, period, computed_at)
);
CREATE INDEX ix_kpi_lookup ON building_kpi_snapshots (kpi_code, period, building_id);

-- Audit, changements, outbox / inbox
CREATE TABLE establishment_audit_logs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at timestamptz NOT NULL DEFAULT now(), actor_id uuid,
    action text NOT NULL, entity_type text, entity_id uuid, correlation_id uuid,
    result text NOT NULL CHECK (result IN ('SUCCESS','DENIED','FAILURE')), details jsonb NOT NULL DEFAULT '{}'
);
CREATE TRIGGER trg_est_audit_imm BEFORE UPDATE OR DELETE ON establishment_audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE data_change_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at timestamptz NOT NULL DEFAULT now(),
    table_name text NOT NULL, row_id uuid, operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')), changed jsonb
);
CREATE TABLE outbox_events (
    event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_type text NOT NULL, schema_version int NOT NULL DEFAULT 1,
    establishment_id uuid NOT NULL, building_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(),
    correlation_id uuid, payload jsonb NOT NULL, published_at timestamptz, attempts int NOT NULL DEFAULT 0
);
CREATE INDEX ix_est_outbox_pending ON outbox_events (occurred_at) WHERE published_at IS NULL;
CREATE TABLE inbox_events (
    event_id uuid PRIMARY KEY, event_type text NOT NULL, source text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz
);

INSERT INTO schema_migrations (version) VALUES ('est-001');
COMMIT;
