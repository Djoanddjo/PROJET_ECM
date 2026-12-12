//! Orchestration : sauvegarde d'une base, sauvegardes dues, élagage, vérification par restauration, restauration manuelle.
use chrono::{DateTime, Utc};
use ecm_core::error::AppError;
use ecm_storage::ObjectStore;
use sha2::{Digest, Sha256};
use sqlx::{postgres::PgPoolOptions, PgPool};
use uuid::Uuid;

use crate::{
    crypto::{KeyRing, DEFAULT_CHUNK},
    pg::{self, PgConn},
    retention::{select_to_keep, Policy},
};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Scope {
    Control,
    Tenant,
}

impl Scope {
    fn as_str(self) -> &'static str {
        match self {
            Scope::Control => "control",
            Scope::Tenant => "tenant",
        }
    }
}

#[derive(Clone)]
pub struct Target {
    pub scope: Scope,
    pub tenant_id: Option<Uuid>,
    pub conn: PgConn,
}

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

fn join(e: tokio::task::JoinError) -> AppError {
    AppError::Internal(format!("tâche interrompue : {e}"))
}

/// Une défaillance de sauvegarde ou de vérification doit se voir : journal d'audit plateforme + log d'erreur.
async fn alert(ctl: &PgPool, action: &str, tenant_id: Option<Uuid>, backup_id: Uuid, error: &str) {
    tracing::error!(%backup_id, action, error, "ALERTE sauvegarde");
    let _ = sqlx::query("INSERT INTO platform_audit_logs (tenant_id, action, resource, resource_id, outcome, metadata) VALUES ($1,$2,'backup',$3,'failure',$4)")
        .bind(tenant_id)
        .bind(action)
        .bind(backup_id.to_string())
        .bind(serde_json::json!({ "error": error }))
        .execute(ctl)
        .await;
}

/// Sauvegarde une base : dump chiffré en flux → stockage de sauvegarde → catalogue.
pub async fn backup_one(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, t: &Target) -> Result<Uuid, AppError> {
    let id = Uuid::new_v4();
    sqlx::query("INSERT INTO backups (id, scope, tenant_id, status) VALUES ($1,$2,$3,'running')").bind(id).bind(t.scope.as_str()).bind(t.tenant_id).execute(ctl).await.map_err(db)?;
    let key = match t.tenant_id {
        Some(tid) => format!("backups/tenants/{tid}/{}-{id}.ecmbk", Utc::now().format("%Y%m%dT%H%M%SZ")),
        None => format!("backups/control/{}-{id}.ecmbk", Utc::now().format("%Y%m%dT%H%M%SZ")),
    };
    let result = async {
        let (conn, ring2) = (t.conn.clone(), ring.clone());
        let data = tokio::task::spawn_blocking(move || pg::dump_encrypted(&conn, &ring2, DEFAULT_CHUNK)).await.map_err(join)??;
        let sha: String = Sha256::digest(&data).iter().map(|b| format!("{b:02x}")).collect();
        let size = data.len() as i64;
        store.put(&key, data, "application/octet-stream").await?;
        Ok::<_, AppError>((sha, size))
    }
    .await;
    match result {
        Ok((sha, size)) => {
            sqlx::query("UPDATE backups SET status = 'succeeded', storage_key = $2, size_bytes = $3, sha256 = $4, key_id = $5, finished_at = now() WHERE id = $1")
                .bind(id)
                .bind(&key)
                .bind(size)
                .bind(sha)
                .bind(ring.active_id() as i32)
                .execute(ctl)
                .await
                .map_err(db)?;
            tracing::info!(backup_id = %id, scope = t.scope.as_str(), size, "sauvegarde réussie");
            Ok(id)
        }
        Err(e) => {
            sqlx::query("UPDATE backups SET status = 'failed', error = $2, finished_at = now() WHERE id = $1").bind(id).bind(e.to_string()).execute(ctl).await.map_err(db)?;
            alert(ctl, "platform.backup.failed", t.tenant_id, id, &e.to_string()).await;
            Err(e)
        }
    }
}

/// Sauvegarde les cibles « dues » : aucune sauvegarde réussie depuis `interval_hours`, ni échec récent (1 h), ni exécution en cours.
/// `force` ignore ces gardes (commande manuelle). Chaque cible est indépendante : un échec n'arrête pas les autres.
pub async fn run_due(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, targets: &[Target], interval_hours: i32, force: bool) -> Result<usize, AppError> {
    sqlx::query("UPDATE backups SET status = 'failed', error = 'interrompue (exécution restée en cours plus de 2 h)', finished_at = now() WHERE status = 'running' AND started_at < now() - interval '2 hours'")
        .execute(ctl)
        .await
        .map_err(db)?;
    let mut done = 0;
    for t in targets {
        let due: bool = if force {
            true
        } else {
            sqlx::query_scalar(
                "SELECT NOT EXISTS (SELECT 1 FROM backups WHERE scope = $1 AND tenant_id IS NOT DISTINCT FROM $2::uuid AND (
                     (status = 'succeeded' AND started_at > now() - make_interval(hours => $3))
                  OR (status = 'failed' AND started_at > now() - interval '1 hour')
                  OR (status = 'running' AND started_at > now() - interval '2 hours')))",
            )
            .bind(t.scope.as_str())
            .bind(t.tenant_id)
            .bind(interval_hours)
            .fetch_one(ctl)
            .await
            .map_err(db)?
        };
        if due && backup_one(ctl, store, ring, t).await.is_ok() {
            done += 1;
        }
    }
    Ok(done)
}

/// Applique la rétention par périmètre : supprime l'objet puis marque la ligne `pruned`.
pub async fn prune(ctl: &PgPool, store: &dyn ObjectStore, policy: &Policy) -> Result<usize, AppError> {
    let scopes: Vec<(String, Option<Uuid>)> = sqlx::query_as("SELECT DISTINCT scope, tenant_id FROM backups WHERE status = 'succeeded'").fetch_all(ctl).await.map_err(db)?;
    let mut pruned = 0;
    for (scope, tenant) in scopes {
        let rows: Vec<(Uuid, DateTime<Utc>, Option<String>)> =
            sqlx::query_as("SELECT id, started_at, storage_key FROM backups WHERE scope = $1 AND tenant_id IS NOT DISTINCT FROM $2::uuid AND status = 'succeeded'").bind(&scope).bind(tenant).fetch_all(ctl).await.map_err(db)?;
        let keep = select_to_keep(&rows.iter().map(|(id, at, _)| (*id, *at)).collect::<Vec<_>>(), policy);
        for (id, _, key) in rows.iter().filter(|(id, _, _)| !keep.contains(id)) {
            if let Some(k) = key {
                store.delete(k).await?;
            }
            sqlx::query("UPDATE backups SET status = 'pruned' WHERE id = $1").bind(*id).execute(ctl).await.map_err(db)?;
            pruned += 1;
        }
    }
    Ok(pruned)
}

fn scratch_name(prefix: &str) -> String {
    format!("{prefix}_{}", Uuid::new_v4().simple())
}

fn quote(name: &str) -> Result<String, AppError> {
    if !name.is_empty() && name.len() <= 63 && name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_') {
        Ok(format!("\"{name}\""))
    } else {
        Err(AppError::validation("database", "Nom de base : minuscules, chiffres et _ uniquement (63 max)."))
    }
}

async fn admin_pool(admin: &PgConn) -> Result<PgPool, AppError> {
    PgPoolOptions::new().max_connections(1).connect_with(admin.with_db("postgres").connect_options()).await.map_err(db)
}

async fn download(ctl: &PgPool, store: &dyn ObjectStore, backup_id: Uuid) -> Result<(String, Vec<u8>), AppError> {
    let row: Option<(String, String, Option<String>)> = sqlx::query_as("SELECT scope, status, storage_key FROM backups WHERE id = $1").bind(backup_id).fetch_optional(ctl).await.map_err(db)?;
    let (scope, status, key) = row.ok_or_else(|| AppError::NotFound("sauvegarde".into()))?;
    match (status.as_str(), key) {
        ("succeeded", Some(k)) => Ok((scope, store.get(&k).await?)),
        _ => Err(AppError::Conflict(format!("sauvegarde non restaurable (statut {status})"))),
    }
}

/// Restaure dans une NOUVELLE base `target_db` (jamais par-dessus une base existante). Procédure de reprise : voir le runbook.
pub async fn restore_into(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, admin: &PgConn, backup_id: Uuid, target_db: &str) -> Result<(), AppError> {
    let q = quote(target_db)?;
    let (_, data) = download(ctl, store, backup_id).await?;
    let pool = admin_pool(admin).await?;
    sqlx::query(&format!("CREATE DATABASE {q} ENCODING 'UTF8'")).execute(&pool).await.map_err(|e| AppError::Conflict(format!("création de la base cible impossible (existe-t-elle déjà ?) : {e}")))?;
    pool.close().await;
    let (conn, ring2) = (admin.with_db(target_db), ring.clone());
    let restored = tokio::task::spawn_blocking(move || pg::restore_encrypted(&conn, &ring2, &data)).await.map_err(join)?;
    if restored.is_err() {
        // Pas de base à moitié restaurée : on supprime ce que nous venons de créer.
        let pool = admin_pool(admin).await?;
        let _ = sqlx::query(&format!("DROP DATABASE IF EXISTS {q} WITH (FORCE)")).execute(&pool).await;
        pool.close().await;
    }
    restored
}

/// Restaure dans une base jetable, contrôle la structure, puis supprime la base. Le résultat est inscrit au catalogue.
pub async fn verify_one(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, admin: &PgConn, backup_id: Uuid) -> Result<(), AppError> {
    let tenant_id: Option<Uuid> = sqlx::query_scalar("SELECT tenant_id FROM backups WHERE id = $1").bind(backup_id).fetch_optional(ctl).await.map_err(db)?.flatten();
    let outcome = verify_inner(ctl, store, ring, admin, backup_id).await;
    match &outcome {
        Ok(()) => {
            sqlx::query("UPDATE backups SET verified_at = now(), verify_status = 'ok', verify_error = NULL WHERE id = $1").bind(backup_id).execute(ctl).await.map_err(db)?;
        }
        Err(e) => {
            sqlx::query("UPDATE backups SET verified_at = now(), verify_status = 'failed', verify_error = $2 WHERE id = $1").bind(backup_id).bind(e.to_string()).execute(ctl).await.map_err(db)?;
            alert(ctl, "platform.backup.verify_failed", tenant_id, backup_id, &e.to_string()).await;
        }
    }
    outcome
}

async fn verify_inner(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, admin: &PgConn, backup_id: Uuid) -> Result<(), AppError> {
    let (scope, data) = download(ctl, store, backup_id).await?;
    let name = scratch_name("ecm_verify");
    let q = quote(&name)?;
    let pool = admin_pool(admin).await?;
    sqlx::query(&format!("CREATE DATABASE {q} ENCODING 'UTF8'")).execute(&pool).await.map_err(db)?;
    let result = async {
        let (conn, ring2) = (admin.with_db(&name), ring.clone());
        tokio::task::spawn_blocking(move || pg::restore_encrypted(&conn, &ring2, &data)).await.map_err(join)??;
        let scratch = PgPoolOptions::new().max_connections(1).connect_with(admin.with_db(&name).connect_options()).await.map_err(db)?;
        let expected: &[&str] = if scope == "control" {
            &["tenants", "tenant_databases", "platform_users", "backups", "_sqlx_migrations"]
        } else {
            &["users", "students", "payments", "documents", "audit_logs", "_sqlx_migrations"]
        };
        let found: i64 = sqlx::query_scalar("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)").bind(expected.iter().map(|t| t.to_string()).collect::<Vec<String>>()).fetch_one(&scratch).await.map_err(db)?;
        let migrations: i64 = sqlx::query_scalar("SELECT count(*) FROM _sqlx_migrations WHERE success").fetch_one(&scratch).await.map_err(db)?;
        scratch.close().await;
        if found as usize != expected.len() || migrations == 0 {
            return Err(AppError::Internal(format!("restauration incomplète : {found}/{} tables attendues, {migrations} migrations", expected.len())));
        }
        Ok(())
    }
    .await;
    // La base jetable est toujours supprimée, succès ou non.
    let _ = sqlx::query(&format!("DROP DATABASE IF EXISTS {q} WITH (FORCE)")).execute(&pool).await;
    pool.close().await;
    result
}

/// Vérifie la dernière sauvegarde de chaque périmètre si elle n'a jamais été vérifiée ou l'a été il y a plus de `every_days` jours.
pub async fn verify_due(ctl: &PgPool, store: &dyn ObjectStore, ring: &KeyRing, admin: &PgConn, every_days: i32, max: usize) -> Result<usize, AppError> {
    let candidates: Vec<(Uuid,)> = sqlx::query_as(
        "SELECT id FROM (SELECT DISTINCT ON (scope, tenant_id) id, verified_at FROM backups WHERE status = 'succeeded' ORDER BY scope, tenant_id, started_at DESC) latest
          WHERE verified_at IS NULL OR verified_at < now() - make_interval(days => $1) LIMIT $2",
    )
    .bind(every_days)
    .bind(max as i64)
    .fetch_all(ctl)
    .await
    .map_err(db)?;
    let mut done = 0;
    for (id,) in candidates {
        let _ = verify_one(ctl, store, ring, admin, id).await;
        done += 1;
    }
    Ok(done)
}
