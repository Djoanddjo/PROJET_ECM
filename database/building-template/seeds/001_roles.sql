-- Rôles du bâtiment (tableau « Rôle / Périmètre / Responsabilités » du document)
SET search_path = bld, public;
INSERT INTO roles (code, name, is_system) VALUES
 ('BUILDING_ADMIN','Administrateur de bâtiment (un seul bâtiment : utilisateurs, paramètres, opérations selon permissions)',true),
 ('DIRECTOR','Directeur / direction (supervision ; visibilité multi-bâtiment uniquement si attribuée)',true),
 ('STAFF','Comptable / RH / enseignant / secrétaire (accès limité aux modules et dossiers autorisés)',true),
 ('STUDENT_GUARDIAN','Élève / parent (informations personnelles et dossiers liés uniquement)',true)
ON CONFLICT DO NOTHING;
