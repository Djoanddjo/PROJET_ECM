-- =====================================================================
-- EduCloud CM — Base BÂTIMENT (template) — migration 001
-- Une base par bâtiment (document directeur v3.0, sections 4.3 et 6.2)
-- Données opérationnelles locales. Les références vers l'établissement
-- (person_id, staff_ref_id, cycle_id...) sont des UUID globaux SANS clé
-- étrangère inter-bases (ADR-011) : cohérence assurée par l'application.
-- =====================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS bld;
SET search_path = bld, public;

CREATE TABLE schema_migrations (
    version    text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now(),
    checksum   text
);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$ LANGUAGE plpgsql;
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Table % en ajout seul', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;

-- Identité du bâtiment (garde-fou : vérifier que l'on est dans la bonne base)
CREATE TABLE building_identity (
    singleton        boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    building_id      uuid NOT NULL,
    establishment_id uuid NOT NULL,
    code             text NOT NULL,
    name             text NOT NULL,
    currency         char(3) NOT NULL DEFAULT 'XAF',
    timezone         text NOT NULL DEFAULT 'Africa/Douala'
);

-- Copies locales des référentiels de l'établissement (références par UUID global)
CREATE TABLE academic_years (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_ref_id uuid,                           -- academic_cycles.id (base établissement)
    code         text NOT NULL UNIQUE,
    start_date   date NOT NULL,
    end_date     date NOT NULL,
    status       text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','ACTIVE','CLOSED')),
    CHECK (end_date > start_date)
);
CREATE TABLE terms (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id uuid NOT NULL REFERENCES academic_years(id),
    seq              smallint NOT NULL,
    name             text NOT NULL,
    start_date       date NOT NULL,
    end_date         date NOT NULL,
    is_locked        boolean NOT NULL DEFAULT false,
    UNIQUE (academic_year_id, seq)
);

-- ---------------------------------------------------------------------
-- Sécurité locale
-- ---------------------------------------------------------------------
CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text,
    username      text,
    password_hash text,
    display_name  text NOT NULL,
    person_ref_id uuid,                          -- global_persons.id
    user_type     text NOT NULL CHECK (user_type IN ('ADMIN','STAFF','TEACHER','STUDENT','GUARDIAN')),
    status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','DISABLED')),
    mfa_enabled   boolean NOT NULL DEFAULT false,
    last_login_at timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CHECK (email IS NOT NULL OR username IS NOT NULL)
);
CREATE UNIQUE INDEX ux_users_email    ON users (lower(email))    WHERE email IS NOT NULL;
CREATE UNIQUE INDEX ux_users_username ON users (lower(username)) WHERE username IS NOT NULL;
CREATE TRIGGER trg_users_upd BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE roles (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code        text NOT NULL UNIQUE,
    name        text NOT NULL,
    is_system   boolean NOT NULL DEFAULT false
);
CREATE TABLE permissions (
    id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code   text NOT NULL UNIQUE,                 -- ex. finance.invoice.create
    module text NOT NULL,
    action text NOT NULL
);
CREATE TABLE role_permissions (
    role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE user_role_assignments (
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     uuid NOT NULL REFERENCES roles(id),
    valid_from  timestamptz NOT NULL DEFAULT now(),
    valid_until timestamptz,
    granted_by  uuid REFERENCES users(id),
    PRIMARY KEY (user_id, role_id)
);
CREATE TABLE sessions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id),
    token_hash  text NOT NULL UNIQUE,
    ip_address  inet,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL,
    revoked_at  timestamptz
);

-- ---------------------------------------------------------------------
-- Scolarité
-- ---------------------------------------------------------------------
CREATE TABLE subjects (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    catalog_ref_id uuid,                         -- subject_catalog.id
    code           text NOT NULL UNIQUE,
    name_fr        text NOT NULL,
    name_en        text,
    is_active      boolean NOT NULL DEFAULT true
);

CREATE TABLE levels (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    program_ref_id uuid,                         -- shared_programs.id
    code        text NOT NULL UNIQUE,
    name        text NOT NULL,
    sort_order  smallint NOT NULL DEFAULT 0
);

CREATE TABLE classes (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id uuid NOT NULL REFERENCES academic_years(id),
    level_id         uuid NOT NULL REFERENCES levels(id),
    code             text NOT NULL,
    name             text NOT NULL,
    capacity         int CHECK (capacity > 0),
    homeroom_teacher_id uuid,                    -- FK posée après teachers
    room             text,
    UNIQUE (academic_year_id, code)
);

CREATE TABLE class_subjects (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id    uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id  uuid NOT NULL REFERENCES subjects(id),
    teacher_id  uuid,
    coefficient numeric(4,2) NOT NULL DEFAULT 1,
    weekly_hours numeric(4,1),
    UNIQUE (class_id, subject_id)
);

CREATE TABLE teachers (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id    uuid,                         -- FK posée après employees (RH)
    staff_ref_id   uuid,                         -- global_staff_refs.id
    specialization text,
    status         text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LEAVE','LEFT'))
);
ALTER TABLE classes        ADD CONSTRAINT fk_class_homeroom  FOREIGN KEY (homeroom_teacher_id) REFERENCES teachers(id);
ALTER TABLE class_subjects ADD CONSTRAINT fk_cs_teacher      FOREIGN KEY (teacher_id)          REFERENCES teachers(id);

CREATE TABLE students (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_ref_id   uuid,                        -- global_persons.id
    student_ref_id  uuid,                        -- global_student_refs.id
    local_matricule text NOT NULL UNIQUE,
    last_name       text NOT NULL,
    first_name      text NOT NULL,
    birth_date      date,
    birth_place     text,
    sex             char(1) CHECK (sex IN ('M','F')),
    nationality     text,
    address         text,
    phone           text,
    medical_notes   text,
    photo_object_key text,
    status          text NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE','TRANSFERRED_OUT','LEFT','GRADUATED','SUSPENDED')),
    user_id         uuid REFERENCES users(id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_students_name ON students (lower(last_name), lower(first_name));
CREATE TRIGGER trg_students_upd BEFORE UPDATE ON students FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE guardians (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_ref_id uuid,
    last_name     text NOT NULL,
    first_name    text NOT NULL,
    phone         text,
    email         text,
    address       text,
    profession    text,
    user_id       uuid REFERENCES users(id)
);
CREATE TABLE student_guardians (
    student_id    uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    guardian_id   uuid NOT NULL REFERENCES guardians(id),
    relationship  text NOT NULL,
    is_primary    boolean NOT NULL DEFAULT false,
    is_payer      boolean NOT NULL DEFAULT false,
    can_pickup    boolean NOT NULL DEFAULT true,
    PRIMARY KEY (student_id, guardian_id)
);

CREATE TABLE enrollments (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id       uuid NOT NULL REFERENCES students(id),
    academic_year_id uuid NOT NULL REFERENCES academic_years(id),
    class_id         uuid NOT NULL REFERENCES classes(id),
    status           text NOT NULL DEFAULT 'ENROLLED'
                     CHECK (status IN ('PENDING','ENROLLED','TRANSFERRED_OUT','WITHDRAWN','COMPLETED')),
    enrolled_on      date NOT NULL DEFAULT current_date,
    ended_on         date,
    origin           text,                       -- NEW, REPEAT, TRANSFER_IN
    transfer_id      uuid,                       -- transfer_requests.id (base établissement)
    idempotency_key  text UNIQUE,                -- import de transfert sans doublon
    CHECK (ended_on IS NULL OR ended_on >= enrolled_on)
);
-- une seule inscription active par élève et par année
CREATE UNIQUE INDEX ux_enrollment_one_active
    ON enrollments (student_id, academic_year_id) WHERE status IN ('PENDING','ENROLLED');
CREATE INDEX ix_enrollments_class ON enrollments (class_id);

-- Emploi du temps
CREATE TABLE schedules (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_subject_id uuid NOT NULL REFERENCES class_subjects(id) ON DELETE CASCADE,
    teacher_id       uuid REFERENCES teachers(id),
    room             text,
    weekday          smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    start_time       time NOT NULL,
    end_time         time NOT NULL,
    valid_from       date NOT NULL,
    valid_until      date,
    CHECK (end_time > start_time)
);
CREATE INDEX ix_schedules_teacher ON schedules (teacher_id, weekday, start_time);

-- ---------------------------------------------------------------------
-- Vie scolaire
-- ---------------------------------------------------------------------
CREATE TABLE attendance (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id   uuid NOT NULL REFERENCES students(id),
    schedule_id  uuid REFERENCES schedules(id),
    class_id     uuid NOT NULL REFERENCES classes(id),
    att_date     date NOT NULL,
    status       text NOT NULL CHECK (status IN ('PRESENT','ABSENT','LATE','EXCUSED')),
    minutes_late smallint,
    justification text,
    recorded_by  uuid REFERENCES users(id),
    recorded_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (student_id, att_date, schedule_id)
);
CREATE INDEX ix_attendance_class_date ON attendance (class_id, att_date);

CREATE TABLE incidents (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id  uuid NOT NULL REFERENCES students(id),
    occurred_on date NOT NULL,
    category    text NOT NULL,
    severity    text NOT NULL DEFAULT 'LOW' CHECK (severity IN ('LOW','MEDIUM','HIGH')),
    description text NOT NULL,
    reported_by uuid REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE disciplinary_records (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    incident_id uuid REFERENCES incidents(id),
    student_id  uuid NOT NULL REFERENCES students(id),
    sanction    text NOT NULL,
    starts_on   date NOT NULL,
    ends_on     date,
    decided_by  uuid REFERENCES users(id),
    notes       text
);
CREATE TABLE school_events (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title       text NOT NULL,
    event_type  text,
    starts_at   timestamptz NOT NULL,
    ends_at     timestamptz,
    location    text,
    description text,
    class_id    uuid REFERENCES classes(id)
);

-- ---------------------------------------------------------------------
-- Évaluations
-- ---------------------------------------------------------------------
CREATE TABLE assessments (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_subject_id uuid NOT NULL REFERENCES class_subjects(id),
    term_id          uuid NOT NULL REFERENCES terms(id),
    title            text NOT NULL,
    assessment_type  text NOT NULL CHECK (assessment_type IN ('QUIZ','HOMEWORK','TEST','EXAM','SEQUENCE')),
    held_on          date,
    max_score        numeric(6,2) NOT NULL DEFAULT 20 CHECK (max_score > 0),
    weight           numeric(5,2) NOT NULL DEFAULT 1,
    status           text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','LOCKED')),
    created_by       uuid REFERENCES users(id)
);
CREATE TABLE grades (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    student_id    uuid NOT NULL REFERENCES students(id),
    score         numeric(6,2),
    is_absent     boolean NOT NULL DEFAULT false,
    comment       text,
    entered_by    uuid REFERENCES users(id),
    entered_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (assessment_id, student_id)
);
CREATE TABLE report_cards (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id uuid NOT NULL REFERENCES enrollments(id),
    term_id       uuid NOT NULL REFERENCES terms(id),
    average       numeric(6,3),
    class_rank    int,
    class_size    int,
    appreciation  text,
    calc_version  text,                          -- version de calcul F#
    status        text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','VALIDATED','PUBLISHED')),
    document_id   uuid,
    generated_at  timestamptz,
    UNIQUE (enrollment_id, term_id)
);
CREATE TABLE report_card_lines (
    report_card_id uuid NOT NULL REFERENCES report_cards(id) ON DELETE CASCADE,
    subject_id     uuid NOT NULL REFERENCES subjects(id),
    average        numeric(6,3),
    coefficient    numeric(4,2) NOT NULL DEFAULT 1,
    rank           int,
    teacher_comment text,
    PRIMARY KEY (report_card_id, subject_id)
);
CREATE TABLE transcripts (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id   uuid NOT NULL REFERENCES students(id),
    issued_on    date NOT NULL DEFAULT current_date,
    content      jsonb NOT NULL,
    document_id  uuid,
    issued_by    uuid REFERENCES users(id)
);

-- ---------------------------------------------------------------------
-- Finances
-- ---------------------------------------------------------------------
CREATE TABLE fee_structures (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id uuid NOT NULL REFERENCES academic_years(id),
    level_id         uuid REFERENCES levels(id),
    code             text NOT NULL,
    name             text NOT NULL,
    amount           numeric(14,2) NOT NULL CHECK (amount >= 0),
    currency         char(3) NOT NULL DEFAULT 'XAF',
    installments     jsonb NOT NULL DEFAULT '[]',   -- échéancier
    is_active        boolean NOT NULL DEFAULT true,
    UNIQUE (academic_year_id, code)
);
CREATE TABLE invoices (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_no     text NOT NULL UNIQUE,
    student_id     uuid NOT NULL REFERENCES students(id),
    enrollment_id  uuid REFERENCES enrollments(id),
    guardian_id    uuid REFERENCES guardians(id),
    issue_date     date NOT NULL DEFAULT current_date,
    due_date       date,
    currency       char(3) NOT NULL DEFAULT 'XAF',
    total_amount   numeric(14,2) NOT NULL DEFAULT 0,
    paid_amount    numeric(14,2) NOT NULL DEFAULT 0,
    status         text NOT NULL DEFAULT 'DRAFT'
                   CHECK (status IN ('DRAFT','ISSUED','PARTIAL','PAID','CANCELLED','OVERDUE')),
    created_by     uuid REFERENCES users(id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (paid_amount >= 0 AND paid_amount <= total_amount OR status = 'CANCELLED')
);
CREATE INDEX ix_invoices_student ON invoices (student_id, status);
CREATE TABLE invoice_lines (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id    uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    fee_structure_id uuid REFERENCES fee_structures(id),
    description   text NOT NULL,
    quantity      numeric(10,2) NOT NULL DEFAULT 1,
    unit_price    numeric(14,2) NOT NULL,
    discount      numeric(14,2) NOT NULL DEFAULT 0,
    line_total    numeric(14,2) NOT NULL
);
CREATE TABLE cash_sessions (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cashier_id     uuid NOT NULL REFERENCES users(id),
    opened_at      timestamptz NOT NULL DEFAULT now(),
    closed_at      timestamptz,
    opening_amount numeric(14,2) NOT NULL DEFAULT 0,
    closing_amount numeric(14,2),
    expected_amount numeric(14,2),
    status         text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED','RECONCILED'))
);
CREATE TABLE payments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id      uuid NOT NULL REFERENCES invoices(id),
    cash_session_id uuid REFERENCES cash_sessions(id),
    amount          numeric(14,2) NOT NULL CHECK (amount > 0),
    currency        char(3) NOT NULL DEFAULT 'XAF',
    method          text NOT NULL CHECK (method IN ('CASH','MOBILE_MONEY','BANK_TRANSFER','CHEQUE','CARD')),
    provider_ref    text,
    paid_at         timestamptz NOT NULL DEFAULT now(),
    status          text NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('PENDING','CONFIRMED','FAILED','REVERSED')),
    idempotency_key text UNIQUE,
    recorded_by     uuid REFERENCES users(id)
);
CREATE INDEX ix_payments_invoice ON payments (invoice_id);
CREATE TABLE receipts (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_no  text NOT NULL UNIQUE,
    payment_id  uuid NOT NULL UNIQUE REFERENCES payments(id),
    issued_at   timestamptz NOT NULL DEFAULT now(),
    document_id uuid
);
CREATE TABLE refunds (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id  uuid NOT NULL REFERENCES payments(id),
    amount      numeric(14,2) NOT NULL CHECK (amount > 0),
    reason      text NOT NULL,
    status      text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','PAID','REJECTED')),
    requested_by uuid REFERENCES users(id),
    approved_by  uuid REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Comptabilité
-- ---------------------------------------------------------------------
CREATE TABLE fiscal_periods (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code       text NOT NULL UNIQUE,
    start_date date NOT NULL,
    end_date   date NOT NULL,
    status     text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
    CHECK (end_date > start_date)
);
CREATE TABLE chart_of_accounts (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_no  text NOT NULL UNIQUE,            -- plan OHADA / SYSCOHADA
    name        text NOT NULL,
    account_type text NOT NULL CHECK (account_type IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
    parent_id   uuid REFERENCES chart_of_accounts(id),
    is_postable boolean NOT NULL DEFAULT true,
    is_active   boolean NOT NULL DEFAULT true
);
CREATE TABLE journals (
    id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code  text NOT NULL UNIQUE,
    name  text NOT NULL,
    type  text NOT NULL CHECK (type IN ('SALES','PURCHASES','CASH','BANK','GENERAL','PAYROLL'))
);
CREATE TABLE accounting_entries (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_id       uuid NOT NULL REFERENCES journals(id),
    fiscal_period_id uuid NOT NULL REFERENCES fiscal_periods(id),
    entry_no         text NOT NULL UNIQUE,
    entry_date       date NOT NULL,
    description      text,
    source_type      text,                       -- invoice, payment, payroll...
    source_id        uuid,
    status           text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','POSTED','REVERSED')),
    posted_by        uuid REFERENCES users(id),
    posted_at        timestamptz,
    reversal_of      uuid REFERENCES accounting_entries(id)
);
CREATE TABLE ledger_lines (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id    uuid NOT NULL REFERENCES accounting_entries(id) ON DELETE CASCADE,
    account_id  uuid NOT NULL REFERENCES chart_of_accounts(id),
    debit       numeric(16,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
    credit      numeric(16,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
    memo        text,
    CHECK ((debit = 0) <> (credit = 0))
);
CREATE INDEX ix_ledger_account ON ledger_lines (account_id);

-- Équilibre débit = crédit à la validation de l'écriture
CREATE OR REPLACE FUNCTION check_entry_balanced() RETURNS trigger AS $$
DECLARE d numeric; c numeric;
BEGIN
    IF NEW.status = 'POSTED' THEN
        SELECT COALESCE(sum(debit),0), COALESCE(sum(credit),0) INTO d, c
          FROM ledger_lines WHERE entry_id = NEW.id;
        IF d <> c OR d = 0 THEN
            RAISE EXCEPTION 'Écriture % non équilibrée (D=% C=%)', NEW.entry_no, d, c;
        END IF;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_entry_balanced BEFORE UPDATE OF status ON accounting_entries
    FOR EACH ROW EXECUTE FUNCTION check_entry_balanced();

-- ---------------------------------------------------------------------
-- RH / paie
-- ---------------------------------------------------------------------
CREATE TABLE employees (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_ref_id  uuid,                          -- global_staff_refs.id
    person_ref_id uuid,
    employee_code text NOT NULL UNIQUE,
    last_name     text NOT NULL,
    first_name    text NOT NULL,
    birth_date    date,
    phone         text,
    email         text,
    address       text,
    cnps_no       text,                          -- sécurité sociale
    bank_account  text,
    hired_on      date,
    left_on       date,
    status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LEAVE','LEFT')),
    user_id       uuid REFERENCES users(id)
);
ALTER TABLE teachers ADD CONSTRAINT fk_teacher_employee FOREIGN KEY (employee_id) REFERENCES employees(id);

CREATE TABLE contracts (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id   uuid NOT NULL REFERENCES employees(id),
    contract_type text NOT NULL CHECK (contract_type IN ('CDI','CDD','VACATAIRE','STAGE')),
    position      text NOT NULL,
    base_salary   numeric(14,2) NOT NULL CHECK (base_salary >= 0),
    currency      char(3) NOT NULL DEFAULT 'XAF',
    starts_on     date NOT NULL,
    ends_on       date,
    status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT','ACTIVE','ENDED')),
    CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE TABLE leave_requests (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL REFERENCES employees(id),
    leave_type  text NOT NULL,
    starts_on   date NOT NULL,
    ends_on     date NOT NULL,
    status      text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','REJECTED','CANCELLED')),
    approved_by uuid REFERENCES users(id),
    reason      text,
    CHECK (ends_on >= starts_on)
);
CREATE TABLE timesheets (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL REFERENCES employees(id),
    work_date   date NOT NULL,
    check_in    timestamptz,
    check_out   timestamptz,
    hours       numeric(5,2),
    source      text DEFAULT 'MANUAL',
    UNIQUE (employee_id, work_date)
);
CREATE TABLE payroll_runs (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    period_month  date NOT NULL UNIQUE,          -- 1er jour du mois
    status        text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','CALCULATED','VALIDATED','PAID','CANCELLED')),
    calc_version  text,                          -- version règles F#
    total_gross   numeric(16,2),
    total_net     numeric(16,2),
    run_by        uuid REFERENCES users(id),
    run_at        timestamptz
);
CREATE TABLE payslips (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payroll_run_id uuid NOT NULL REFERENCES payroll_runs(id),
    employee_id   uuid NOT NULL REFERENCES employees(id),
    gross_salary  numeric(14,2) NOT NULL,
    deductions    jsonb NOT NULL DEFAULT '{}',
    allowances    jsonb NOT NULL DEFAULT '{}',
    net_salary    numeric(14,2) NOT NULL,
    document_id   uuid,
    UNIQUE (payroll_run_id, employee_id)
);

-- ---------------------------------------------------------------------
-- Documents, audit, outbox
-- ---------------------------------------------------------------------
CREATE TABLE document_metadata (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    object_key    text NOT NULL UNIQUE,          -- clé S3
    file_name     text NOT NULL,
    mime_type     text NOT NULL,
    size_bytes    bigint NOT NULL CHECK (size_bytes >= 0),
    checksum_sha256 text,
    doc_type      text,
    uploaded_by   uuid REFERENCES users(id),
    uploaded_at   timestamptz NOT NULL DEFAULT now(),
    deleted_at    timestamptz
);
CREATE TABLE attachments_refs (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id  uuid NOT NULL REFERENCES document_metadata(id),
    entity_type  text NOT NULL,
    entity_id    uuid NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (document_id, entity_type, entity_id)
);
CREATE INDEX ix_attachments_entity ON attachments_refs (entity_type, entity_id);

CREATE TABLE audit_logs (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at    timestamptz NOT NULL DEFAULT now(),
    actor_id       uuid,
    action         text NOT NULL,
    entity_type    text,
    entity_id      uuid,
    correlation_id uuid,
    result         text NOT NULL CHECK (result IN ('SUCCESS','DENIED','FAILURE')),
    ip_address     inet,
    details        jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX ix_audit_entity ON audit_logs (entity_type, entity_id, occurred_at DESC);
CREATE INDEX ix_audit_actor  ON audit_logs (actor_id, occurred_at DESC);
CREATE TRIGGER trg_audit_immutable BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE outbox_events (
    event_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type       text NOT NULL,
    schema_version   int NOT NULL DEFAULT 1,
    establishment_id uuid NOT NULL,
    building_id      uuid NOT NULL,
    occurred_at      timestamptz NOT NULL DEFAULT now(),
    correlation_id   uuid,
    payload          jsonb NOT NULL,
    published_at     timestamptz,
    attempts         int NOT NULL DEFAULT 0
);
CREATE INDEX ix_bld_outbox_pending ON outbox_events (occurred_at) WHERE published_at IS NULL;

CREATE TABLE inbox_events (
    event_id     uuid PRIMARY KEY,
    event_type   text NOT NULL,
    source       text NOT NULL,
    received_at  timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz
);

INSERT INTO schema_migrations (version) VALUES ('bld-001');
COMMIT;
