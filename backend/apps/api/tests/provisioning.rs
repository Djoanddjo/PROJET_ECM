//! Provisionnement de bout en bout : demande plateforme → worker (en mémoire) → établissement opérationnel.
//! Le rôle de ECM_TEST_PG_URL doit pouvoir créer rôles et bases (superuser).
mod common;

use axum::http::{Method, StatusCode};
use common::{Resp, TestEnv, PASSWORD};
use ecm_platform::provisioning::{process_next, provision_tenant, Outcome, ProvisioningConfig};
use serde_json::{json, Value};
use sqlx::postgres::PgPoolOptions;
use uuid::Uuid;

async fn platform(env: &TestEnv, method: Method, uri: &str, cookie: Option<&str>, body: Option<Value>) -> Resp {
    let mut h = vec![];
    if let Some(c) = cookie {
        h.push(("cookie", c));
    }
    env.call(method, &format!("/api/platform/v1{uri}"), &h, body).await
}

fn tenant_body(slug: &str, plan: &str) -> Value {
    json!({ "slug": slug, "name": "École Acme", "plan_code": plan,
            "admin": { "email": "directrice@acme.cm", "first_name": "Awa", "last_name": "Mbarga", "password": PASSWORD } })
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL (superuser)"]
async fn tenant_provisioning_end_to_end() {
    let env = TestEnv::setup("development").await;
    sqlx::raw_sql(include_str!("../../../../database/control-plane/seeds/initial_data.sql")).execute(&env.control).await.unwrap();
    ecm_platform::auth::create_platform_user(&env.control, "root@ecm.cm", PASSWORD, "Root", "super_admin").await.unwrap();

    // Authentification plateforme.
    let bad = platform(&env, Method::POST, "/auth/login", None, Some(json!({ "email": "root@ecm.cm", "password": "mauvaisMotDePasse1" }))).await;
    assert_eq!(bad.status, StatusCode::UNAUTHORIZED);
    let login = platform(&env, Method::POST, "/auth/login", None, Some(json!({ "email": "root@ecm.cm", "password": PASSWORD }))).await;
    assert_eq!(login.status, StatusCode::OK, "{:?}", login.json);
    let cookie = login.headers.get("set-cookie").unwrap().to_str().unwrap().split(';').next().unwrap().to_owned();
    assert!(cookie.starts_with("ecm_platform_session="));
    let me = platform(&env, Method::GET, "/auth/me", Some(&cookie), None).await;
    assert!(me.json["data"]["permissions"].as_array().unwrap().contains(&json!("platform.tenant.create")));

    // Sans session plateforme (ou avec un cookie de tenant), rien n'est accessible.
    assert_eq!(platform(&env, Method::POST, "/tenants", None, Some(tenant_body("acme", "starter"))).await.status, StatusCode::UNAUTHORIZED);
    let tenant_cookie = env.session("alpha", "admin@alpha.cm").await;
    assert_eq!(platform(&env, Method::GET, "/tenants", Some(&tenant_cookie), None).await.status, StatusCode::UNAUTHORIZED);

    // Validation, puis création : 202, statut « provisioning », non résolvable tant que le worker n'a pas fini.
    assert_eq!(platform(&env, Method::POST, "/tenants", Some(&cookie), Some(tenant_body("www", "starter"))).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(platform(&env, Method::POST, "/tenants", Some(&cookie), Some(tenant_body("acme", "inconnu"))).await.status, StatusCode::UNPROCESSABLE_ENTITY);
    let created = platform(&env, Method::POST, "/tenants", Some(&cookie), Some(tenant_body("acme", "starter"))).await;
    assert_eq!(created.status, StatusCode::ACCEPTED, "{:?}", created.json);
    assert_eq!((created.json["data"]["status"].as_str(), created.json["data"]["job_status"].as_str()), (Some("provisioning"), Some("queued")));
    let id = created.json["data"]["id"].as_str().unwrap().to_owned();
    assert_eq!(platform(&env, Method::POST, "/tenants", Some(&cookie), Some(tenant_body("acme", "starter"))).await.status, StatusCode::CONFLICT);
    assert_eq!(env.client("acme", None).get("/api/v1/tenant/ping").await.status, StatusCode::NOT_FOUND);

    // Le worker traite le job.
    let base = std::env::var("ECM_TEST_PG_URL").unwrap();
    let hostport = base.split('@').nth(1).unwrap().split('/').next().unwrap();
    let (host, port) = hostport.rsplit_once(':').map(|(h, p)| (h.to_owned(), p.parse::<u16>().unwrap())).unwrap_or((hostport.to_owned(), 5432));
    let secrets = std::env::temp_dir().join(format!("ecm-secrets-{}", Uuid::new_v4()));
    let cfg = ProvisioningConfig { admin_url: base.clone(), db_host: host, db_port: port, secrets_dir: secrets.clone() };
    match process_next(&env.control, &cfg).await.unwrap() {
        Some(Outcome::Succeeded { tenant_id }) => assert_eq!(tenant_id.to_string(), id),
        other => panic!("provisionnement attendu réussi : {other:?}"),
    }
    assert!(process_next(&env.control, &cfg).await.unwrap().is_none(), "plus de job en attente");
    let t = platform(&env, Method::GET, &format!("/tenants/{id}"), Some(&cookie), None).await;
    assert_eq!((t.json["data"]["status"].as_str(), t.json["data"]["job_status"].as_str()), (Some("active"), Some("succeeded")));

    // L'établissement fonctionne : connexion de l'administrateur initial, permissions seedées, écriture dans SA base.
    let acme = env.session("acme", "directrice@acme.cm").await;
    let c = env.client("acme", Some(&acme));
    let me = c.get("/api/v1/auth/me").await;
    assert!(me.json["data"]["permissions"].as_array().unwrap().contains(&json!("students.student.read")));
    let st = c.post("/api/v1/students", json!({ "first_name": "Jean", "last_name": "Dupont", "birth_date": "2014-03-02" })).await;
    assert_eq!(st.status, StatusCode::CREATED, "{:?}", st.json);

    // Idempotence : rejouer toutes les étapes deux fois ne duplique rien et ne détruit rien.
    let tid: Uuid = id.parse().unwrap();
    let (_, payload): (Uuid, Value) = sqlx::query_as("SELECT tenant_id, payload FROM provisioning_jobs WHERE tenant_id = $1").bind(tid).fetch_one(&env.control).await.unwrap();
    provision_tenant(&env.control, &cfg, None, tid, &payload).await.unwrap();
    provision_tenant(&env.control, &cfg, None, tid, &payload).await.unwrap();
    let url = std::fs::read_to_string(secrets.join(format!("{tid}.url"))).unwrap();
    let pool = PgPoolOptions::new().max_connections(1).connect(url.trim()).await.unwrap();
    let count = |sql: &'static str| { let pool = pool.clone(); async move { sqlx::query_scalar::<_, i64>(sql).fetch_one(&pool).await.unwrap() } };
    assert_eq!((count("SELECT count(*) FROM users").await, count("SELECT count(*) FROM roles").await, count("SELECT count(*) FROM students").await), (1, 8, 1));
    assert_eq!(env.login("acme", "directrice@acme.cm", PASSWORD).await.status, StatusCode::OK, "le mot de passe initial reste valable");

    // Secrets : fichiers en 0600, hors du Control Plane (qui ne contient qu'une référence).
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(secrets.join(format!("{tid}.url"))).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(std::fs::metadata(secrets.join(format!("{tid}.pw"))).unwrap().permissions().mode() & 0o777, 0o600);
    }
    let (secret_ref,): (String,) = sqlx::query_as("SELECT secret_ref FROM tenant_databases WHERE tenant_id = $1").bind(tid).fetch_one(&env.control).await.unwrap();
    assert!(secret_ref.starts_with("file:") && !secret_ref.contains("postgres://"));

    // Relance d'un échec définitif : 409 s'il n'y a rien à relancer, puis reprise réussie.
    assert_eq!(platform(&env, Method::POST, &format!("/tenants/{id}/retry"), Some(&cookie), None).await.status, StatusCode::CONFLICT);
    sqlx::query("UPDATE provisioning_jobs SET status = 'failed', last_error = 'simulé' WHERE tenant_id = $1").bind(tid).execute(&env.control).await.unwrap();
    let retry = platform(&env, Method::POST, &format!("/tenants/{id}/retry"), Some(&cookie), None).await;
    assert_eq!((retry.status, retry.json["data"]["job_status"].as_str()), (StatusCode::OK, Some("queued")));
    assert!(matches!(process_next(&env.control, &cfg).await.unwrap(), Some(Outcome::Succeeded { .. })));

    // Suspension : l'établissement n'est plus résolu (plus de connexion) ; réactivation : tout revient.
    let sus = platform(&env, Method::POST, &format!("/tenants/{id}/suspend"), Some(&cookie), None).await;
    assert_eq!(sus.json["data"]["status"], "suspended");
    assert_eq!(env.login("acme", "directrice@acme.cm", PASSWORD).await.status, StatusCode::NOT_FOUND);
    assert_eq!(platform(&env, Method::POST, &format!("/tenants/{id}/suspend"), Some(&cookie), None).await.status, StatusCode::CONFLICT);
    assert_eq!(platform(&env, Method::POST, &format!("/tenants/{id}/reactivate"), Some(&cookie), None).await.status, StatusCode::OK);
    assert_eq!(env.login("acme", "directrice@acme.cm", PASSWORD).await.status, StatusCode::OK);

    // Audit plateforme, déconnexion.
    let audited: i64 = sqlx::query_scalar("SELECT count(*) FROM platform_audit_logs WHERE action LIKE 'platform.%'").fetch_one(&env.control).await.unwrap();
    assert!(audited >= 8, "{audited}");
    assert_eq!(platform(&env, Method::POST, "/auth/logout", Some(&cookie), None).await.status, StatusCode::NO_CONTENT);
    assert_eq!(platform(&env, Method::GET, "/auth/me", Some(&cookie), None).await.status, StatusCode::UNAUTHORIZED);

    // Nettoyage de la base et du rôle créés par le worker.
    pool.close().await;
    let admin = PgPoolOptions::new().max_connections(1).connect(&base).await.unwrap();
    let name = format!("ecm_t_{}", tid.simple());
    sqlx::query(&format!("DROP DATABASE IF EXISTS \"{name}\" WITH (FORCE)")).execute(&admin).await.ok();
    sqlx::query(&format!("DROP ROLE IF EXISTS \"{name}\"")).execute(&admin).await.ok();
    std::fs::remove_dir_all(&secrets).ok();
    env.teardown().await;
}
