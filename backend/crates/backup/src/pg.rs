//! Appels à pg_dump / pg_restore (binaires `postgresql-client`, version ≥ serveur).
//! Le mot de passe passe par PGPASSWORD (jamais dans les arguments, donc invisible dans `ps`).
use std::{
    io::Read,
    process::{Command, Stdio},
};

use ecm_core::error::AppError;
use percent_encoding::percent_decode_str;

use crate::crypto::{self, KeyRing};

#[derive(Clone)]
pub struct PgConn {
    pub host: String,
    pub port: u16,
    pub user: String,
    pub password: String,
    pub dbname: String,
}

impl PgConn {
    pub fn with_db(&self, db: &str) -> Self {
        Self { dbname: db.to_owned(), ..self.clone() }
    }

    pub fn connect_options(&self) -> sqlx::postgres::PgConnectOptions {
        sqlx::postgres::PgConnectOptions::new().host(&self.host).port(self.port).username(&self.user).password(&self.password).database(&self.dbname)
    }
}

pub fn parse_url(s: &str) -> Result<PgConn, AppError> {
    let u = url::Url::parse(s.trim()).map_err(|e| AppError::Internal(format!("URL PostgreSQL invalide : {e}")))?;
    if !matches!(u.scheme(), "postgres" | "postgresql") {
        return Err(AppError::Internal("URL PostgreSQL attendue (postgres://…)".into()));
    }
    let dec = |v: &str| percent_decode_str(v).decode_utf8_lossy().into_owned();
    let dbname = dec(u.path().trim_start_matches('/'));
    if dbname.is_empty() || u.host_str().is_none() {
        return Err(AppError::Internal("URL PostgreSQL : hôte et base requis".into()));
    }
    Ok(PgConn { host: u.host_str().unwrap_or_default().to_owned(), port: u.port().unwrap_or(5432), user: dec(u.username()), password: dec(u.password().unwrap_or("")), dbname })
}

fn common_args(c: &PgConn) -> Vec<String> {
    vec!["--host".into(), c.host.clone(), "--port".into(), c.port.to_string(), "--username".into(), c.user.clone(), "--dbname".into(), c.dbname.clone()]
}

fn spawn_err(bin: &str, e: std::io::Error) -> AppError {
    AppError::Internal(format!("{bin} introuvable ou non exécutable ({e}) : installez postgresql-client"))
}

/// pg_dump (format custom) → chiffrement en flux : aucun octet en clair n'est écrit sur disque.
pub fn dump_encrypted(conn: &PgConn, ring: &KeyRing, chunk: usize) -> Result<Vec<u8>, AppError> {
    let mut child = Command::new("pg_dump")
        .args(["--format=custom", "--no-owner", "--no-acl"])
        .args(common_args(conn))
        .env("PGPASSWORD", &conn.password)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| spawn_err("pg_dump", e))?;
    let stdout = child.stdout.take().ok_or_else(|| AppError::Internal("pg_dump : sortie indisponible".into()))?;
    let mut stderr = child.stderr.take().ok_or_else(|| AppError::Internal("pg_dump : erreurs indisponibles".into()))?;
    let errors = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = stderr.read_to_string(&mut s);
        s
    });
    let mut out = Vec::new();
    let encrypted = crypto::encrypt_stream(ring, stdout, &mut out, chunk);
    let status = child.wait().map_err(|e| AppError::Internal(e.to_string()))?;
    let stderr_text = errors.join().unwrap_or_default();
    if !status.success() {
        return Err(AppError::Internal(format!("pg_dump a échoué : {}", stderr_text.trim())));
    }
    encrypted?;
    Ok(out)
}

/// Déchiffrement en flux → pg_restore dans une base **vide** existante.
pub fn restore_encrypted(conn: &PgConn, ring: &KeyRing, data: &[u8]) -> Result<(), AppError> {
    let mut child = Command::new("pg_restore")
        .args(["--no-owner", "--no-acl", "--exit-on-error"])
        .args(common_args(conn))
        .env("PGPASSWORD", &conn.password)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| spawn_err("pg_restore", e))?;
    let mut stdin = child.stdin.take().ok_or_else(|| AppError::Internal("pg_restore : entrée indisponible".into()))?;
    let mut stderr = child.stderr.take().ok_or_else(|| AppError::Internal("pg_restore : erreurs indisponibles".into()))?;
    let errors = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = stderr.read_to_string(&mut s);
        s
    });
    let decrypted = crypto::decrypt_stream(ring, data, &mut stdin);
    drop(stdin); // fin de flux pour pg_restore
    let status = child.wait().map_err(|e| AppError::Internal(e.to_string()))?;
    let stderr_text = errors.join().unwrap_or_default();
    decrypted?; // une sauvegarde corrompue prime sur l'erreur secondaire de pg_restore
    if !status.success() {
        return Err(AppError::Internal(format!("pg_restore a échoué : {}", stderr_text.trim())));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn url_parsing_with_encoded_credentials() {
        let c = parse_url("postgres://ecm_t_ab:p%40ss%2Fw@db.internal:6543/ecm_t_ab").unwrap();
        assert_eq!((c.host.as_str(), c.port, c.user.as_str(), c.password.as_str(), c.dbname.as_str()), ("db.internal", 6543, "ecm_t_ab", "p@ss/w", "ecm_t_ab"));
        assert_eq!(parse_url("postgresql://u:p@h/db").unwrap().port, 5432);
        for bad in ["mysql://u:p@h/db", "postgres://u:p@h", "pas une url", "postgres:///db"] {
            assert!(parse_url(bad).is_err(), "{bad}");
        }
    }
}
