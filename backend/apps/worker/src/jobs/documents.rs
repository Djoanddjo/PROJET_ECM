use ecm_documents::worker::process_tenant;
use ecm_storage::ObjectStore;
use ecm_tenancy::TenantDatabaseProvider;
use sqlx::PgPool;
use uuid::Uuid;

/// Parcourt les établissements actifs et génère leurs documents en attente (jusqu'à 20 par établissement et par passe).
/// Un établissement injoignable est journalisé puis ignoré : il ne bloque jamais les autres.
pub async fn run(control: &PgPool, provider: &TenantDatabaseProvider, store: &dyn ObjectStore) -> usize {
    let tenants: Vec<(Uuid, String, String)> = match sqlx::query_as("SELECT id, slug, name FROM tenants WHERE status = 'active' ORDER BY slug").fetch_all(control).await {
        Ok(t) => t,
        Err(e) => {
            tracing::error!(error = %e, "liste des établissements");
            return 0;
        }
    };
    let mut total = 0;
    for (id, slug, name) in tenants {
        let ctx = match provider.context_for_slug(&slug).await {
            Ok(c) => c,
            Err(e) => {
                tracing::warn!(%slug, error = %e, "établissement ignoré");
                continue;
            }
        };
        match process_tenant(&ctx.pool, id, &name, store, 20).await {
            Ok(n) => total += n,
            Err(e) => tracing::warn!(%slug, error = %e, "génération de documents"),
        }
    }
    total
}
