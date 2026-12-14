-- =====================================================================
-- EduCloud CM — Base ÉTABLISSEMENT — migration 002
-- (a) catégorie de l'établissement, cohérente avec celle de la base (educloud.category, posée au provisionnement)
-- (b) règles de placement des données (document §4.2 base établissement / §4.3 base bâtiment)
-- =====================================================================
BEGIN;
SET search_path = est, public;

ALTER TABLE establishment_profile ADD COLUMN category text NOT NULL CHECK (category IN ('primaire','secondaire','superieur'));
CREATE FUNCTION check_db_category() RETURNS trigger AS $$
DECLARE c text := current_setting('educloud.category', true);
BEGIN
    IF c IS NOT NULL AND c <> '' AND NEW.category <> c THEN
        RAISE EXCEPTION 'Catégorie % refusée : cette base est celle de la catégorie %', NEW.category, c;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_profile_category BEFORE INSERT OR UPDATE OF category ON establishment_profile FOR EACH ROW EXECUTE FUNCTION check_db_category();

CREATE TABLE data_placement_rules (
    id          smallserial PRIMARY KEY,
    doc_ref     text NOT NULL CHECK (doc_ref IN ('4.2','4.3')),
    location    text NOT NULL CHECK (location IN ('establishment','building')),
    data_domain text NOT NULL UNIQUE,
    description text NOT NULL,
    tables_hint text[] NOT NULL DEFAULT '{}'
);
INSERT INTO data_placement_rules (doc_ref, location, data_domain, description, tables_hint) VALUES
 ('4.2','establishment','profil_etablissement','Profil légal et administratif, coordonnées, identité visuelle, paramètres généraux','{establishment_profile,establishment_settings}'),
 ('4.2','establishment','referentiel_batiments','Référentiel des bâtiments : identifiant global, code, nom, adresse, état, base associée','{buildings_catalog}'),
 ('4.2','establishment','politiques_communes','Règles de matriculation, conventions de nommage, paramètres régionaux, politiques de sécurité','{establishment_settings,grading_policies}'),
 ('4.2','establishment','referentiels_partages','Années/cycles communs, catalogue de programmes, matières de référence, modèles de documents','{academic_cycles,shared_programs,subject_catalog,shared_calendar,document_templates}'),
 ('4.2','establishment','affectations_inter_batiments','Personnels partagés, autorisations de supervision, demandes de transfert','{shared_staff_assignments,cross_building_permissions,shared_resource_assignments,transfer_requests,transfer_events}'),
 ('4.2','establishment','agregats_consolides','Agrégats et rapports consolidés autorisés (les données détaillées restent dans les bases des bâtiments)','{consolidated_report_jobs,building_kpi_snapshots,reporting_access_policies}'),
 ('4.3','building','dossiers_eleves_inscriptions','Dossiers opérationnels locaux des élèves et responsables légaux, inscriptions et historique local','{students,guardians,student_guardians,enrollments}'),
 ('4.3','building','pedagogie','Classes, groupes, emplois du temps, cours, présence, évaluations, notes et bulletins','{classes,schedules,attendance,assessments,grades,report_cards}'),
 ('4.3','building','finances_locales','Factures, paiements, reçus, caisse et comptabilité locale','{invoices,payments,receipts,cash_sessions,accounting_entries}'),
 ('4.3','building','personnel_local','Personnel affecté au bâtiment, contrats locaux, congés, pointage, éléments de paie locaux','{employees,contracts,leave_requests,timesheets,payslips}'),
 ('4.3','building','documents_audit','Documents et journaux d''audit propres aux opérations du bâtiment','{document_metadata,attachments_refs,audit_logs}');
COMMIT;
