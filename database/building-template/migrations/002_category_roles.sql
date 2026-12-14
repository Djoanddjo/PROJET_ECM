-- =====================================================================
-- EduCloud CM — Base BÂTIMENT (template) — migration 002
-- Catégorie du bâtiment (cohérente avec educloud.category posée sur la base au provisionnement).
-- =====================================================================
BEGIN;
SET search_path = bld, public;
ALTER TABLE building_identity ADD COLUMN category text NOT NULL CHECK (category IN ('primaire','secondaire','superieur'));
CREATE FUNCTION check_db_category() RETURNS trigger AS $$
DECLARE c text := current_setting('educloud.category', true);
BEGIN
    IF c IS NOT NULL AND c <> '' AND NEW.category <> c THEN
        RAISE EXCEPTION 'Catégorie % refusée : cette base est celle de la catégorie %', NEW.category, c;
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_identity_category BEFORE INSERT OR UPDATE OF category ON building_identity FOR EACH ROW EXECUTE FUNCTION check_db_category();
COMMIT;
