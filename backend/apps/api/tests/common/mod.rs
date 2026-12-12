//! Banc d'essai d'intégration : vraies bases PostgreSQL, vraie application Axum, appels en mémoire.
//! Chaque test crée ses propres bases (1 Control Plane + 2 tenants) et les supprime à la fin.
#![allow(dead_code)]
use std::{collections::HashMap, sync::Arc, time::Duration};

use async_trait::async_trait;
use axum::{
    body::Body,
    http::{header, HeaderMap, Method, Request, StatusCode},
    Router,
};
use ecm_api::{config::settings::Settings, routes, state::AppState};
use ecm_auth::service::{create_user, NewUser};
use ecm_core::error::AppError;
use ecm_tenancy::{PoolLimits, SecretResolver, TenantDatabaseProvider};
use serde_json::Value;
use sqlx::{postgres::PgPoolOptions, PgPool};
use tower::ServiceExt;
use uuid::Uuid;

pub const PASSWORD: &str = "MotDePasse2026ok";

struct MapResolver(HashMap<String, String>);

#[async_trait]
impl SecretResolver for MapResolver {
    async fn resolve(&self, reference: &str) -> Result<String, AppError> {
        if reference.starts_with("file:") {
            return ecm_tenancy::FileSecretResolver.resolve(reference).await; // tenants provisionnés par le worker
        }
        self.0.get(reference).cloned().ok_or_else(|| AppError::Internal(format!("secret inconnu {reference}")))
    }
}

pub struct Resp {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub json: Value,
    pub body: Vec<u8>,
}

pub struct TestEnv {
    pub app: Router,
    pub control: PgPool,
    pub base_url: String,
    pub control_url: String,
    pub tenant_urls: HashMap<String, String>,
    dbs: Vec<String>,
    tenant_pools: HashMap<String, PgPool>,
    pub store: Arc<ecm_storage::fs::FsStore>,
}

fn db_url(base: &str, name: &str) -> String {
    let (prefix, _) = base.rsplit_once('/').expect("ECM_TEST_PG_URL invalide");
    format!("{prefix}/{name}")
}

async fn create_db(admin: &PgPool, name: &str) {
    sqlx::query(&format!("CREATE DATABASE \"{name}\"")).execute(admin).await.expect("CREATE DATABASE");
}

impl TestEnv {
    /// Tenants `alpha` (admin, accountant, teacher, secretary) et `beta` (admin) ; e-mails `<rôle>@<slug>.cm`.
    pub async fn setup(app_env: &str) -> Self {
        let base_url = std::env::var("ECM_TEST_PG_URL")
            .expect("ECM_TEST_PG_URL manquant, ex. postgres://ecm:ecm_dev@localhost:5432/postgres (rôle autorisé à créer des bases)");
        let admin = PgPoolOptions::new().max_connections(1).connect(&base_url).await.expect("connexion admin Postgres");
        let tag: String = Uuid::new_v4().simple().to_string().chars().take(12).collect();
        let mut dbs = Vec::new();

        let ctl_name = format!("ecm_t_{tag}_ctl");
        create_db(&admin, &ctl_name).await;
        dbs.push(ctl_name.clone());
        let ctl_url = db_url(&base_url, &ctl_name);
        let control = PgPoolOptions::new().max_connections(2).connect(&ctl_url).await.unwrap();
        sqlx::migrate!("../../../database/control-plane/migrations").run(&control).await.unwrap();

        let mut secrets = HashMap::new();
        let mut tenant_pools = HashMap::new();
        for slug in ["alpha", "beta"] {
            let name = format!("ecm_t_{tag}_{slug}");
            create_db(&admin, &name).await;
            dbs.push(name.clone());
            let url = db_url(&base_url, &name);
            let pool = PgPoolOptions::new().max_connections(1).connect(&url).await.unwrap();
            sqlx::migrate!("../../../database/tenant/migrations").run(&pool).await.unwrap();
            sqlx::raw_sql(include_str!("../../../../../database/tenant/seeds/default_roles.sql")).execute(&pool).await.unwrap();
            sqlx::raw_sql(include_str!("../../../../../database/tenant/seeds/default_permissions.sql")).execute(&pool).await.unwrap();

            let roles: &[(&str, &str)] = if slug == "alpha" {
                &[("admin", "school_admin"), ("accountant", "accountant"), ("teacher", "teacher"), ("secretary", "secretary")]
            } else {
                &[("admin", "school_admin")]
            };
            for (who, role) in roles {
                let email = format!("{who}@{slug}.cm");
                create_user(&pool, &NewUser { email: &email, password: PASSWORD, first_name: who, last_name: slug, role_code: role })
                    .await
                    .unwrap();
            }

            let (tid,): (Uuid,) = sqlx::query_as("INSERT INTO tenants (slug, name, status) VALUES ($1, $2, 'active') RETURNING id")
                .bind(slug)
                .bind(format!("École {slug}"))
                .fetch_one(&control)
                .await
                .unwrap();
            sqlx::query("INSERT INTO tenant_databases (tenant_id, db_name, host, port, secret_ref) VALUES ($1,$2,'localhost',5432,$3)")
                .bind(tid)
                .bind(&name)
                .bind(format!("test:{slug}"))
                .execute(&control)
                .await
                .unwrap();
            secrets.insert(format!("test:{slug}"), url);
            tenant_pools.insert(slug.to_owned(), pool);
        }

        let tenant_urls: HashMap<String, String> = secrets.iter().map(|(k, v)| (k.trim_start_matches("test:").to_owned(), v.clone())).collect();
        let control_url = ctl_url.clone();
        let provider = TenantDatabaseProvider::new(
            control.clone(),
            Arc::new(MapResolver(secrets)),
            PoolLimits { max_pools: 10, max_connections_per_pool: 2, idle_ttl: Duration::from_secs(600) },
        );
        let settings = Settings {
            app_env: app_env.into(),
            port: 0,
            control_database_url: ctl_url,
            frontend_url: "http://localhost:3000".into(),
            base_domain: "educloud.cm".into(),
            secure_cookies: app_env != "development",
        };
        let store = Arc::new(ecm_storage::fs::FsStore::new(std::env::temp_dir().join(format!("ecm-store-{tag}"))));
        let state = AppState { settings: Arc::new(settings), control: control.clone(), tenants: Arc::new(provider), store: store.clone() };
        Self { app: routes::router(state), control, base_url, control_url, tenant_urls, dbs, tenant_pools, store }
    }

    /// Accès direct à la base d'un tenant (vérifications d'état uniquement).
    pub fn pool(&self, slug: &str) -> &PgPool {
        &self.tenant_pools[slug]
    }

    pub async fn call(&self, method: Method, uri: &str, headers: &[(&str, &str)], body: Option<Value>) -> Resp {
        let mut b = Request::builder().method(method).uri(uri);
        for (k, v) in headers {
            b = b.header(*k, *v);
        }
        let req = match body {
            Some(v) => b.header(header::CONTENT_TYPE, "application/json").body(Body::from(serde_json::to_vec(&v).unwrap())),
            None => b.body(Body::empty()),
        }
        .unwrap();
        let res = self.app.clone().oneshot(req).await.unwrap();
        let (parts, body) = res.into_parts();
        let bytes = axum::body::to_bytes(body, 1 << 20).await.unwrap();
        Resp { status: parts.status, headers: parts.headers, json: serde_json::from_slice(&bytes).unwrap_or(Value::Null), body: bytes.to_vec() }
    }

    pub async fn login(&self, tenant: &str, email: &str, password: &str) -> Resp {
        let body = serde_json::json!({ "email": email, "password": password });
        self.call(Method::POST, "/api/v1/auth/login", &[("x-tenant-slug", tenant)], Some(body)).await
    }

    /// Ouvre une session et renvoie le cookie à rejouer.
    pub async fn session(&self, tenant: &str, email: &str) -> String {
        let r = self.login(tenant, email, PASSWORD).await;
        assert_eq!(r.status, StatusCode::OK, "login {email} : {:?}", r.json);
        r.headers.get(header::SET_COOKIE).unwrap().to_str().unwrap().split(';').next().unwrap().to_owned()
    }

    pub fn client<'a>(&'a self, tenant: &'a str, cookie: Option<&str>) -> Client<'a> {
        Client { env: self, tenant, cookie: cookie.map(str::to_owned) }
    }

    pub async fn teardown(self) {
        std::fs::remove_dir_all(self.store.root()).ok();
        let admin = PgPoolOptions::new().max_connections(1).connect(&self.base_url).await.unwrap();
        for db in &self.dbs {
            sqlx::query(&format!("DROP DATABASE IF EXISTS \"{db}\" WITH (FORCE)")).execute(&admin).await.ok();
        }
    }
}

pub struct Client<'a> {
    env: &'a TestEnv,
    tenant: &'a str,
    cookie: Option<String>,
}

impl Client<'_> {
    async fn send(&self, method: Method, uri: &str, body: Option<Value>) -> Resp {
        let mut h = vec![("x-tenant-slug", self.tenant)];
        if let Some(c) = &self.cookie {
            h.push(("cookie", c.as_str()));
        }
        self.env.call(method, uri, &h, body).await
    }
    pub async fn get(&self, uri: &str) -> Resp {
        self.send(Method::GET, uri, None).await
    }
    pub async fn post(&self, uri: &str, body: Value) -> Resp {
        self.send(Method::POST, uri, Some(body)).await
    }
    pub async fn post_empty(&self, uri: &str) -> Resp {
        self.send(Method::POST, uri, None).await
    }
    pub async fn patch(&self, uri: &str, body: Value) -> Resp {
        self.send(Method::PATCH, uri, Some(body)).await
    }
    pub async fn put(&self, uri: &str, body: Value) -> Resp {
        self.send(Method::PUT, uri, Some(body)).await
    }
    pub async fn delete(&self, uri: &str) -> Resp {
        self.send(Method::DELETE, uri, None).await
    }
}
