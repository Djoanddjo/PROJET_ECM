use axum::{
    extract::{Extension, Path, Query},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use ecm_audit::{record, AuditEvent, Outcome};
use ecm_auth::AuthUser;
use ecm_core::{
    response::{Envelope, PageEnvelope},
    time::today_local,
};
use ecm_students::{
    application::{dto::*, use_cases::StudentUseCases},
    infrastructure::repositories::StudentRepositorySqlx,
};
use ecm_tenancy::TenantContext;
use uuid::Uuid;

use crate::{
    errors::ApiError,
    middleware::{authentication::Authenticated, request_id::REQUEST_ID},
    state::AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/students", get(list).post(create))
        .route("/students/{id}", get(get_one).patch(update))
        .route("/students/{id}/status", post(change_status))
}

fn rid() -> Option<String> {
    REQUEST_ID.try_with(|v| v.clone()).ok()
}

async fn audit(ctx: &TenantContext, user: &AuthUser, action: &str, student_id: Uuid, detail: Option<&str>) {
    let request_id = rid();
    let event = AuditEvent {
        tenant_id: ctx.tenant_id,
        actor_id: Some(user.id),
        action,
        resource: "student",
        resource_id: Some(student_id.to_string()),
        outcome: Outcome::Success,
        request_id: request_id.as_deref(),
        ip: None,
        detail,
    };
    if let Err(e) = record(&ctx.pool, &event).await {
        tracing::warn!(error = %e, "écriture d'audit impossible");
    }
}

async fn list(
    Extension(ctx): Extension<TenantContext>,
    Authenticated(user): Authenticated,
    Query(q): Query<ListStudentsQuery>,
) -> Result<Json<PageEnvelope<StudentResponse>>, ApiError> {
    user.require("students.student.read")?;
    let repo = StudentRepositorySqlx::new(ctx.pool.clone());
    let (data, mut meta) = StudentUseCases::new(&repo).list(q).await?;
    meta.request_id = rid();
    Ok(Json(PageEnvelope { data, meta }))
}

async fn get_one(
    Extension(ctx): Extension<TenantContext>,
    Authenticated(user): Authenticated,
    Path(id): Path<Uuid>,
) -> Result<Json<Envelope<StudentResponse>>, ApiError> {
    user.require("students.student.read")?;
    let repo = StudentRepositorySqlx::new(ctx.pool.clone());
    Ok(Json(Envelope::new(StudentUseCases::new(&repo).get(id).await?, rid())))
}

async fn create(
    Extension(ctx): Extension<TenantContext>,
    Authenticated(user): Authenticated,
    Json(body): Json<CreateStudentDto>,
) -> Result<(StatusCode, Json<Envelope<StudentResponse>>), ApiError> {
    user.require("students.student.create")?;
    let repo = StudentRepositorySqlx::new(ctx.pool.clone());
    let created = StudentUseCases::new(&repo).create(body, today_local()).await?;
    audit(&ctx, &user, "students.student.create", created.id, None).await;
    Ok((StatusCode::CREATED, Json(Envelope::new(created, rid()))))
}

async fn update(
    Extension(ctx): Extension<TenantContext>,
    Authenticated(user): Authenticated,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateStudentDto>,
) -> Result<Json<Envelope<StudentResponse>>, ApiError> {
    user.require("students.student.update")?;
    let repo = StudentRepositorySqlx::new(ctx.pool.clone());
    let updated = StudentUseCases::new(&repo).update(id, body, today_local()).await?;
    audit(&ctx, &user, "students.student.update", id, None).await;
    Ok(Json(Envelope::new(updated, rid())))
}

async fn change_status(
    Extension(ctx): Extension<TenantContext>,
    Authenticated(user): Authenticated,
    Path(id): Path<Uuid>,
    Json(body): Json<ChangeStatusDto>,
) -> Result<Json<Envelope<StudentResponse>>, ApiError> {
    user.require("students.student.update")?;
    let repo = StudentRepositorySqlx::new(ctx.pool.clone());
    let new_status = body.status;
    let updated = StudentUseCases::new(&repo).change_status(id, body).await?;
    audit(&ctx, &user, "students.student.status_change", id, Some(new_status.as_str())).await;
    Ok(Json(Envelope::new(updated, rid())))
}
