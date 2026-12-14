-- =====================================================================
-- EduCloud CM — Control Plane — migration 003 : isolation par catégorie
-- Un Control Plane par catégorie (cp_primaire, cp_secondaire, cp_superieur) :
-- aucune catégorie ne dépend d'une autre. Cette base ne peut contenir QUE sa catégorie :
-- établissements, bâtiments et bases enregistrés portent la catégorie du déploiement,
-- et le nom de toute base enregistrée doit être préfixé cp_/est_/bld_ + catégorie.
-- =====================================================================
BEGIN;
SET search_path = cp, public;

CREATE TABLE deployment (
    singleton  boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    category   text NOT NULL CHECK (category IN ('primaire','secondaire','superieur')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION forbid_deployment_change() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'La catégorie d''un Control Plane est définitive'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_deployment_fixed BEFORE UPDATE OR DELETE ON deployment FOR EACH ROW EXECUTE FUNCTION forbid_deployment_change();

-- À appeler une seule fois, juste après les migrations : SELECT cp.init_deployment('secondaire');
CREATE FUNCTION init_deployment(p_category text) RETURNS void AS $$
DECLARE c text;
BEGIN
    SELECT category INTO c FROM deployment;
    IF c IS NULL THEN INSERT INTO deployment (category) VALUES (p_category);
    ELSIF c <> p_category THEN RAISE EXCEPTION 'Ce Control Plane est celui de la catégorie % (pas %)', c, p_category;
    END IF;
END; $$ LANGUAGE plpgsql SET search_path = cp, public;

DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM establishments) OR EXISTS (SELECT 1 FROM buildings) OR EXISTS (SELECT 1 FROM database_registry) THEN
        RAISE EXCEPTION 'Migration 003 : base non vide, renseigner la catégorie manuellement avant de poursuivre';
    END IF;
END $$;
ALTER TABLE establishments   ADD COLUMN category text NOT NULL CHECK (category IN ('primaire','secondaire','superieur'));
ALTER TABLE buildings        ADD COLUMN category text NOT NULL CHECK (category IN ('primaire','secondaire','superieur'));
ALTER TABLE database_registry ADD COLUMN category text NOT NULL CHECK (category IN ('primaire','secondaire','superieur'));

CREATE FUNCTION enforce_category() RETURNS trigger AS $$
DECLARE c text;
BEGIN
    SELECT category INTO c FROM deployment;
    IF c IS NULL THEN RAISE EXCEPTION 'Control Plane non initialisé : exécuter cp.init_deployment(<catégorie>)'; END IF;
    IF NEW.category IS NULL THEN NEW.category := c;
    ELSIF NEW.category <> c THEN RAISE EXCEPTION 'Catégorie % refusée : ce Control Plane est celui de « % »', NEW.category, c; END IF;
    IF TG_TABLE_NAME = 'database_registry' THEN
        IF NEW.db_name_ref !~ ('^(cp|est|bld)_' || c || '(_|$)') THEN
            RAISE EXCEPTION 'Nom de base % refusé : il doit commencer par cp_%, est_% ou bld_%', NEW.db_name_ref, c, c, c;
        END IF;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql SET search_path = cp, public;
CREATE TRIGGER trg_est_category BEFORE INSERT OR UPDATE OF category ON establishments    FOR EACH ROW EXECUTE FUNCTION enforce_category();
CREATE TRIGGER trg_bld_category BEFORE INSERT OR UPDATE OF category ON buildings         FOR EACH ROW EXECUTE FUNCTION enforce_category();
CREATE TRIGGER trg_reg_category BEFORE INSERT OR UPDATE OF category, db_name_ref ON database_registry FOR EACH ROW EXECUTE FUNCTION enforce_category();

COMMIT;
