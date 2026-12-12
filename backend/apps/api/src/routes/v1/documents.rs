use axum::{
    extract::{Extension, Path, State},
    http::{header, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use ecm_auth::AuthUser;
use ecm_core::{error::AppError, response::Envelope};
use ecm_documents::{models::Document, service};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/documents/receipts", post(request_receipt))
        .route("/documents/report-cards", post(request_report_card))
        .route("/documents/report-cards/class", post(request_class_report_cards))
        .route("/documents/{id}", get(get_document))
        .route("/documents/{id}/download", get(download))
}

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

/// 200 si le fichier est prêt, 202 s'il reste à générer.
fn status_for(d: &Document) -> StatusCode {
    if d.status == "ready" { StatusCode::OK } else { StatusCode::ACCEPTED }
}

/// Reçus : droit de lecture des paiements. Bulletins : droit sur les notes ET vue d'ensemble (direction/administration).
fn ensure_access(u: &AuthUser, kind: &str) -> Result<(), AppError> {
    if kind == "receipt" {
        return u.require("finance.payment.read");
    }
    u.require("assessments.grade.read")?;
    if u.can("assessments.assessment.view_all") || u.can("assessments.assessment.manage_all") { Ok(()) } else { Err(AppError::Forbidden) }
}

#[derive(Deserialize)]
struct ReceiptRequest {
    payment_id: Uuid,
    #[serde(default)]
    regenerate: bool,
}

#[derive(Deserialize)]
struct ReportCardRequest {
    enrollment_id: Uuid,
    term_id: Uuid,
    #[serde(default)]
    regenerate: bool,
}

#[derive(Deserialize)]
struct ClassReportCardsRequest {
    class_id: Uuid,
    term_id: Uuid,
    #[serde(default)]
    regenerate: bool,
}

async fn request_receipt(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<ReceiptRequest>) -> Result<(StatusCode, Json<Envelope<Document>>), ApiError> {
    ensure_access(&u, "receipt")?;
    let d = service::request_receipt(&ctx.pool, b.payment_id, b.regenerate, u.id).await?;
    Ok((status_for(&d), ok(d)))
}

async fn request_report_card(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<ReportCardRequest>) -> Result<(StatusCode, Json<Envelope<Document>>), ApiError> {
    ensure_access(&u, "report_card")?;
    let d = service::request_report_card(&ctx.pool, b.enrollment_id, b.term_id, b.regenerate, u.id).await?;
    Ok((status_for(&d), ok(d)))
}

async fn request_class_report_cards(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<ClassReportCardsRequest>) -> Result<(StatusCode, Json<Envelope<Vec<Document>>>), ApiError> {
    ensure_access(&u, "report_card")?;
    let docs = service::request_class_report_cards(&ctx.pool, b.class_id, b.term_id, b.regenerate, u.id).await?;
    audit(&ctx, &u, "documents.report_cards.request", "class", b.class_id, Some(&format!("{} bulletins", docs.len()))).await;
    Ok((StatusCode::ACCEPTED, ok(docs)))
}

async fn get_document(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<Document>>, ApiError> {
    let d = service::get(&ctx.pool, id).await?;
    ensure_access(&u, &d.kind)?;
    Ok(ok(d))
}

/// Téléchargement servi par l'API (contrôle d'accès à chaque appel) ; la clé de stockage vient de la base, jamais du client.
async fn download(State(state): State<AppState>, Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<Response, ApiError> {
    let d = service::get(&ctx.pool, id).await?;
    ensure_access(&u, &d.kind)?;
    serve(&state, &ctx, &u, d).await
}

/// Envoie le PDF (partagé avec le portail, qui contrôle l'accès à sa manière).
pub(crate) async fn serve(state: &AppState, ctx: &TenantContext, u: &AuthUser, d: Document) -> Result<Response, ApiError> {
    // Seul un document « ready » est servi : un reçu en cours de régénération (paiement annulé) n'est plus téléchargeable.
    let key = match (d.status.as_str(), d.storage_key.as_deref()) {
        ("ready", Some(k)) => k.to_owned(),
        _ => return Err(AppError::Conflict("Le document n'est pas encore disponible.".into()).into()),
    };
    // Défense en profondeur : une clé hors du préfixe de l'établissement ne doit jamais être servie.
    if !key.starts_with(&format!("tenants/{}/", ctx.tenant_id)) {
        return Err(AppError::Internal("clé de stockage hors du périmètre de l'établissement".into()).into());
    }
    let bytes = state.store.get(&key).await?;
    if d.kind == "report_card" {
        audit(ctx, u, "documents.document.download", "document", d.id, Some(&d.filename)).await;
    }
    let disposition = format!("attachment; filename=\"{}\"", d.filename.replace('"', ""));
    let mut res = (StatusCode::OK, bytes).into_response();
    let h = res.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/pdf"));
    h.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&disposition).map_err(|e| AppError::Internal(e.to_string()))?);
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("private, no-store"));
    h.insert("x-content-type-options", HeaderValue::from_static("nosniff"));
    Ok(res)
}
