SET search_path = est, public;
INSERT INTO grading_policies (code,name,scale_max,pass_mark) VALUES ('CM-20','Barème camerounais sur 20',20,10) ON CONFLICT DO NOTHING;
INSERT INTO reporting_access_policies (report_type,max_concurrency) VALUES ('ENROLLMENT',4),('COLLECTIONS',4),('ATTENDANCE',4) ON CONFLICT DO NOTHING;
INSERT INTO data_governance_sheets (data_domain,owner,source_of_truth,copies,sync_rule,conflict_policy,retention,access_policy) VALUES
 ('identite_eleve','Établissement','establishment','{building}','Événement student.identity.updated via outbox','L''établissement prévaut','Durée de scolarité + 10 ans','Lecture bâtiment concerné'),
 ('dossier_inscription','Bâtiment','building','{}',NULL,NULL,'10 ans','Bâtiment seul') ON CONFLICT DO NOTHING;
