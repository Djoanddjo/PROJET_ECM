use anyhow::Context;

#[derive(Debug, Clone)]
pub struct Settings {
    pub app_env: String,
    pub port: u16,
    pub control_database_url: String,
    pub frontend_url: String,
    /// Domaine de base : `ecole.educloud.cm` → tenant `ecole`.
    pub base_domain: String,
    pub secure_cookies: bool,
}

impl Settings {
    pub fn from_env() -> anyhow::Result<Self> {
        let get = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.to_owned());
        let app_env = get("APP_ENV", "development");
        Ok(Self {
            secure_cookies: app_env != "development",
            app_env,
            port: get("APP_PORT", "8080").parse().context("APP_PORT invalide")?,
            control_database_url: std::env::var("CONTROL_DATABASE_URL").context("CONTROL_DATABASE_URL manquant")?,
            frontend_url: get("FRONTEND_URL", "http://localhost:3000"),
            base_domain: get("BASE_DOMAIN", "educloud.cm"),
        })
    }

    pub fn is_dev(&self) -> bool {
        self.app_env == "development"
    }
}
