//! Sauvegardes de bout en bout (nécessite `pg_dump` / `pg_restore` dans le PATH, version ≥ serveur).
mod common;

use common::TestEnv;
use ecm_backup::{
    crypto::KeyRing,
    pg::parse_url,
    retention::Policy,
    service::{self, Scope, Target},
};
use ecm_storage::fs::FsStore;
use serde_json::json;
use sqlx::postgres::PgPoolOptions;
use uuid::Uuid;

fn contains(hay: &[u8], needle: &str) -> bool {
    hay.windows(needle.len()).any(|w| w == needle.as_bytes())
}

#[tokio::test]
#[ignore = "needs ECM_TEST_PG_URL and pg_dump/pg_restore in PATH"]
async fn encrypted_backups_restore_verify_prune_and_schedule() {
    let env = TestEnv::setup("development").await;
    let a = env.client("alpha", Some(&env.session("alpha", "admin@alpha.cm").await));
    for first in ["Awa", "Paul"] {
        let r = a.post("/api/v1/students", json!({ "first_name": first, "last_name": "Dupont", "birth_date": "2014-03-02" })).await;
        assert_eq!(r.status, axum::http::StatusCode::CREATED);
    }
    let dir = std::env::temp_dir().join(format!("ecm-backups-{}", Uuid::new_v4()));
    let store = FsStore::new(dir.clone());
    let ring = KeyRing::new(1, [42u8; 32]);
    let admin = parse_url(&env.base_url).unwrap();
    let tenant_id = |slug: &'static str| {
        let ctl = env.control.clone();
        async move { sqlx::query_scalar::<_, Uuid>("SELECT id FROM tenants WHERE slug = $1").bind(slug).fetch_one(&ctl).await.unwrap() }
    };
    let (alpha, beta) = (tenant_id("alpha").await, tenant_id("beta").await);
    let t_alpha = Target { scope: Scope::Tenant, tenant_id: Some(alpha), conn: parse_url(&env.tenant_urls["alpha"]).unwrap() };
    let t_beta = Target { scope: Scope::Tenant, tenant_id: Some(beta), conn: parse_url(&env.tenant_urls["beta"]).unwrap() };
    let t_ctl = Target { scope: Scope::Control, tenant_id: None, conn: parse_url(&env.control_url).unwrap() };
    let admin_pool = PgPoolOptions::new().max_connections(1).connect_with(admin.with_db("postgres").connect_options()).await.unwrap();
    let db_exists = |name: String| {
        let p = admin_pool.clone();
        async move { sqlx::query_scalar::<_, i64>("SELECT count(*) FROM pg_database WHERE datname = $1").bind(name).fetch_one(&p).await.unwrap() > 0 }
    };

    // --- Sauvegarde : catalogue, clé sous le préfixe de l'établissement, fichier chiffré (aucun clair) ---
    let id = service::backup_one(&env.control, &store, &ring, &t_alpha).await.unwrap();
    let (key, size, status, key_id): (String, i64, String, Option<i32>) =
        sqlx::query_as("SELECT storage_key, size_bytes, status, key_id FROM backups WHERE id = $1").bind(id).fetch_one(&env.control).await.unwrap();
    assert_eq!((status.as_str(), key_id), ("succeeded", Some(1)));
    assert!(size > 0 && key.starts_with(&format!("backups/tenants/{alpha}/")));
    let raw = std::fs::read(dir.join(&key)).unwrap();
    assert_eq!(&raw[..6], b"ECMBK1");
    assert!(!contains(&raw, "students") && !contains(&raw, "Awa") && !contains(&raw, "PGDMP"), "le fichier ne doit rien laisser en clair");

    // --- Restauration dans une NOUVELLE base : les données sont là ; jamais par-dessus une base existante ---
    let target_db = format!("ecm_restored_{}", Uuid::new_v4().simple());
    service::restore_into(&env.control, &store, &ring, &admin, id, &target_db).await.unwrap();
    let restored = PgPoolOptions::new().max_connections(1).connect_with(admin.with_db(&target_db).connect_options()).await.unwrap();
    assert_eq!(sqlx::query_scalar::<_, i64>("SELECT count(*) FROM students").fetch_one(&restored).await.unwrap(), 2);
    assert_eq!(sqlx::query_scalar::<_, i64>("SELECT count(*) FROM users WHERE email = 'admin@alpha.cm'").fetch_one(&restored).await.unwrap(), 1);
    restored.close().await;
    assert!(service::restore_into(&env.control, &store, &ring, &admin, id, &target_db).await.is_err(), "base cible déjà existante");
    sqlx::query(&format!("DROP DATABASE \"{target_db}\" WITH (FORCE)")).execute(&admin_pool).await.unwrap();

    // --- Mauvaise clé : restauration refusée, aucune base résiduelle ; la vérification échoue et alerte ---
    let wrong = KeyRing::new(1, [43u8; 32]);
    let junk = format!("ecm_wrongkey_{}", Uuid::new_v4().simple());
    assert!(service::restore_into(&env.control, &store, &wrong, &admin, id, &junk).await.is_err());
    assert!(!db_exists(junk).await, "la base à moitié restaurée est supprimée");
    assert!(service::verify_one(&env.control, &store, &wrong, &admin, id).await.is_err());
    let (vs,): (Option<String>,) = sqlx::query_as("SELECT verify_status FROM backups WHERE id = $1").bind(id).fetch_one(&env.control).await.unwrap();
    assert_eq!(vs.as_deref(), Some("failed"));
    let alerts: i64 = sqlx::query_scalar("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.backup.verify_failed' AND outcome = 'failure'").fetch_one(&env.control).await.unwrap();
    assert_eq!(alerts, 1);

    // --- Vérification réussie (restauration jetable + contrôle de structure), puis altération détectée ---
    service::verify_one(&env.control, &store, &ring, &admin, id).await.unwrap();
    let (vs,): (Option<String>,) = sqlx::query_as("SELECT verify_status FROM backups WHERE id = $1").bind(id).fetch_one(&env.control).await.unwrap();
    assert_eq!(vs.as_deref(), Some("ok"));
    let mut tampered = raw.clone();
    let mid = tampered.len() / 2;
    tampered[mid] ^= 0xff;
    std::fs::write(dir.join(&key), &tampered).unwrap();
    assert!(service::verify_one(&env.control, &store, &ring, &admin, id).await.is_err(), "octet modifié détecté");
    std::fs::write(dir.join(&key), &raw).unwrap();
    let leftovers: i64 = sqlx::query_scalar("SELECT count(*) FROM pg_database WHERE datname LIKE 'ecm_verify_%'").fetch_one(&admin_pool).await.unwrap();
    assert_eq!(leftovers, 0, "les bases jetables de vérification sont toujours supprimées");

    // --- Rétention : 3 sauvegardes le même jour, politique « 1 par jour » → seule la plus récente reste ---
    let id2 = service::backup_one(&env.control, &store, &ring, &t_alpha).await.unwrap();
    let id3 = service::backup_one(&env.control, &store, &ring, &t_alpha).await.unwrap();
    assert_eq!(service::prune(&env.control, &store, &Policy { daily: 1, weekly: 0, monthly: 0 }).await.unwrap(), 2);
    let keys: Vec<(Uuid, String, Option<String>)> = sqlx::query_as("SELECT id, status, storage_key FROM backups WHERE id = ANY($1)").bind(vec![id, id2, id3]).fetch_all(&env.control).await.unwrap();
    for (bid, st, k) in keys {
        let exists = dir.join(k.unwrap()).exists();
        assert_eq!((st == "succeeded", exists), (bid == id3, bid == id3), "seule la dernière sauvegarde subsiste");
    }

    // --- Planification : alpha a une sauvegarde récente ; contrôle et beta sont dus ; puis plus rien ; `force` ignore les gardes ---
    let targets = [t_ctl, t_alpha, t_beta];
    assert_eq!(service::run_due(&env.control, &store, &ring, &targets, 24, false).await.unwrap(), 2);
    assert_eq!(service::run_due(&env.control, &store, &ring, &targets, 24, false).await.unwrap(), 0);
    assert_eq!(service::run_due(&env.control, &store, &ring, &targets, 24, true).await.unwrap(), 3);
    // La vérification périodique couvre la dernière sauvegarde de chaque périmètre (control + 2 établissements).
    assert_eq!(service::verify_due(&env.control, &store, &ring, &admin, 7, 10).await.unwrap(), 3);
    let verified: i64 = sqlx::query_scalar("SELECT count(*) FROM backups WHERE verify_status = 'ok' AND status = 'succeeded'").fetch_one(&env.control).await.unwrap();
    assert!(verified >= 3);

    std::fs::remove_dir_all(&dir).ok();
    env.teardown().await;
}
