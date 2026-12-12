//! PDF : demande API → worker (en mémoire, stockage disque) → téléchargement contrôlé.
mod common;

use axum::http::{header, StatusCode};
use common::{Resp, TestEnv};
use ecm_documents::worker::process_tenant;
use serde_json::json;
use uuid::Uuid;

fn id_of(r: &Resp) -> String {
    r.json["data"]["id"].as_str().unwrap_or_else(|| panic!("pas d'id : {:?}", r.json)).to_owned()
}

fn contains(haystack: &[u8], needle: &str) -> bool {
    haystack.windows(needle.len()).any(|w| w == needle.as_bytes())
}

async fn run_worker(env: &TestEnv) -> usize {
    let (tid,): (Uuid,) = sqlx::query_as("SELECT id FROM tenants WHERE slug = 'alpha'").fetch_one(&env.control).await.unwrap();
    process_tenant(env.pool("alpha"), tid, "École alpha", env.store.as_ref(), 20).await.unwrap()
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn receipts_and_report_cards_are_generated_stored_and_access_controlled() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let acc = env.client("alpha", Some(&env.session("alpha", "accountant@alpha.cm").await));
    let year = ecm_core::time::today_local().format("%Y").to_string();

    // --- Données : classe, matières, période, 2 élèves, évaluations publiées ---
    let campus = id_of(&a.post("/api/v1/campuses", json!({ "name": "Principal" })).await);
    let yid = id_of(&a.post("/api/v1/academic-years", json!({ "label": "2026-2027", "starts_on": "2026-09-01", "ends_on": "2027-06-30" })).await);
    let class_id = id_of(&a.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": campus, "name": "5ème A", "level": "5ème", "capacity": 30 })).await);
    let term = id_of(&a.post("/api/v1/terms", json!({ "academic_year_id": yid, "name": "Trimestre 1", "starts_on": "2026-09-01", "ends_on": "2026-12-20" })).await);
    let mut cs = Vec::new();
    for (code, coef) in [("MATH", "3"), ("FRA", "2")] {
        let subj = id_of(&a.post("/api/v1/subjects", json!({ "code": code, "name": code, "coefficient": coef })).await);
        cs.push(id_of(&a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj, "weekly_hours": 4 })).await));
    }
    let mut enr = Vec::new();
    for (first, born) in [("Awa", "2014-03-02"), ("Paul", "2014-05-02")] {
        let s = id_of(&a.post("/api/v1/students", json!({ "first_name": first, "last_name": "Dupont", "birth_date": born })).await);
        enr.push(id_of(&a.post("/api/v1/enrollments", json!({ "student_id": s, "class_id": class_id })).await));
    }
    // Awa : 15 et 12 → (15×3 + 12×2)/5 = 13,80 ; Paul : 10 et 8 → 9,20.
    for (i, scores) in [("15", "10"), ("12", "8")].iter().enumerate() {
        let aid = id_of(&a.post("/api/v1/assessments", json!({ "class_subject_id": cs[i], "term_id": term, "title": "Devoir", "kind": "test", "max_score": "20", "weight": "1", "held_on": "2026-10-05" })).await);
        let put = a.put(&format!("/api/v1/assessments/{aid}/grades"), json!({ "grades": [{ "enrollment_id": enr[0], "score": scores.0 }, { "enrollment_id": enr[1], "score": scores.1 }] })).await;
        assert_eq!(put.status, StatusCode::OK, "{:?}", put.json);
        assert_eq!(a.post_empty(&format!("/api/v1/assessments/{aid}/publish")).await.status, StatusCode::OK);
    }

    // --- Reçu : demande (202) → pas téléchargeable → worker → PDF valide ---
    a.post("/api/v1/fee-structures", json!({ "academic_year_id": yid, "name": "Scolarité", "amount": "100000" })).await;
    let inv = acc.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr[0], "due_on": "2099-12-31" })).await.json["data"]["invoice"]["id"].as_str().unwrap().to_owned();
    let pay = id_of(&acc.post("/api/v1/payments", json!({ "invoice_id": inv, "amount": "100000", "method": "cash" })).await);

    let req = acc.post("/api/v1/documents/receipts", json!({ "payment_id": pay })).await;
    assert_eq!((req.status, req.json["data"]["status"].as_str()), (StatusCode::ACCEPTED, Some("pending")));
    let rdoc = id_of(&req);
    assert!(req.json["data"]["storage_key"].is_null(), "la clé de stockage n'est jamais exposée");
    assert_eq!(acc.get(&format!("/api/v1/documents/{rdoc}/download")).await.status, StatusCode::CONFLICT);
    assert_eq!(run_worker(&env).await, 1);

    let dl = acc.get(&format!("/api/v1/documents/{rdoc}/download")).await;
    assert_eq!(dl.status, StatusCode::OK);
    assert_eq!(dl.headers.get(header::CONTENT_TYPE).unwrap(), "application/pdf");
    assert!(dl.headers.get(header::CONTENT_DISPOSITION).unwrap().to_str().unwrap().contains("recu-REC-"));
    assert!(dl.body.starts_with(b"%PDF-1.4") && dl.body.ends_with(b"%%EOF\n"));
    assert!(contains(&dl.body, &format!("REC-{year}-00001")) && contains(&dl.body, "100 000 FCFA") && contains(&dl.body, "Awa Dupont"));
    // Redemander sans « regenerate » renvoie le document existant (200), sans nouveau rendu.
    let again = acc.post("/api/v1/documents/receipts", json!({ "payment_id": pay })).await;
    assert_eq!((again.status, id_of(&again)), (StatusCode::OK, rdoc.clone()));
    assert_eq!(run_worker(&env).await, 0);

    // Contrôle d'accès : enseignant refusé, autre établissement ne voit rien.
    let teacher = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    assert_eq!(teacher.get(&format!("/api/v1/documents/{rdoc}/download")).await.status, StatusCode::FORBIDDEN);
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    assert_eq!(b.get(&format!("/api/v1/documents/{rdoc}")).await.status, StatusCode::NOT_FOUND);

    // Paiement annulé → le reçu est invalidé (plus servi), puis régénéré « ANNULÉ ».
    assert_eq!(a.post(&format!("/api/v1/payments/{pay}/cancel"), json!({ "reason": "chèque rejeté" })).await.status, StatusCode::OK);
    assert_eq!(a.get(&format!("/api/v1/documents/{rdoc}")).await.json["data"]["status"], "pending");
    assert_eq!(acc.get(&format!("/api/v1/documents/{rdoc}/download")).await.status, StatusCode::CONFLICT, "ancien reçu non servi");
    assert_eq!(run_worker(&env).await, 1);
    assert!(contains(&acc.get(&format!("/api/v1/documents/{rdoc}/download")).await.body, "ANNUL\\311"));

    // --- Bulletins : réservés à la direction/administration ---
    assert_eq!(acc.post("/api/v1/documents/report-cards/class", json!({ "class_id": class_id, "term_id": term })).await.status, StatusCode::FORBIDDEN);
    let batch = a.post("/api/v1/documents/report-cards/class", json!({ "class_id": class_id, "term_id": term })).await;
    assert_eq!(batch.status, StatusCode::ACCEPTED, "{:?}", batch.json);
    assert_eq!(batch.json["data"].as_array().unwrap().len(), 2);
    assert_eq!(run_worker(&env).await, 2);
    let doc_awa = batch.json["data"].as_array().unwrap().iter().find(|d| d["enrollment_id"] == json!(enr[0])).unwrap()["id"].as_str().unwrap().to_owned();
    let bc = a.get(&format!("/api/v1/documents/{doc_awa}/download")).await;
    assert_eq!(bc.status, StatusCode::OK);
    assert!(contains(&bc.body, "BULLETIN DE NOTES") && contains(&bc.body, "Awa Dupont") && contains(&bc.body, "13,80") && contains(&bc.body, "Rang : 1 / 2"));
    assert!(contains(&bc.body, "MATH - MATH") && contains(&bc.body, "2026-2027"));
    let one = a.post("/api/v1/documents/report-cards", json!({ "enrollment_id": enr[1], "term_id": term })).await;
    assert_eq!(one.status, StatusCode::OK, "déjà généré par le lot");

    // Élève inscrit après la publication : aucune moyenne, donc pas de bulletin.
    let late = id_of(&a.post("/api/v1/students", json!({ "first_name": "Tardif", "last_name": "Zeta", "birth_date": "2014-01-01" })).await);
    let late_enr = id_of(&a.post("/api/v1/enrollments", json!({ "student_id": late, "class_id": class_id })).await);
    assert_eq!(a.post("/api/v1/documents/report-cards", json!({ "enrollment_id": late_enr, "term_id": term })).await.status, StatusCode::CONFLICT);

    // Stockage : toutes les clés sont sous le préfixe de l'établissement et les fichiers existent ; téléchargement des bulletins audité.
    let (tid,): (Uuid,) = sqlx::query_as("SELECT id FROM tenants WHERE slug = 'alpha'").fetch_one(&env.control).await.unwrap();
    let keys: Vec<(String,)> = sqlx::query_as("SELECT storage_key FROM documents WHERE storage_key IS NOT NULL").fetch_all(env.pool("alpha")).await.unwrap();
    assert_eq!(keys.len(), 3);
    for (k,) in &keys {
        assert!(k.starts_with(&format!("tenants/{tid}/")) && env.store.root().join(k).exists(), "{k}");
    }
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action = 'documents.document.download'").fetch_one(env.pool("alpha")).await.unwrap();
    assert_eq!(audited, 1);
    env.teardown().await;
}
