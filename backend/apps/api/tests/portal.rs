//! Portail parent/élève : périmètre strict (enfants liés), notes publiées uniquement, finance réservée aux responsables.
mod common;

use axum::http::StatusCode;
use common::{Resp, TestEnv};
use ecm_documents::worker::process_tenant;
use serde_json::json;
use uuid::Uuid;

const FAMILY_PW: &str = "MotDePasseFamille2026";

fn id_of(r: &Resp) -> String {
    r.json["data"]["id"].as_str().unwrap_or_else(|| panic!("pas d'id : {:?}", r.json)).to_owned()
}

fn cookie_of(r: &Resp) -> String {
    r.headers.get("set-cookie").unwrap().to_str().unwrap().split(';').next().unwrap().to_owned()
}

fn contains(hay: &[u8], needle: &str) -> bool {
    hay.windows(needle.len()).any(|w| w == needle.as_bytes())
}

/// Première connexion d'un compte créé par l'administration : mot de passe temporaire → changement → session utilisable.
async fn activate(env: &TestEnv, email: &str, temp: &str) -> String {
    let login = env.login("alpha", email, temp).await;
    assert_eq!(login.status, StatusCode::OK, "{email} : {:?}", login.json);
    let cookie = cookie_of(&login);
    let r = env.client("alpha", Some(&cookie)).post("/api/v1/auth/change-password", json!({ "current_password": temp, "new_password": FAMILY_PW })).await;
    assert_eq!(r.status, StatusCode::NO_CONTENT);
    cookie
}

async fn run_worker(env: &TestEnv) -> usize {
    let (tid,): (Uuid,) = sqlx::query_as("SELECT id FROM tenants WHERE slug = 'alpha'").fetch_one(&env.control).await.unwrap();
    process_tenant(env.pool("alpha"), tid, "École alpha", env.store.as_ref(), 20).await.unwrap()
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn parents_and_students_see_only_their_own_published_data() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));

    // --- École : classe, 2 matières, période, 2 élèves, résultats publiés (+ une évaluation en brouillon) ---
    let campus = id_of(&a.post("/api/v1/campuses", json!({ "name": "Principal" })).await);
    let yid = id_of(&a.post("/api/v1/academic-years", json!({ "label": "2026-2027", "starts_on": "2026-09-01", "ends_on": "2027-06-30" })).await);
    let class_id = id_of(&a.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": campus, "name": "5ème A", "level": "5ème", "capacity": 30 })).await);
    let term = id_of(&a.post("/api/v1/terms", json!({ "academic_year_id": yid, "name": "Trimestre 1", "starts_on": "2026-09-01", "ends_on": "2026-12-20" })).await);
    let mut cs = Vec::new();
    for (code, coef) in [("MATH", "3"), ("FRA", "2")] {
        let subj = id_of(&a.post("/api/v1/subjects", json!({ "code": code, "name": code, "coefficient": coef })).await);
        cs.push(id_of(&a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj, "weekly_hours": 4 })).await));
    }
    let (mut stu, mut enr) = (Vec::new(), Vec::new());
    for (first, born) in [("Awa", "2014-03-02"), ("Paul", "2014-05-02")] {
        let s = id_of(&a.post("/api/v1/students", json!({ "first_name": first, "last_name": "Dupont", "birth_date": born })).await);
        enr.push(id_of(&a.post("/api/v1/enrollments", json!({ "student_id": s, "class_id": class_id })).await));
        stu.push(s);
    }
    for (i, scores) in [("15", "10"), ("12", "8")].iter().enumerate() {
        let aid = id_of(&a.post("/api/v1/assessments", json!({ "class_subject_id": cs[i], "term_id": term, "title": format!("Devoir {i}"), "kind": "test", "max_score": "20", "weight": "1", "held_on": "2026-10-05" })).await);
        a.put(&format!("/api/v1/assessments/{aid}/grades"), json!({ "grades": [{ "enrollment_id": enr[0], "score": scores.0 }, { "enrollment_id": enr[1], "score": scores.1 }] })).await;
        assert_eq!(a.post_empty(&format!("/api/v1/assessments/{aid}/publish")).await.status, StatusCode::OK);
    }
    let draft = id_of(&a.post("/api/v1/assessments", json!({ "class_subject_id": cs[0], "term_id": term, "title": "Brouillon secret", "kind": "quiz", "max_score": "20", "weight": "1", "held_on": "2026-11-05" })).await);
    a.put(&format!("/api/v1/assessments/{draft}/grades"), json!({ "grades": [{ "enrollment_id": enr[0], "score": "1" }, { "enrollment_id": enr[1], "score": "2" }] })).await;
    // Facture d'Awa : 100 000, payée 40 000.
    a.post("/api/v1/fee-structures", json!({ "academic_year_id": yid, "name": "Scolarité", "amount": "100000" })).await;
    let inv = a.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr[0], "due_on": "2099-12-31" })).await.json["data"]["invoice"]["id"].as_str().unwrap().to_owned();
    let pay = id_of(&a.post("/api/v1/payments", json!({ "invoice_id": inv, "amount": "40000", "method": "cash" })).await);

    // --- Responsables et comptes : Marie (mère d'Awa et Paul), Jean (père de Paul), Awa (élève) ---
    let sec = env.client("alpha", Some(&env.session("alpha", "secretary@alpha.cm").await));
    let marie = id_of(&sec.post("/api/v1/guardians", json!({ "first_name": "Marie", "last_name": "Dupont", "email": "Marie.Dupont@mail.cm", "phone": "+237 655 00 00 00" })).await);
    let jean = id_of(&a.post("/api/v1/guardians", json!({ "first_name": "Jean", "last_name": "Dupont", "email": "jean.dupont@mail.cm" })).await);
    let sans_mail = id_of(&a.post("/api/v1/guardians", json!({ "first_name": "Sans", "last_name": "Courriel" })).await);
    for (sid, gid, rel) in [(&stu[0], &marie, "mother"), (&stu[1], &marie, "mother"), (&stu[1], &jean, "father")] {
        assert_eq!(sec.post(&format!("/api/v1/students/{sid}/guardians"), json!({ "guardian_id": gid, "relationship": rel, "is_primary": true })).await.status, StatusCode::OK);
    }
    assert_eq!(a.get(&format!("/api/v1/students/{}/guardians", stu[1])).await.json["data"].as_array().unwrap().len(), 2);
    // Le secrétaire gère les fiches, mais la création d'accès exige aussi le droit « créer des comptes ».
    assert_eq!(sec.post_empty(&format!("/api/v1/guardians/{marie}/portal-account")).await.status, StatusCode::FORBIDDEN);
    assert_eq!(a.post_empty(&format!("/api/v1/guardians/{sans_mail}/portal-account")).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    let acc = a.post_empty(&format!("/api/v1/guardians/{marie}/portal-account")).await;
    assert_eq!(acc.status, StatusCode::CREATED, "{:?}", acc.json);
    assert_eq!(acc.headers.get("cache-control").unwrap(), "no-store");
    assert_eq!(a.post_empty(&format!("/api/v1/guardians/{marie}/portal-account")).await.status, StatusCode::CONFLICT);
    let temp_marie = acc.json["data"]["temporary_password"].as_str().unwrap().to_owned();
    let temp_jean = a.post_empty(&format!("/api/v1/guardians/{jean}/portal-account")).await.json["data"]["temporary_password"].as_str().unwrap().to_owned();
    let temp_awa = a.post(&format!("/api/v1/students/{}/portal-account", stu[0]), json!({ "email": "awa@mail.cm" })).await.json["data"]["temporary_password"].as_str().unwrap().to_owned();

    let m = env.client("alpha", Some(&activate(&env, "marie.dupont@mail.cm", &temp_marie).await));
    let j = env.client("alpha", Some(&activate(&env, "jean.dupont@mail.cm", &temp_jean).await));
    let s_awa = env.client("alpha", Some(&activate(&env, "awa@mail.cm", &temp_awa).await));

    // --- Périmètre : chacun ne voit que ses enfants ---
    let kids = m.get("/api/v1/portal/children").await;
    assert_eq!(kids.json["data"].as_array().unwrap().len(), 2);
    assert_eq!((kids.json["data"][0]["enrollment"]["class_name"].as_str(), kids.json["data"][0]["terms"].as_array().unwrap().len()), (Some("5ème A"), 1));
    assert_eq!(kids.json["data"][0]["relationship"], "mother");
    let jk = j.get("/api/v1/portal/children").await;
    assert_eq!((jk.json["data"].as_array().unwrap().len(), jk.json["data"][0]["first_name"].as_str()), (1, Some("Paul")));
    let sk = s_awa.get("/api/v1/portal/children").await;
    assert_eq!((sk.json["data"].as_array().unwrap().len(), sk.json["data"][0]["is_self"].as_bool(), sk.json["data"][0]["can_view_finance"].as_bool()), (1, Some(true), Some(false)));

    // --- Notes : publiées seulement, moyennes et rang identiques à ceux du bulletin ---
    let g = m.get(&format!("/api/v1/portal/children/{}/grades?term_id={term}", stu[0])).await;
    assert_eq!(g.status, StatusCode::OK, "{:?}", g.json);
    assert_eq!((g.json["data"]["overall"].as_str(), g.json["data"]["rank"].as_u64(), g.json["data"]["class_size"].as_u64()), (Some("13.80"), Some(1), Some(2)));
    let math = g.json["data"]["subjects"].as_array().unwrap().iter().find(|s| s["subject_code"] == "FRA").unwrap();
    assert_eq!(math["average"], "12.00");
    let math = g.json["data"]["subjects"].as_array().unwrap().iter().find(|s| s["subject_code"] == "MATH").unwrap();
    assert_eq!(math["assessments"].as_array().unwrap().len(), 1, "le brouillon n'est pas visible");
    assert!(!g.json.to_string().contains("Brouillon secret"));
    assert_eq!(j.get(&format!("/api/v1/portal/children/{}/grades?term_id={term}", stu[1])).await.json["data"]["overall"], "9.20");
    // Autres familles : introuvable (et non « interdit »).
    assert_eq!(j.get(&format!("/api/v1/portal/children/{}/grades?term_id={term}", stu[0])).await.status, StatusCode::NOT_FOUND);
    assert_eq!(s_awa.get(&format!("/api/v1/portal/children/{}/grades?term_id={term}", stu[1])).await.status, StatusCode::NOT_FOUND);
    assert_eq!(s_awa.get(&format!("/api/v1/portal/children/{}/grades?term_id={term}", stu[0])).await.status, StatusCode::OK);

    // --- Finance : réservée aux responsables, factures émises, paiements validés ---
    let fin = m.get(&format!("/api/v1/portal/children/{}/invoices", stu[0])).await;
    assert_eq!(fin.json["data"].as_array().unwrap().len(), 1);
    assert_eq!((fin.json["data"][0]["invoice"]["balance"].as_str(), fin.json["data"][0]["payments"].as_array().unwrap().len()), (Some("60000.00"), 1));
    assert_eq!(m.get(&format!("/api/v1/portal/children/{}/invoices", stu[1])).await.json["data"].as_array().unwrap().len(), 0);
    assert_eq!(s_awa.get(&format!("/api/v1/portal/children/{}/invoices", stu[0])).await.status, StatusCode::FORBIDDEN, "l'élève ne voit pas la facturation");
    assert_eq!(j.get(&format!("/api/v1/portal/children/{}/invoices", stu[0])).await.status, StatusCode::NOT_FOUND);

    // --- Documents : bulletin et reçu, téléchargement limité aux enfants liés ---
    let bc = m.post(&format!("/api/v1/portal/children/{}/report-cards", stu[0]), json!({ "term_id": term })).await;
    assert_eq!(bc.status, StatusCode::ACCEPTED, "{:?}", bc.json);
    let rc = m.post(&format!("/api/v1/portal/children/{}/receipts", stu[0]), json!({ "payment_id": pay })).await;
    assert_eq!(rc.status, StatusCode::ACCEPTED);
    assert_eq!(run_worker(&env).await, 2);
    let (bc_id, rc_id) = (id_of(&bc), id_of(&rc));
    let pdf = m.get(&format!("/api/v1/portal/documents/{bc_id}/download")).await;
    assert_eq!(pdf.status, StatusCode::OK);
    assert!(pdf.body.starts_with(b"%PDF-") && contains(&pdf.body, "Awa Dupont") && contains(&pdf.body, "13,80"));
    assert!(contains(&m.get(&format!("/api/v1/portal/documents/{rc_id}/download")).await.body, "REC-"));
    assert_eq!(j.get(&format!("/api/v1/portal/documents/{bc_id}/download")).await.status, StatusCode::NOT_FOUND, "bulletin d'une autre famille");
    assert_eq!(j.post(&format!("/api/v1/portal/children/{}/receipts", stu[1]), json!({ "payment_id": pay })).await.status, StatusCode::NOT_FOUND, "paiement d'un autre élève");
    // L'élève télécharge son propre bulletin (même document), pas les reçus.
    let own = s_awa.post(&format!("/api/v1/portal/children/{}/report-cards", stu[0]), json!({ "term_id": term })).await;
    assert_eq!((own.status, id_of(&own)), (StatusCode::OK, bc_id.clone()));
    assert_eq!(s_awa.get(&format!("/api/v1/portal/documents/{bc_id}/download")).await.status, StatusCode::OK);
    assert_eq!(s_awa.get(&format!("/api/v1/portal/documents/{rc_id}/download")).await.status, StatusCode::NOT_FOUND);
    assert_eq!(s_awa.post(&format!("/api/v1/portal/children/{}/receipts", stu[0]), json!({ "payment_id": pay })).await.status, StatusCode::FORBIDDEN);

    // --- Le portail n'ouvre rien côté personnel, et le personnel n'a pas de « portail » ---
    for uri in ["/api/v1/students", "/api/v1/invoices", "/api/v1/users", "/api/v1/guardians"] {
        assert_eq!(m.get(uri).await.status, StatusCode::FORBIDDEN, "{uri}");
    }
    let teacher = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    assert_eq!(teacher.get("/api/v1/portal/children").await.status, StatusCode::FORBIDDEN);
    assert_eq!(a.get("/api/v1/portal/children").await.json["data"].as_array().unwrap().len(), 0, "un administrateur n'a aucun élève lié");

    // --- Audit ---
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action LIKE 'guardians.%'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(audited >= 8, "{audited}");
    let dl: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action = 'documents.document.download'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(dl >= 2, "les téléchargements de bulletins par les familles sont audités : {dl}");
    env.teardown().await;
}
