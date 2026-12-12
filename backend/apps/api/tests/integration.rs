//! Tests d'intégration : `ECM_TEST_PG_URL=postgres://ecm:ecm_dev@localhost:5432/postgres \
//!   cargo test -p ecm-api --test integration -- --include-ignored --test-threads=4`
mod common;

use axum::http::{Method, StatusCode};
use common::{TestEnv, PASSWORD};
use futures_util::future::select_all;
use serde_json::{json, Value};

fn student(first: &str) -> Value {
    json!({ "first_name": first, "last_name": "Dupont", "birth_date": "2014-03-02" })
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn tenants_are_isolated() {
    let env = TestEnv::setup("development").await;
    let a = env.session("alpha", "admin@alpha.cm").await;
    let b = env.session("beta", "admin@beta.cm").await;
    let (ca, cb) = (env.client("alpha", Some(&a)), env.client("beta", Some(&b)));

    let created = ca.post("/api/v1/students", student("Jean")).await;
    assert_eq!(created.status, StatusCode::CREATED, "{:?}", created.json);
    let id = created.json["data"]["id"].as_str().unwrap().to_owned();

    // Beta ne voit rien d'alpha : ni en liste, ni par identifiant.
    assert_eq!(cb.get("/api/v1/students").await.json["meta"]["total"], 0);
    assert_eq!(cb.get(&format!("/api/v1/students/{id}")).await.status, StatusCode::NOT_FOUND);

    // Une session d'alpha n'ouvre aucun accès dans beta (les sessions vivent dans la base du tenant).
    let cross = env.client("beta", Some(&a)).get("/api/v1/auth/me").await;
    assert_eq!(cross.status, StatusCode::UNAUTHORIZED);

    // Bases physiquement distinctes.
    let pa = env.client("alpha", None).get("/api/v1/tenant/ping").await;
    let pb = env.client("beta", None).get("/api/v1/tenant/ping").await;
    assert_ne!(pa.json["data"]["database"], pb.json["data"]["database"]);
    let n = |slug: &str| {
        let pool = env.pool(slug).clone();
        async move { sqlx::query_scalar::<_, i64>("SELECT count(*) FROM students").fetch_one(&pool).await.unwrap() }
    };
    assert_eq!((n("alpha").await, n("beta").await), (1, 0));
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn unknown_or_suspended_tenant_is_refused() {
    let env = TestEnv::setup("development").await;
    let r = env.client("nope", None).get("/api/v1/tenant/ping").await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);
    assert_eq!(r.json["error"]["code"], "TENANT_UNAVAILABLE");

    sqlx::query("UPDATE tenants SET status = 'suspended' WHERE slug = 'beta'").execute(&env.control).await.unwrap();
    assert_eq!(env.client("beta", None).get("/api/v1/tenant/ping").await.status, StatusCode::NOT_FOUND);
    assert_eq!(env.client("alpha", None).get("/api/v1/tenant/ping").await.status, StatusCode::OK);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn production_ignores_tenant_header_and_uses_subdomain() {
    let env = TestEnv::setup("production").await;
    // L'en-tête de développement ne doit JAMAIS choisir la base en production.
    let r = env.client("alpha", None).get("/api/v1/tenant/ping").await;
    assert_eq!(r.status, StatusCode::NOT_FOUND);

    let ok = env.call(Method::GET, "/api/v1/tenant/ping", &[("host", "alpha.educloud.cm")], None).await;
    assert_eq!(ok.status, StatusCode::OK);
    assert_eq!(ok.json["data"]["tenant"], "alpha");

    let body = json!({ "email": "admin@alpha.cm", "password": PASSWORD });
    let login = env.call(Method::POST, "/api/v1/auth/login", &[("host", "alpha.educloud.cm")], Some(body)).await;
    assert_eq!(login.status, StatusCode::OK);
    let cookie = login.headers.get("set-cookie").unwrap().to_str().unwrap();
    assert!(cookie.contains("HttpOnly") && cookie.contains("Secure") && cookie.contains("SameSite=Lax"));
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn login_failures_look_identical_then_lock_the_account() {
    let env = TestEnv::setup("development").await;
    let unknown = env.login("alpha", "personne@alpha.cm", "mauvaisMotDePasse1").await;
    let wrong = env.login("alpha", "teacher@alpha.cm", "mauvaisMotDePasse1").await;
    assert_eq!((unknown.status, wrong.status), (StatusCode::UNAUTHORIZED, StatusCode::UNAUTHORIZED));
    assert_eq!(unknown.json["error"]["code"], wrong.json["error"]["code"]);
    assert_eq!(unknown.json["error"]["message"], wrong.json["error"]["message"]);

    for _ in 0..4 {
        assert_eq!(env.login("alpha", "teacher@alpha.cm", "mauvaisMotDePasse1").await.status, StatusCode::UNAUTHORIZED);
    }
    // 5 échecs cumulés : même le bon mot de passe est refusé.
    assert_eq!(env.login("alpha", "teacher@alpha.cm", PASSWORD).await.status, StatusCode::UNAUTHORIZED);
    let locked: bool = sqlx::query_scalar("SELECT locked_until > now() FROM users WHERE email = 'teacher@alpha.cm'")
        .fetch_one(env.pool("alpha"))
        .await
        .unwrap();
    assert!(locked);
    // Le verrou ne déborde pas sur un autre compte.
    assert_eq!(env.login("alpha", "admin@alpha.cm", PASSWORD).await.status, StatusCode::OK);

    let failures: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action = 'auth.login' AND outcome = 'failure'")
        .fetch_one(env.pool("alpha"))
        .await
        .unwrap();
    assert!(failures >= 7, "échecs audités : {failures}");
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn permissions_are_enforced_server_side() {
    let env = TestEnv::setup("development").await;
    let anon = env.client("alpha", None);
    assert_eq!(anon.get("/api/v1/students").await.status, StatusCode::UNAUTHORIZED);

    let teacher = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    assert_eq!(teacher.get("/api/v1/students").await.status, StatusCode::OK);
    let denied = teacher.post("/api/v1/students", student("Jean")).await;
    assert_eq!(denied.status, StatusCode::FORBIDDEN);
    assert_eq!(denied.json["error"]["code"], "FORBIDDEN");

    // Le comptable n'a aucune permission sur les élèves.
    let accountant = env.client("alpha", Some(&env.session("alpha", "accountant@alpha.cm").await));
    assert_eq!(accountant.get("/api/v1/students").await.status, StatusCode::FORBIDDEN);

    let secretary = env.client("alpha", Some(&env.session("alpha", "secretary@alpha.cm").await));
    assert_eq!(secretary.post("/api/v1/students", student("Awa")).await.status, StatusCode::CREATED);

    // /me expose les permissions effectives du comptable (matrice du document directeur).
    let me = accountant.get("/api/v1/auth/me").await;
    let perms: Vec<&str> = me.json["data"]["permissions"].as_array().unwrap().iter().map(|p| p.as_str().unwrap()).collect();
    assert!(perms.contains(&"finance.payment.create") && !perms.contains(&"students.student.read"));
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn logout_revokes_the_session() {
    let env = TestEnv::setup("development").await;
    let cookie = env.session("alpha", "admin@alpha.cm").await;
    let c = env.client("alpha", Some(&cookie));
    assert_eq!(c.get("/api/v1/auth/me").await.status, StatusCode::OK);
    assert_eq!(c.post_empty("/api/v1/auth/logout").await.status, StatusCode::NO_CONTENT);
    // Rejouer l'ancien cookie ne marche plus.
    assert_eq!(c.get("/api/v1/auth/me").await.status, StatusCode::UNAUTHORIZED);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn state_changing_requests_from_foreign_origins_are_refused() {
    let env = TestEnv::setup("development").await;
    let body = json!({ "email": "admin@alpha.cm", "password": PASSWORD });
    let evil = env
        .call(Method::POST, "/api/v1/auth/login", &[("x-tenant-slug", "alpha"), ("origin", "https://evil.example")], Some(body.clone()))
        .await;
    assert_eq!(evil.status, StatusCode::FORBIDDEN);
    let good = env
        .call(Method::POST, "/api/v1/auth/login", &[("x-tenant-slug", "alpha"), ("origin", "http://localhost:3000")], Some(body))
        .await;
    assert_eq!(good.status, StatusCode::OK);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn student_lifecycle_numbers_pagination_and_archive() {
    let env = TestEnv::setup("development").await;
    let admin = env.session("alpha", "admin@alpha.cm").await;
    let c = env.client("alpha", Some(&admin));
    let year = ecm_core::time::today_local().format("%Y").to_string();

    // Saisie invalide : 422 rattaché au champ, et aucun matricule consommé.
    let bad = c.post("/api/v1/students", json!({ "first_name": " ", "last_name": "X", "birth_date": "2014-03-02" })).await;
    assert_eq!(bad.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(bad.json["error"]["code"], "VALIDATION_ERROR");
    assert_eq!(bad.json["error"]["details"][0]["field"], "first_name");

    let s1 = c.post("/api/v1/students", student("Jean")).await;
    let s2 = c.post("/api/v1/students", student("Awa")).await;
    assert_eq!(s1.json["data"]["student_number"], format!("ECM-{year}-0001"));
    assert_eq!(s2.json["data"]["student_number"], format!("ECM-{year}-0002"));
    let id1 = s1.json["data"]["id"].as_str().unwrap().to_owned();

    let page = c.get("/api/v1/students?per_page=1").await;
    assert_eq!(page.json["meta"]["total"], 2);
    assert_eq!(page.json["meta"]["total_pages"], 2);
    assert_eq!(page.json["data"].as_array().unwrap().len(), 1);
    assert_eq!(c.get("/api/v1/students?q=awa").await.json["meta"]["total"], 1);
    assert_eq!(c.get("/api/v1/students?q=%25").await.json["meta"]["total"], 0, "% est littéral, pas un joker");

    // Cycle de vie : admis → diplômé est interdit ; admis → actif est autorisé.
    let st = |s: &str| json!({ "status": s });
    let url = format!("/api/v1/students/{id1}/status");
    assert_eq!(c.post(&url, st("graduated")).await.status, StatusCode::CONFLICT);
    let active = c.post(&url, st("active")).await;
    assert_eq!(active.status, StatusCode::OK);
    assert!(active.json["data"]["allowed_transitions"].as_array().unwrap().contains(&json!("transferred")));

    // Archivage : masqué par défaut, visible via filtre, lecture possible, modification interdite.
    assert_eq!(c.post(&url, st("archived")).await.status, StatusCode::OK);
    assert_eq!(c.get("/api/v1/students").await.json["meta"]["total"], 1);
    assert_eq!(c.get("/api/v1/students?status=archived").await.json["meta"]["total"], 1);
    assert_eq!(c.get(&format!("/api/v1/students/{id1}")).await.status, StatusCode::OK);
    assert_eq!(c.patch(&format!("/api/v1/students/{id1}"), json!({ "first_name": "Paul" })).await.status, StatusCode::CONFLICT);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn sensitive_actions_are_audited_in_the_right_tenant() {
    let env = TestEnv::setup("development").await;
    let admin = env.session("alpha", "admin@alpha.cm").await;
    let r = env.client("alpha", Some(&admin)).post("/api/v1/students", student("Jean")).await;
    assert_eq!(r.status, StatusCode::CREATED);

    let q = "SELECT count(*) FROM audit_logs WHERE action = 'students.student.create' AND actor_id IS NOT NULL AND request_id IS NOT NULL";
    let in_alpha: i64 = sqlx::query_scalar(q).fetch_one(env.pool("alpha")).await.unwrap();
    let in_beta: i64 = sqlx::query_scalar(q).fetch_one(env.pool("beta")).await.unwrap();
    assert_eq!((in_alpha, in_beta), (1, 0));
    env.teardown().await;
}

async fn setup_school(c: &common::Client<'_>) -> (String, String, String) {
    let campus = c.post("/api/v1/campuses", json!({ "name": "Campus principal" })).await;
    assert_eq!(campus.status, StatusCode::CREATED, "{:?}", campus.json);
    let year = c.post("/api/v1/academic-years", json!({ "label": "2026-2027", "starts_on": "2026-09-01", "ends_on": "2027-06-30" })).await;
    assert_eq!(year.status, StatusCode::CREATED, "{:?}", year.json);
    let (cid, yid) = (campus.json["data"]["id"].as_str().unwrap().to_owned(), year.json["data"]["id"].as_str().unwrap().to_owned());
    let class = c.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "6ème A", "level": "6ème", "capacity": 1 })).await;
    assert_eq!(class.status, StatusCode::CREATED, "{:?}", class.json);
    (yid, cid, class.json["data"]["id"].as_str().unwrap().to_owned())
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn enrollment_rules_capacity_uniqueness_and_activation() {
    let env = TestEnv::setup("development").await;
    let admin = env.session("alpha", "admin@alpha.cm").await;
    let c = env.client("alpha", Some(&admin));
    let (yid, cid, class_id) = setup_school(&c).await;
    let class2 = c.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "6ème B", "level": "6ème", "capacity": 30 })).await;
    let class2_id = class2.json["data"]["id"].as_str().unwrap().to_owned();

    // Doublon de nom de classe dans le même campus et la même année : conflit.
    let dup = c.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "6ème A", "level": "6ème", "capacity": 10 })).await;
    assert_eq!(dup.status, StatusCode::CONFLICT);

    let s1 = c.post("/api/v1/students", student("Jean")).await.json["data"]["id"].as_str().unwrap().to_owned();
    let s2 = c.post("/api/v1/students", student("Awa")).await.json["data"]["id"].as_str().unwrap().to_owned();

    // 1re inscription : OK, et l'élève admis devient actif.
    let e1 = c.post("/api/v1/enrollments", json!({ "student_id": s1, "class_id": class_id })).await;
    assert_eq!(e1.status, StatusCode::CREATED, "{:?}", e1.json);
    assert_eq!(c.get(&format!("/api/v1/students/{s1}")).await.json["data"]["status"], "active");

    // Classe pleine (capacité 1) ; l'élève déjà inscrit ne peut pas l'être ailleurs la même année.
    assert_eq!(c.post("/api/v1/enrollments", json!({ "student_id": s2, "class_id": class_id })).await.status, StatusCode::CONFLICT);
    assert_eq!(c.post("/api/v1/enrollments", json!({ "student_id": s1, "class_id": class2_id })).await.status, StatusCode::CONFLICT);

    let classes = c.get(&format!("/api/v1/classes?academic_year_id={yid}")).await;
    let a = classes.json["data"].as_array().unwrap().iter().find(|k| k["name"] == "6ème A").unwrap();
    assert_eq!((a["capacity"].as_i64(), a["enrolled_count"].as_i64()), (Some(1), Some(1)));

    // Retrait : libère la place ; un second retrait est refusé.
    let eid = e1.json["data"]["id"].as_str().unwrap();
    assert_eq!(c.post_empty(&format!("/api/v1/enrollments/{eid}/withdraw")).await.status, StatusCode::OK);
    assert_eq!(c.post_empty(&format!("/api/v1/enrollments/{eid}/withdraw")).await.status, StatusCode::CONFLICT);
    assert_eq!(c.post("/api/v1/enrollments", json!({ "student_id": s2, "class_id": class_id })).await.status, StatusCode::CREATED);

    // Liste : filtre obligatoire ; seule l'inscription active apparaît dans l'effectif.
    assert_eq!(c.get("/api/v1/enrollments").await.status, StatusCode::UNPROCESSABLE_ENTITY);
    let roster = c.get(&format!("/api/v1/enrollments?class_id={class_id}")).await;
    assert_eq!(roster.json["data"].as_array().unwrap().len(), 1);
    assert_eq!(roster.json["data"][0]["student_number"].as_str().unwrap().len(), 13);

    // Un élève archivé ne peut pas être inscrit.
    let s3 = c.post("/api/v1/students", student("Paul")).await.json["data"]["id"].as_str().unwrap().to_owned();
    c.post(&format!("/api/v1/students/{s3}/status"), json!({ "status": "archived" })).await;
    assert_eq!(c.post("/api/v1/enrollments", json!({ "student_id": s3, "class_id": class2_id })).await.status, StatusCode::CONFLICT);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn concurrent_enrollments_never_exceed_capacity() {
    let env = TestEnv::setup("development").await;
    let admin = env.session("alpha", "admin@alpha.cm").await;
    let c = env.client("alpha", Some(&admin));
    let (_, _, class_id) = setup_school(&c).await; // capacité 1
    let mut ids = Vec::new();
    for n in ["Un", "Deux", "Trois", "Quatre"] {
        ids.push(c.post("/api/v1/students", student(n)).await.json["data"]["id"].as_str().unwrap().to_owned());
    }
    let results = futures_join(&c, &class_id, &ids).await;
    assert_eq!(results.iter().filter(|s| **s == StatusCode::CREATED).count(), 1, "{results:?}");
    let n: i64 = sqlx::query_scalar("SELECT count(*) FROM enrollments WHERE status = 'active'").fetch_one(env.pool("alpha")).await.unwrap();
    assert_eq!(n, 1);
    env.teardown().await;
}

async fn futures_join(c: &common::Client<'_>, class_id: &str, students: &[String]) -> Vec<StatusCode> {
    let calls = students.iter().map(|s| c.post("/api/v1/enrollments", json!({ "student_id": s, "class_id": class_id })));
    let mut out = Vec::new();
    // Lancement simultané sans dépendance supplémentaire : on interroge tous les futurs ensemble.
    let mut pending: Vec<_> = calls.map(Box::pin).collect();
    while !pending.is_empty() {
        let (res, _, rest) = select_all(pending).await;
        out.push(res.status);
        pending = rest;
    }
    out
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn academic_data_is_isolated_and_permissions_apply() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    let (yid, _, class_id) = setup_school(&a).await;

    // Beta ne voit ni classes, ni années, et ne peut pas inscrire un élève d'alpha.
    assert_eq!(b.get("/api/v1/classes").await.json["data"].as_array().unwrap().len(), 0);
    assert_eq!(b.get("/api/v1/academic-years").await.json["data"].as_array().unwrap().len(), 0);
    assert_eq!(b.get(&format!("/api/v1/classes/{class_id}")).await.status, StatusCode::NOT_FOUND);
    let sid = a.post("/api/v1/students", student("Jean")).await.json["data"]["id"].as_str().unwrap().to_owned();
    assert_eq!(b.post("/api/v1/enrollments", json!({ "student_id": sid, "class_id": class_id })).await.status, StatusCode::NOT_FOUND);

    // Enseignant : lecture seule ; secrétaire : peut inscrire mais pas créer de classe.
    let teacher = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    assert_eq!(teacher.get("/api/v1/classes").await.status, StatusCode::OK);
    assert_eq!(teacher.post("/api/v1/campuses", json!({ "name": "X" })).await.status, StatusCode::FORBIDDEN);
    let secretary = env.client("alpha", Some(&env.session("alpha", "secretary@alpha.cm").await));
    assert_eq!(secretary.post("/api/v1/enrollments", json!({ "student_id": sid, "class_id": class_id })).await.status, StatusCode::CREATED);
    assert_eq!(secretary.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": yid, "name": "Z", "level": "Z", "capacity": 5 })).await.status, StatusCode::FORBIDDEN);

    // Une seule année courante ; matière à coefficient décimal exact.
    let y2 = a.post("/api/v1/academic-years", json!({ "label": "2027-2028", "starts_on": "2027-09-01", "ends_on": "2028-06-30" })).await;
    let y2id = y2.json["data"]["id"].as_str().unwrap();
    assert_eq!(a.post_empty(&format!("/api/v1/academic-years/{yid}/set-current")).await.status, StatusCode::OK);
    assert_eq!(a.post_empty(&format!("/api/v1/academic-years/{y2id}/set-current")).await.status, StatusCode::OK);
    let years = a.get("/api/v1/academic-years").await;
    assert_eq!(years.json["data"].as_array().unwrap().iter().filter(|y| y["is_current"] == true).count(), 1);
    let bad_label = a.post("/api/v1/academic-years", json!({ "label": "2026-2028", "starts_on": "2026-09-01", "ends_on": "2027-06-30" })).await;
    assert_eq!(bad_label.status, StatusCode::UNPROCESSABLE_ENTITY);

    let subj = a.post("/api/v1/subjects", json!({ "code": "math", "name": "Mathématiques", "coefficient": "2.50" })).await;
    assert_eq!(subj.status, StatusCode::CREATED, "{:?}", subj.json);
    assert_eq!(subj.json["data"]["code"], "MATH");
    assert_eq!(subj.json["data"]["coefficient"], "2.50");
    assert_eq!(a.post("/api/v1/subjects", json!({ "code": "X1", "name": "x", "coefficient": "0" })).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn teachers_and_class_subject_assignments() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    let (_, _, class_id) = setup_school(&a).await;
    let subj = a.post("/api/v1/subjects", json!({ "code": "MATH", "name": "Mathématiques", "coefficient": "3" })).await.json["data"]["id"].as_str().unwrap().to_owned();
    let subj2 = a.post("/api/v1/subjects", json!({ "code": "FRA", "name": "Français", "coefficient": "3" })).await.json["data"]["id"].as_str().unwrap().to_owned();

    // Enseignants : validation, unicité de l'e-mail (insensible à la casse), recherche.
    let bad = a.post("/api/v1/teachers", json!({ "first_name": "Awa", "last_name": "Mbarga", "email": "pas-un-email" })).await;
    assert_eq!(bad.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(bad.json["error"]["details"][0]["field"], "email");
    let t1 = a.post("/api/v1/teachers", json!({ "first_name": "Awa", "last_name": "Mbarga", "email": "Awa@Ecole.cm", "phone": "+237 655 00 00 00" })).await;
    assert_eq!(t1.status, StatusCode::CREATED, "{:?}", t1.json);
    assert_eq!(t1.json["data"]["email"], "awa@ecole.cm");
    let t1_id = t1.json["data"]["id"].as_str().unwrap().to_owned();
    assert_eq!(a.post("/api/v1/teachers", json!({ "first_name": "Autre", "last_name": "X", "email": "AWA@ecole.cm" })).await.status, StatusCode::CONFLICT);
    let t2_id = a.post("/api/v1/teachers", json!({ "first_name": "Paul", "last_name": "Essomba" })).await.json["data"]["id"].as_str().unwrap().to_owned();
    assert_eq!(a.get("/api/v1/teachers?q=essomba").await.json["data"].as_array().unwrap().len(), 1);

    // Affectation : enseignant optionnel, doublon matière/classe refusé, enseignant inconnu refusé.
    let asg = a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj, "teacher_id": t1_id, "weekly_hours": 5 })).await;
    assert_eq!(asg.status, StatusCode::CREATED, "{:?}", asg.json);
    assert_eq!(asg.json["data"]["teacher_name"], "Awa Mbarga");
    assert_eq!(asg.json["data"]["coefficient"], "3.00");
    let asg_id = asg.json["data"]["id"].as_str().unwrap().to_owned();
    assert_eq!(a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj, "weekly_hours": 2 })).await.status, StatusCode::CONFLICT);
    let ghost = a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj2, "teacher_id": "00000000-0000-0000-0000-000000000000", "weekly_hours": 2 })).await;
    assert_eq!(ghost.status, StatusCode::NOT_FOUND);
    assert_eq!(a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj2, "weekly_hours": 41 })).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    let no_teacher = a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": subj2, "weekly_hours": 4 })).await;
    assert_eq!(no_teacher.status, StatusCode::CREATED);
    assert!(no_teacher.json["data"]["teacher_id"].is_null());

    // Un enseignant désactivé ne reçoit plus d'affectation ; l'existante est conservée.
    assert_eq!(a.patch(&format!("/api/v1/teachers/{t2_id}"), json!({ "is_active": false })).await.status, StatusCode::OK);
    let nid = no_teacher.json["data"]["id"].as_str().unwrap();
    assert_eq!(a.patch(&format!("/api/v1/class-subjects/{nid}"), json!({ "teacher_id": t2_id })).await.status, StatusCode::CONFLICT);
    assert_eq!(a.get("/api/v1/teachers").await.json["data"].as_array().unwrap().len(), 1, "inactifs masqués par défaut");
    assert_eq!(a.get("/api/v1/teachers?include_inactive=true").await.json["data"].as_array().unwrap().len(), 2);

    // Changement puis retrait d'enseignant, filtre obligatoire, par enseignant.
    let upd = a.patch(&format!("/api/v1/class-subjects/{asg_id}"), json!({ "clear_teacher": true, "weekly_hours": 6 })).await;
    assert!(upd.json["data"]["teacher_id"].is_null() && upd.json["data"]["weekly_hours"] == 6);
    assert_eq!(a.patch(&format!("/api/v1/class-subjects/{asg_id}"), json!({ "teacher_id": t1_id })).await.status, StatusCode::OK);
    assert_eq!(a.get("/api/v1/class-subjects").await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(a.get(&format!("/api/v1/class-subjects?teacher_id={t1_id}")).await.json["data"].as_array().unwrap().len(), 1);

    // Permissions : l'enseignant lit mais ne gère rien ; isolation entre tenants.
    let teacher = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    assert_eq!(teacher.get(&format!("/api/v1/class-subjects?class_id={class_id}")).await.status, StatusCode::OK);
    assert_eq!(teacher.get("/api/v1/teachers").await.status, StatusCode::OK);
    assert_eq!(teacher.post("/api/v1/teachers", json!({ "first_name": "X", "last_name": "Y" })).await.status, StatusCode::FORBIDDEN);
    assert_eq!(teacher.patch(&format!("/api/v1/class-subjects/{asg_id}"), json!({ "weekly_hours": 1 })).await.status, StatusCode::FORBIDDEN);
    assert_eq!(b.get("/api/v1/teachers").await.json["data"].as_array().unwrap().len(), 0);
    assert_eq!(b.get(&format!("/api/v1/teachers/{t1_id}")).await.status, StatusCode::NOT_FOUND);
    assert_eq!(b.get(&format!("/api/v1/class-subjects?class_id={class_id}")).await.json["data"].as_array().unwrap().len(), 0);

    // Suppression d'affectation (204) puis introuvable ; audit écrit.
    assert_eq!(a.delete(&format!("/api/v1/class-subjects/{asg_id}")).await.status, StatusCode::NO_CONTENT);
    assert_eq!(a.delete(&format!("/api/v1/class-subjects/{asg_id}")).await.status, StatusCode::NOT_FOUND);
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action LIKE 'academic.assignment.%'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(audited >= 5, "{audited}");
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn assessments_grades_publication_and_weighted_averages() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let (yid, cid, _) = setup_school(&a).await;
    let id_of = |r: &common::Resp| r.json["data"]["id"].as_str().unwrap().to_owned();

    let class_id = id_of(&a.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "5ème A", "level": "5ème", "capacity": 30 })).await);
    let math = id_of(&a.post("/api/v1/subjects", json!({ "code": "MATH", "name": "Mathématiques", "coefficient": "3" })).await);
    let fra = id_of(&a.post("/api/v1/subjects", json!({ "code": "FRA", "name": "Français", "coefficient": "2" })).await);

    // L'enseignant est lié à son compte de connexion, puis affecté à MATH uniquement.
    let teacher_id = id_of(&a.post("/api/v1/teachers", json!({ "first_name": "Awa", "last_name": "Mbarga" })).await);
    let user_id: uuid::Uuid = sqlx::query_scalar("SELECT id FROM users WHERE email = 'teacher@alpha.cm'").fetch_one(env.pool("alpha")).await.unwrap();
    assert_eq!(a.patch(&format!("/api/v1/teachers/{teacher_id}"), json!({ "user_id": user_id })).await.status, StatusCode::OK);
    let cs_math = id_of(&a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": math, "teacher_id": teacher_id, "weekly_hours": 4 })).await);
    let cs_fra = id_of(&a.post("/api/v1/class-subjects", json!({ "class_id": class_id, "subject_id": fra, "weekly_hours": 4 })).await);
    let term = id_of(&a.post("/api/v1/terms", json!({ "academic_year_id": yid, "name": "Trimestre 1", "starts_on": "2026-09-01", "ends_on": "2026-12-20" })).await);

    let s_a = id_of(&a.post("/api/v1/students", json!({ "first_name": "Awa", "last_name": "Dupont", "birth_date": "2014-03-02" })).await);
    let s_b = id_of(&a.post("/api/v1/students", json!({ "first_name": "Paul", "last_name": "Dupont", "birth_date": "2014-05-02" })).await);
    let e_a = id_of(&a.post("/api/v1/enrollments", json!({ "student_id": s_a, "class_id": class_id })).await);
    let e_b = id_of(&a.post("/api/v1/enrollments", json!({ "student_id": s_b, "class_id": class_id })).await);

    // L'enseignant crée ses évaluations, mais pas celles d'une matière qui n'est pas la sienne.
    let t = env.client("alpha", Some(&env.session("alpha", "teacher@alpha.cm").await));
    let mk = |cs: &str, title: &str, max: &str, w: &str| json!({ "class_subject_id": cs, "term_id": term, "title": title, "kind": "test", "max_score": max, "weight": w, "held_on": "2026-10-05" });
    let a1 = id_of(&t.post("/api/v1/assessments", mk(&cs_math, "Devoir 1", "20", "1")).await);
    let a2 = id_of(&t.post("/api/v1/assessments", mk(&cs_math, "Devoir 2", "10", "2")).await);
    assert_eq!(t.post("/api/v1/assessments", mk(&cs_fra, "Dictée", "20", "1")).await.status, StatusCode::FORBIDDEN);

    // Validation des notes : hors barème, absent + note, inscription inconnue.
    let put = |id: &str, rows: Value| { let url = format!("/api/v1/assessments/{id}/grades"); let t = &t; async move { t.put(&url, json!({ "grades": rows })).await } };
    assert_eq!(put(&a1, json!([{ "enrollment_id": e_a, "score": "21" }])).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(put(&a1, json!([{ "enrollment_id": e_a, "score": "5", "absent": true }])).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(put(&a1, json!([{ "enrollment_id": "00000000-0000-0000-0000-000000000000", "score": "5" }])).await.status, StatusCode::UNPROCESSABLE_ENTITY);

    // Devoir 1 : A = 15, B absent → publiable. Une fois publié, les notes sont verrouillées.
    assert_eq!(put(&a1, json!([{ "enrollment_id": e_a, "score": "15" }])).await.status, StatusCode::OK);
    assert_eq!(t.post_empty(&format!("/api/v1/assessments/{a1}/publish")).await.status, StatusCode::CONFLICT, "B sans note ni absence");
    assert_eq!(put(&a1, json!([{ "enrollment_id": e_b, "absent": true }])).await.status, StatusCode::OK);
    assert_eq!(t.post_empty(&format!("/api/v1/assessments/{a1}/publish")).await.status, StatusCode::OK);
    assert_eq!(put(&a1, json!([{ "enrollment_id": e_a, "score": "16" }])).await.status, StatusCode::CONFLICT);

    // Devoir 2 (/10, poids 2) : A = 8, B = 6.
    assert_eq!(put(&a2, json!([{ "enrollment_id": e_a, "score": "8" }, { "enrollment_id": e_b, "score": "6" }])).await.status, StatusCode::OK);
    assert_eq!(t.post_empty(&format!("/api/v1/assessments/{a2}/publish")).await.status, StatusCode::OK);

    // Français (matière sans enseignant) : saisie par l'administrateur.
    let a3 = id_of(&a.post("/api/v1/assessments", mk(&cs_fra, "Dictée", "20", "1")).await);
    assert_eq!(a.put(&format!("/api/v1/assessments/{a3}/grades"), json!({ "grades": [{ "enrollment_id": e_a, "score": "12" }, { "enrollment_id": e_b, "score": "10" }] })).await.status, StatusCode::OK);
    assert_eq!(a.post_empty(&format!("/api/v1/assessments/{a3}/publish")).await.status, StatusCode::OK);

    // Moyennes : A maths (15 + 16×2)/3 = 15,67 ; général (15,67×3 + 12×2)/5 = 14,20. B : maths 12,00 (absence exclue), général 11,20.
    let avg = a.get(&format!("/api/v1/classes/{class_id}/averages?term_id={term}")).await;
    assert_eq!(avg.status, StatusCode::OK, "{:?}", avg.json);
    let rows = avg.json["data"].as_array().unwrap();
    assert_eq!((rows[0]["student_name"].as_str(), rows[0]["rank"].as_u64(), rows[0]["overall"].as_str()), (Some("Awa Dupont"), Some(1), Some("14.20")));
    assert_eq!(rows[0]["subjects"][1]["average"], "15.67");
    assert_eq!((rows[1]["rank"].as_u64(), rows[1]["overall"].as_str(), rows[1]["subjects"][1]["average"].as_str()), (Some(2), Some("11.20"), Some("12.00")));

    // L'enseignant ne voit que ses évaluations et ne consulte pas les moyennes de classe.
    assert_eq!(t.get("/api/v1/assessments").await.json["data"].as_array().unwrap().len(), 2);
    assert_eq!(t.get(&format!("/api/v1/assessments/{a3}")).await.status, StatusCode::FORBIDDEN);
    assert_eq!(t.get(&format!("/api/v1/classes/{class_id}/averages?term_id={term}")).await.status, StatusCode::FORBIDDEN);

    // Dépublier réouvre la saisie et retire l'évaluation des moyennes ; tout est audité.
    assert_eq!(t.post_empty(&format!("/api/v1/assessments/{a2}/unpublish")).await.status, StatusCode::OK);
    assert_eq!(put(&a2, json!([{ "enrollment_id": e_a, "score": "9" }])).await.status, StatusCode::OK);
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action LIKE 'assessments.%'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(audited >= 8, "{audited}");

    // Isolation : beta ne voit rien.
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    assert_eq!(b.get("/api/v1/assessments").await.json["data"].as_array().unwrap().len(), 0);
    assert_eq!(b.get(&format!("/api/v1/assessments/{a1}")).await.status, StatusCode::NOT_FOUND);
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn finance_invoices_payments_receipts_and_guards() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let acc = env.client("alpha", Some(&env.session("alpha", "accountant@alpha.cm").await));
    let (yid, cid, _) = setup_school(&a).await;
    let id_of = |r: &common::Resp| r.json["data"]["id"].as_str().unwrap().to_owned();
    let year = ecm_core::time::today_local().format("%Y").to_string();

    let class_id = id_of(&a.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "5ème A", "level": "5ème", "capacity": 30 })).await);
    let sid = id_of(&a.post("/api/v1/students", json!({ "first_name": "Awa", "last_name": "Dupont", "birth_date": "2014-03-02" })).await);
    let enr = id_of(&a.post("/api/v1/enrollments", json!({ "student_id": sid, "class_id": class_id })).await);

    // Frais : gérés par l'administrateur ; le comptable les lit seulement.
    let fee = |name: &str, level: Option<&str>, amount: &str| json!({ "academic_year_id": yid, "name": name, "level": level, "amount": amount });
    assert_eq!(acc.post("/api/v1/fee-structures", fee("Scolarité", Some("5ème"), "150000")).await.status, StatusCode::FORBIDDEN);
    assert_eq!(a.post("/api/v1/fee-structures", fee("Scolarité", Some("5ème"), "150000")).await.status, StatusCode::CREATED);
    assert_eq!(a.post("/api/v1/fee-structures", fee("Inscription", None, "25000")).await.status, StatusCode::CREATED);
    assert_eq!(a.post("/api/v1/fee-structures", fee("Uniforme 6ème", Some("6ème"), "30000")).await.status, StatusCode::CREATED);
    assert_eq!(a.post("/api/v1/fee-structures", fee("Négatif", None, "-1")).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(acc.get("/api/v1/fee-structures").await.json["data"].as_array().unwrap().len(), 3);

    // Facture : seuls les frais applicables (année + niveau) → 150000 + 25000 ; une seule facture par inscription.
    let due = "2099-12-31";
    let inv = acc.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr, "due_on": due })).await;
    assert_eq!(inv.status, StatusCode::CREATED, "{:?}", inv.json);
    let invoice_id = inv.json["data"]["invoice"]["id"].as_str().unwrap().to_owned();
    assert_eq!(inv.json["data"]["invoice"]["number"], format!("INV-{year}-00001"));
    assert_eq!(inv.json["data"]["invoice"]["total"], "175000.00");
    assert_eq!(inv.json["data"]["lines"].as_array().unwrap().len(), 2);
    assert_eq!(acc.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr, "due_on": due })).await.status, StatusCode::CONFLICT);
    assert_eq!(acc.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr, "due_on": "2000-01-01" })).await.status, StatusCode::UNPROCESSABLE_ENTITY);

    // Paiements : partiel, dépassement refusé, rejeu idempotent, solde exact.
    let pay = |amount: &str, rid: Option<&str>| json!({ "invoice_id": invoice_id, "amount": amount, "method": "cash", "client_request_id": rid });
    let rid1 = "11111111-1111-1111-1111-111111111111";
    let p1 = acc.post("/api/v1/payments", pay("100000", Some(rid1))).await;
    assert_eq!(p1.status, StatusCode::CREATED, "{:?}", p1.json);
    assert_eq!(p1.json["data"]["receipt_number"], format!("REC-{year}-00001"));
    let replay = acc.post("/api/v1/payments", pay("100000", Some(rid1))).await;
    assert_eq!((replay.status, replay.json["data"]["id"].clone()), (StatusCode::OK, p1.json["data"]["id"].clone()));
    assert_eq!(acc.post("/api/v1/payments", pay("75000.01", None)).await.status, StatusCode::CONFLICT, "dépasse le solde");
    assert_eq!(acc.post("/api/v1/payments", pay("0", None)).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    let detail = acc.get(&format!("/api/v1/invoices/{invoice_id}")).await;
    assert_eq!((detail.json["data"]["invoice"]["payment_status"].as_str(), detail.json["data"]["invoice"]["balance"].as_str()), (Some("partial"), Some("75000.00")));
    let p2 = acc.post("/api/v1/payments", json!({ "invoice_id": invoice_id, "amount": "75000", "method": "mobile_money", "reference": "OM-123" })).await;
    assert_eq!(p2.status, StatusCode::CREATED);
    assert_eq!(p2.json["data"]["receipt_number"], format!("REC-{year}-00002"));
    assert_eq!(acc.post("/api/v1/payments", pay("1", None)).await.status, StatusCode::CONFLICT, "facture soldée");
    assert_eq!(acc.get("/api/v1/invoices?payment_status=paid").await.json["meta"]["total"], 1);
    assert_eq!(acc.get("/api/v1/invoices?payment_status=bogus").await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(acc.get("/api/v1/invoices?q=dupont").await.json["meta"]["total"], 1);

    // Reçu.
    let p2_id = p2.json["data"]["id"].as_str().unwrap().to_owned();
    let rc = acc.get(&format!("/api/v1/payments/{p2_id}/receipt")).await;
    assert_eq!((rc.json["data"]["invoice_number"].as_str(), rc.json["data"]["student_name"].as_str()), (Some(format!("INV-{year}-00001").as_str()), Some("Awa Dupont")));

    // Annulations : le comptable ne peut pas ; l'administrateur oui (motif obligatoire), le solde est restitué.
    let cancel = |id: &str| format!("/api/v1/payments/{id}/cancel");
    assert_eq!(acc.post(&cancel(&p2_id), json!({ "reason": "erreur de saisie" })).await.status, StatusCode::FORBIDDEN);
    assert_eq!(a.post(&cancel(&p2_id), json!({ "reason": "x" })).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(a.post(&cancel(&p2_id), json!({ "reason": "erreur de saisie" })).await.status, StatusCode::OK);
    assert_eq!(a.post(&cancel(&p2_id), json!({ "reason": "erreur de saisie" })).await.status, StatusCode::CONFLICT);
    let after = a.get(&format!("/api/v1/invoices/{invoice_id}")).await;
    assert_eq!((after.json["data"]["invoice"]["payment_status"].as_str(), after.json["data"]["invoice"]["balance"].as_str()), (Some("partial"), Some("75000.00")));

    // Facture : annulation refusée tant qu'un paiement validé existe ; puis possible, et plus d'encaissement.
    let cancel_inv = format!("/api/v1/invoices/{invoice_id}/cancel");
    assert_eq!(a.post(&cancel_inv, json!({ "reason": "doublon" })).await.status, StatusCode::CONFLICT);
    assert_eq!(a.post(&cancel(p1.json["data"]["id"].as_str().unwrap()), json!({ "reason": "chèque rejeté" })).await.status, StatusCode::OK);
    assert_eq!(a.post(&cancel_inv, json!({ "reason": "doublon" })).await.status, StatusCode::OK);
    assert_eq!(acc.post("/api/v1/payments", pay("1000", None)).await.status, StatusCode::CONFLICT);

    // Garde-fous en base : ni suppression, ni modification de montant, même en SQL direct.
    assert!(sqlx::query("DELETE FROM payments").execute(env.pool("alpha")).await.is_err());
    assert!(sqlx::query("UPDATE payments SET amount = amount + 1").execute(env.pool("alpha")).await.is_err());
    assert!(sqlx::query("DELETE FROM invoices").execute(env.pool("alpha")).await.is_err());
    assert!(sqlx::query("UPDATE invoices SET total = 1").execute(env.pool("alpha")).await.is_err());

    // Isolation + audit.
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    assert_eq!(b.get("/api/v1/invoices").await.json["meta"]["total"], 0);
    assert_eq!(b.get(&format!("/api/v1/invoices/{invoice_id}")).await.status, StatusCode::NOT_FOUND);
    assert_eq!(b.post("/api/v1/payments", pay("100", None)).await.status, StatusCode::NOT_FOUND);
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action LIKE 'finance.%'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(audited >= 10, "{audited}");
    env.teardown().await;
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn concurrent_payments_never_exceed_invoice_balance() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let (yid, cid, _) = setup_school(&a).await;
    let id_of = |r: &common::Resp| r.json["data"]["id"].as_str().unwrap().to_owned();
    let class_id = id_of(&a.post("/api/v1/classes", json!({ "academic_year_id": yid, "campus_id": cid, "name": "C", "level": "L", "capacity": 5 })).await);
    let sid = id_of(&a.post("/api/v1/students", student("Jean")).await);
    let enr = id_of(&a.post("/api/v1/enrollments", json!({ "student_id": sid, "class_id": class_id })).await);
    a.post("/api/v1/fee-structures", json!({ "academic_year_id": yid, "name": "Scolarité", "amount": "100000" })).await;
    let inv = a.post("/api/v1/invoices/generate", json!({ "enrollment_id": enr, "due_on": "2099-12-31" })).await.json["data"]["invoice"]["id"].as_str().unwrap().to_owned();

    // 4 encaissements simultanés de 40 000 sur un solde de 100 000 : au plus 2 passent.
    let calls = (0..4).map(|_| a.post("/api/v1/payments", json!({ "invoice_id": inv, "amount": "40000", "method": "cash" })));
    let mut pending: Vec<_> = calls.map(Box::pin).collect();
    let mut created = 0;
    while !pending.is_empty() {
        let (res, _, rest) = select_all(pending).await;
        created += (res.status == StatusCode::CREATED) as i32;
        pending = rest;
    }
    drop(pending); // libère l'emprunt de `a` (donc de `env`) avant le démontage
    assert_eq!(created, 2);
    let paid: rust_decimal::Decimal = sqlx::query_scalar("SELECT COALESCE(sum(amount), 0) FROM payments WHERE status = 'validated'").fetch_one(env.pool("alpha")).await.unwrap();
    assert_eq!(paid.to_string(), "80000.00");
    env.teardown().await;
}

fn cookie_of(r: &common::Resp) -> String {
    r.headers.get("set-cookie").unwrap().to_str().unwrap().split(';').next().unwrap().to_owned()
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL"]
async fn user_accounts_roles_temporary_passwords_and_privilege_guards() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    let admin_id = a.get("/api/v1/auth/me").await.json["data"]["id"].as_str().unwrap().to_owned();

    // --- Création : mot de passe temporaire renvoyé une seule fois, jamais mis en cache ---
    let created = a.post("/api/v1/users", json!({ "email": "New.Teacher@Alpha.cm", "first_name": "Nouvel", "last_name": "Enseignant", "roles": ["teacher"] })).await;
    assert_eq!(created.status, StatusCode::CREATED, "{:?}", created.json);
    assert_eq!(created.headers.get("cache-control").unwrap(), "no-store");
    let temp = created.json["data"]["temporary_password"].as_str().unwrap().to_owned();
    let uid = created.json["data"]["user"]["id"].as_str().unwrap().to_owned();
    assert_eq!((created.json["data"]["user"]["email"].as_str(), created.json["data"]["user"]["must_change_password"].as_bool()), (Some("new.teacher@alpha.cm"), Some(true)));
    assert_eq!(a.post("/api/v1/users", json!({ "email": "new.teacher@alpha.cm", "first_name": "X", "last_name": "Y", "roles": ["teacher"] })).await.status, StatusCode::CONFLICT);
    assert_eq!(a.post("/api/v1/users", json!({ "email": "a@b.cm", "first_name": "X", "last_name": "Y", "roles": ["inexistant"] })).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(a.post("/api/v1/users", json!({ "email": "a@b.cm", "first_name": "X", "last_name": "Y", "roles": [] })).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(a.post("/api/v1/users", json!({ "email": "a@b.cm", "first_name": "X", "last_name": "Y", "roles": ["teacher"], "password": "court1" })).await.status, StatusCode::UNPROCESSABLE_ENTITY);

    // --- Première connexion : tout est bloqué sauf changer son mot de passe ---
    let login = env.login("alpha", "new.teacher@alpha.cm", &temp).await;
    assert_eq!((login.status, login.json["data"]["must_change_password"].as_bool()), (StatusCode::OK, Some(true)));
    let (c1, login2) = (cookie_of(&login), env.login("alpha", "new.teacher@alpha.cm", &temp).await);
    let (t, t2) = (env.client("alpha", Some(&c1)), env.client("alpha", Some(&cookie_of(&login2))));
    let blocked = t.get("/api/v1/students").await;
    assert_eq!((blocked.status, blocked.json["error"]["code"].as_str()), (StatusCode::FORBIDDEN, Some("PASSWORD_CHANGE_REQUIRED")));
    assert_eq!(t.get("/api/v1/auth/me").await.status, StatusCode::OK);

    let change = |current: &str, new: &str| json!({ "current_password": current, "new_password": new });
    assert_eq!(t.post("/api/v1/auth/change-password", change("faux", "NouveauMotDePasse2026")).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(t.post("/api/v1/auth/change-password", change(&temp, "court1")).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(t.post("/api/v1/auth/change-password", change(&temp, &temp)).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(t.post("/api/v1/auth/change-password", change(&temp, "NouveauMotDePasse2026")).await.status, StatusCode::NO_CONTENT);
    assert_eq!(t.get("/api/v1/students").await.status, StatusCode::OK, "plus de blocage");
    assert_eq!(t2.get("/api/v1/auth/me").await.status, StatusCode::UNAUTHORIZED, "les autres sessions sont révoquées");
    assert_eq!(env.login("alpha", "new.teacher@alpha.cm", &temp).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(env.login("alpha", "new.teacher@alpha.cm", "NouveauMotDePasse2026").await.status, StatusCode::OK);

    // --- Liste, rôles, effet immédiat d'un changement de rôles ---
    let list = a.get("/api/v1/users?q=nouvel").await;
    assert_eq!((list.json["meta"]["total"].as_u64(), list.json["data"][0]["roles"][0].as_str()), (Some(1), Some("teacher")));
    assert!(a.get("/api/v1/roles").await.json["data"].as_array().unwrap().iter().any(|r| r["code"] == "school_admin" && r["permission_count"].as_i64().unwrap() > 5));
    assert_eq!(t.get("/api/v1/campuses").await.status, StatusCode::FORBIDDEN);
    assert_eq!(a.put(&format!("/api/v1/users/{uid}/roles"), json!({ "roles": ["teacher", "secretary"] })).await.status, StatusCode::OK);
    assert_eq!(t.get("/api/v1/campuses").await.status, StatusCode::OK, "permissions rechargées à chaque requête");

    // --- Suspension : sessions coupées, connexion refusée ; réactivation ---
    assert_eq!(a.patch(&format!("/api/v1/users/{uid}"), json!({ "status": "suspended" })).await.status, StatusCode::OK);
    assert_eq!(t.get("/api/v1/auth/me").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(env.login("alpha", "new.teacher@alpha.cm", "NouveauMotDePasse2026").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(a.patch(&format!("/api/v1/users/{uid}"), json!({ "status": "active" })).await.status, StatusCode::OK);
    let relogin = env.login("alpha", "new.teacher@alpha.cm", "NouveauMotDePasse2026").await;
    assert_eq!(relogin.status, StatusCode::OK);

    // --- Réinitialisation : nouveau mot de passe temporaire, sessions coupées, changement obligatoire ---
    let reset = a.post_empty(&format!("/api/v1/users/{uid}/reset-password")).await;
    assert_eq!((reset.status, reset.headers.get("cache-control").unwrap().to_str().unwrap()), (StatusCode::OK, "no-store"));
    let temp2 = reset.json["data"]["temporary_password"].as_str().unwrap().to_owned();
    assert_eq!(env.client("alpha", Some(&cookie_of(&relogin))).get("/api/v1/auth/me").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(env.login("alpha", "new.teacher@alpha.cm", "NouveauMotDePasse2026").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(env.login("alpha", "new.teacher@alpha.cm", &temp2).await.json["data"]["must_change_password"], true);

    // --- Pas d'auto-modification ---
    assert_eq!(a.patch(&format!("/api/v1/users/{admin_id}"), json!({ "status": "suspended" })).await.status, StatusCode::CONFLICT);
    assert_eq!(a.put(&format!("/api/v1/users/{admin_id}/roles"), json!({ "roles": ["teacher"] })).await.status, StatusCode::CONFLICT);
    assert_eq!(a.post_empty(&format!("/api/v1/users/{admin_id}/reset-password")).await.status, StatusCode::CONFLICT);

    // --- Pas d'élévation de privilèges : un « registrar » (gestion des comptes seulement) ne peut agir que dans son périmètre ---
    sqlx::query("INSERT INTO roles (code, name) VALUES ('registrar', 'Gestionnaire de comptes')").execute(env.pool("alpha")).await.unwrap();
    sqlx::query("INSERT INTO role_permissions SELECT r.id, p.id FROM roles r, permissions p WHERE r.code = 'registrar' AND p.code IN ('users.user.read','users.user.create','users.user.update','users.role.manage')")
        .execute(env.pool("alpha"))
        .await
        .unwrap();
    let reg = a.post("/api/v1/users", json!({ "email": "registrar@alpha.cm", "first_name": "Reg", "last_name": "Istrar", "roles": ["registrar"], "password": PASSWORD })).await;
    assert_eq!(reg.status, StatusCode::CREATED, "{:?}", reg.json);
    let reg_login = env.login("alpha", "registrar@alpha.cm", PASSWORD).await;
    let r = env.client("alpha", Some(&cookie_of(&reg_login)));
    assert_eq!(r.post("/api/v1/auth/change-password", json!({ "current_password": PASSWORD, "new_password": "AutreMotDePasse2026" })).await.status, StatusCode::NO_CONTENT);
    let newuser = |email: &str, role: &str| json!({ "email": email, "first_name": "N", "last_name": "U", "roles": [role] });
    assert_eq!(r.post("/api/v1/users", newuser("x1@alpha.cm", "school_admin")).await.status, StatusCode::FORBIDDEN, "ne peut pas créer un administrateur");
    assert_eq!(r.post("/api/v1/users", newuser("x2@alpha.cm", "teacher")).await.status, StatusCode::FORBIDDEN, "ne peut pas accorder des permissions qu'il n'a pas");
    assert_eq!(r.post("/api/v1/users", newuser("x3@alpha.cm", "registrar")).await.status, StatusCode::CREATED, "peut créer un pair");
    assert_eq!(r.post_empty(&format!("/api/v1/users/{admin_id}/reset-password")).await.status, StatusCode::FORBIDDEN, "ne peut pas toucher un compte plus puissant");
    assert_eq!(r.patch(&format!("/api/v1/users/{admin_id}"), json!({ "status": "suspended" })).await.status, StatusCode::FORBIDDEN);
    assert_eq!(r.put(&format!("/api/v1/users/{uid}/roles"), json!({ "roles": ["registrar"] })).await.status, StatusCode::FORBIDDEN, "le compte cible (enseignant) dépasse ses permissions");
    assert_eq!(r.get("/api/v1/users").await.status, StatusCode::OK);
    let teacher = env.client("alpha", Some(&cookie_of(&env.login("alpha", "new.teacher@alpha.cm", &temp2).await)));
    assert_eq!(teacher.get("/api/v1/users").await.status, StatusCode::FORBIDDEN);

    // --- Audit et isolation ---
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM audit_logs WHERE action LIKE 'users.%' OR action = 'auth.password_change'").fetch_one(env.pool("alpha")).await.unwrap();
    assert!(audited >= 8, "{audited}");
    let b = env.client("beta", Some(&env.session("beta", "admin@beta.cm").await));
    assert_eq!(b.get("/api/v1/users").await.json["meta"]["total"], 1);
    assert_eq!(b.patch(&format!("/api/v1/users/{uid}"), json!({ "status": "suspended" })).await.status, StatusCode::NOT_FOUND);
    env.teardown().await;
}
