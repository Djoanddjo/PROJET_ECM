INSERT INTO roles (code, name, is_system) VALUES
 ('school_admin','Administrateur établissement',TRUE),('director','Directeur',TRUE),
 ('accountant','Comptable',TRUE),('hr_manager','Responsable RH',TRUE),
 ('teacher','Enseignant',TRUE),('student','Élève',TRUE),
 ('parent','Parent',TRUE),('secretary','Secrétaire',TRUE)
ON CONFLICT DO NOTHING;
