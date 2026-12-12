use std::sync::Arc;

use axum::http::{header, HeaderName, HeaderValue, Method};
use tower_http::cors::{AllowOrigin, CorsLayer};

use crate::config::settings::Settings;

/// En production, le frontend d'un tenant vit sur `https://<slug>.<base_domain>`.
pub fn origin_allowed(origin: &str, s: &Settings) -> bool {
    if origin == s.frontend_url {
        return true;
    }
    if s.is_dev() {
        return false;
    }
    origin
        .strip_prefix("https://")
        .map(|h| h == s.base_domain || h.ends_with(&format!(".{}", s.base_domain)))
        .unwrap_or(false)
}

pub fn layer(settings: Arc<Settings>) -> CorsLayer {
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(move |o: &HeaderValue, _| {
            o.to_str().map(|o| origin_allowed(o, &settings)).unwrap_or(false)
        }))
        .allow_credentials(true)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::PATCH, Method::DELETE])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION, HeaderName::from_static("x-request-id"), HeaderName::from_static("x-tenant-slug")])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(env: &str) -> Settings {
        Settings {
            app_env: env.into(),
            port: 8080,
            control_database_url: String::new(),
            frontend_url: "http://localhost:3000".into(),
            base_domain: "educloud.cm".into(),
            secure_cookies: env != "development",
        }
    }

    #[test]
    fn dev_only_allows_frontend_url() {
        assert!(origin_allowed("http://localhost:3000", &s("development")));
        assert!(!origin_allowed("https://ecole.educloud.cm", &s("development")));
    }

    #[test]
    fn prod_allows_tenant_subdomains_only_over_https() {
        let p = s("production");
        assert!(origin_allowed("https://ecole.educloud.cm", &p));
        assert!(!origin_allowed("http://ecole.educloud.cm", &p));
        assert!(!origin_allowed("https://evil-educloud.cm", &p));
    }
}
