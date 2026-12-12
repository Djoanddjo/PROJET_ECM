//! Portail parent/élève : lecture seule, strictement limitée aux élèves liés au compte connecté.
use axum::{
    extract::{Extension, Path, Query, State},
    http::StatusCode,
    response::Response,
    routing::{get, post},
    Json, Router,
};
use ecm_core::{error::AppError, response::Envelope, time::today_local};
use ecm_documents::{models::Document, service};
use ecm_finance::{
    domain::{models::{InvoiceDetail, InvoiceFilter}, repository::FinanceRepository},
    infrastructure::FinanceRepositorySqlx,
};
use ecm_portal::{
    access::{self, Access, ChildSummary},
    grades::{self, ChildGrades},
};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{common::rid, documents::serve};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/portal/children", get(children))
        .route("/portal/children/{student_id}/grades", get(child_grades))
        .route("/portal/children/{student_id}/invoices", get(child_invoices))
        .route("/portal/children/{student_id}/report-cards", post(report_card))
        .route("/portal/children/{student_id}/receipts", post(receipt))
        .route("/portal/documents/{id}", get(get_document))
        .route("/portal/documents/{id}/download", get(download_document))
}

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

fn status_for(d: &Document) -> StatusCode {
    if d.status == "ready" { StatusCode::OK } else { StatusCode::ACCEPTED }
}

async fn child_access(ctx: &TenantContext, user: &ecm_auth::AuthUser, student_id: Uuid) -> Result<Access, ApiError> {
    user.require("portal.access")?;
    Ok(access::ensure_child(&ctx.pool, user.id, student_id).await?)
}

async fn children(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated) -> Result<Json<Envelope<Vec<ChildSummary>>>, ApiError> {
    u.require("portal.access")?;
    Ok(ok(access::children_of(&ctx.pool, u.id).await?))
}

#[derive(Deserialize)]
struct TermQuery {
    term_id: Uuid,
}

async fn child_grades(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(student_id): Path<Uuid>, Query(q): Query<TermQuery>) -> Result<Json<Envelope<ChildGrades>>, ApiError> {
    child_access(&ctx, &u, student_id).await?;
    Ok(ok(grades::child_grades(&ctx.pool, student_id, q.term_id).await?))
}

/// Facturation : réservée aux responsables (l'élève ne la voit pas) ; factures émises et paiements validés seulement.
async fn child_invoices(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(student_id): Path<Uuid>) -> Result<Json<Envelope<Vec<InvoiceDetail>>>, ApiError> {
    if !child_access(&ctx, &u, student_id).await?.guardian {
        return Err(AppError::Forbidden.into());
    }
    let repo = FinanceRepositorySqlx::new(ctx.pool.clone());
    let (items, _) = repo.list_invoices(&InvoiceFilter { student_id: Some(student_id), ..Default::default() }, 1, 50, today_local()).await?;
    let mut out = Vec::new();
    for i in items.into_iter().filter(|i| i.status == "issued") {
        if let Some(mut d) = repo.get_invoice(i.id).await? {
            d.payments.retain(|p| p.status == "validated");
            out.push(d);
        }
    }
    Ok(ok(out))
}

#[derive(Deserialize)]
struct ReportCardRequest {
    term_id: Uuid,
}

async fn report_card(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(student_id): Path<Uuid>, Json(b): Json<ReportCardRequest>) -> Result<(StatusCode, Json<Envelope<Document>>), ApiError> {
    child_access(&ctx, &u, student_id).await?;
    let enrollment_id = access::enrollment_for_term(&ctx.pool, student_id, b.term_id).await?;
    let d = service::request_report_card(&ctx.pool, enrollment_id, b.term_id, false, u.id).await?;
    Ok((status_for(&d), ok(d)))
}

#[derive(Deserialize)]
struct ReceiptRequest {
    payment_id: Uuid,
}

async fn receipt(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(student_id): Path<Uuid>, Json(b): Json<ReceiptRequest>) -> Result<(StatusCode, Json<Envelope<Document>>), ApiError> {
    if !child_access(&ctx, &u, student_id).await?.guardian {
        return Err(AppError::Forbidden.into());
    }
    if !access::payment_belongs_to(&ctx.pool, b.payment_id, student_id).await? {
        return Err(AppError::NotFound("paiement".into()).into());
    }
    let d = service::request_receipt(&ctx.pool, b.payment_id, false, u.id).await?;
    Ok((status_for(&d), ok(d)))
}

/// Un document n'est visible que si l'élève auquel il appartient est lié au compte ; les reçus restent réservés aux responsables.
async fn owned_document(ctx: &TenantContext, u: &ecm_auth::AuthUser, id: Uuid) -> Result<Document, ApiError> {
    u.require("portal.access")?;
    let d = service::get(&ctx.pool, id).await?;
    let student_id = access::document_student(&ctx.pool, &d.kind, d.enrollment_id, d.payment_id).await?;
    let a = access::ensure_child(&ctx.pool, u.id, student_id).await?;
    if d.kind == "receipt" && !a.guardian {
        return Err(AppError::NotFound("document".into()).into());
    }
    Ok(d)
}

async fn get_document(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<Json<Envelope<Document>>, ApiError> {
    Ok(ok(owned_document(&ctx, &u, id).await?))
}

async fn download_document(State(state): State<AppState>, Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<Response, ApiError> {
    let d = owned_document(&ctx, &u, id).await?;
    serve(&state, &ctx, &u, d).await
}
