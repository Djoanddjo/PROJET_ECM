use axum::{
    extract::{Extension, Path, Query},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use ecm_core::{
    response::{Envelope, PageEnvelope},
    time::today_local,
};
use ecm_finance::{application::FinanceUseCases, domain::models::*, infrastructure::FinanceRepositorySqlx};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/fee-structures", get(list_fees).post(create_fee))
        .route("/invoices", get(list_invoices))
        .route("/invoices/generate", post(generate_invoice))
        .route("/invoices/{id}", get(get_invoice))
        .route("/invoices/{id}/cancel", post(cancel_invoice))
        .route("/payments", post(register_payment))
        .route("/payments/{id}/cancel", post(cancel_payment))
        .route("/payments/{id}/receipt", get(receipt))
}

type Res<T> = Result<Json<Envelope<T>>, ApiError>;

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

fn repo(ctx: &TenantContext) -> FinanceRepositorySqlx {
    FinanceRepositorySqlx::new(ctx.pool.clone())
}

#[derive(Deserialize)]
struct FeeQuery {
    academic_year_id: Option<Uuid>,
}

async fn list_fees(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(q): Query<FeeQuery>) -> Res<Vec<FeeStructure>> {
    u.require("finance.fee.read")?;
    let r = repo(&ctx);
    Ok(ok(FinanceUseCases::new(&r).list_fees(q.academic_year_id).await?))
}

async fn create_fee(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewFeeStructure>) -> Result<(StatusCode, Json<Envelope<FeeStructure>>), ApiError> {
    u.require("finance.fee.manage")?;
    let r = repo(&ctx);
    let f = FinanceUseCases::new(&r).create_fee(b).await?;
    audit(&ctx, &u, "finance.fee.create", "fee_structure", f.id, Some(&format!("{} {}", f.name, f.amount))).await;
    Ok((StatusCode::CREATED, ok(f)))
}

async fn list_invoices(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<InvoiceFilter>) -> Result<Json<PageEnvelope<Invoice>>, ApiError> {
    u.require("finance.invoice.read")?;
    let r = repo(&ctx);
    let (data, mut meta) = FinanceUseCases::new(&r).list_invoices(f, today_local()).await?;
    meta.request_id = rid();
    Ok(Json(PageEnvelope { data, meta }))
}

async fn get_invoice(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<InvoiceDetail> {
    u.require("finance.invoice.read")?;
    let r = repo(&ctx);
    Ok(ok(FinanceUseCases::new(&r).get_invoice(id).await?))
}

async fn generate_invoice(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<GenerateInvoice>) -> Result<(StatusCode, Json<Envelope<InvoiceDetail>>), ApiError> {
    u.require("finance.invoice.create")?;
    let r = repo(&ctx);
    let d = FinanceUseCases::new(&r).generate_invoice(b, today_local(), u.id).await?;
    audit(&ctx, &u, "finance.invoice.create", "invoice", d.invoice.id, Some(&format!("{} {}", d.invoice.number, d.invoice.total))).await;
    Ok((StatusCode::CREATED, ok(d)))
}

async fn cancel_invoice(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<CancelRequest>) -> Res<InvoiceDetail> {
    u.require("finance.invoice.cancel")?;
    let r = repo(&ctx);
    let d = FinanceUseCases::new(&r).cancel_invoice(id, b).await?;
    audit(&ctx, &u, "finance.invoice.cancel", "invoice", id, Some(&d.invoice.number)).await;
    Ok(ok(d))
}

/// 201 pour un nouvel encaissement ; 200 si `client_request_id` a déjà été traité (rejeu).
async fn register_payment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewPayment>) -> Result<(StatusCode, Json<Envelope<Payment>>), ApiError> {
    u.require("finance.payment.create")?;
    let r = repo(&ctx);
    let (p, created) = FinanceUseCases::new(&r).register_payment(b, today_local(), u.id).await?;
    if created {
        audit(&ctx, &u, "finance.payment.create", "payment", p.id, Some(&format!("{} {}", p.receipt_number, p.amount))).await;
    }
    Ok((if created { StatusCode::CREATED } else { StatusCode::OK }, ok(p)))
}

async fn cancel_payment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<CancelRequest>) -> Res<Payment> {
    u.require("finance.payment.cancel")?;
    let r = repo(&ctx);
    let p = FinanceUseCases::new(&r).cancel_payment(id, b, u.id).await?;
    audit(&ctx, &u, "finance.payment.cancel", "payment", id, Some(&p.receipt_number)).await;
    if let Err(e) = ecm_documents::service::invalidate_receipt(&ctx.pool, id).await {
        tracing::warn!(error = %e, "invalidation du reçu PDF impossible");
    }
    Ok(ok(p))
}

async fn receipt(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Receipt> {
    u.require("finance.payment.read")?;
    let r = repo(&ctx);
    Ok(ok(FinanceUseCases::new(&r).receipt(id).await?))
}
