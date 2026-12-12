use axum::{
    extract::{Extension, Path, Query},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use ecm_assessments::{
    application::{Actor, AssessmentUseCases},
    domain::{averages::StudentAverages, models::*},
    infrastructure::AssessmentRepositorySqlx,
};
use ecm_auth::AuthUser;
use ecm_core::response::Envelope;
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/terms", get(list_terms).post(create_term))
        .route("/assessments", get(list_assessments).post(create_assessment))
        .route("/assessments/{id}", get(get_assessment))
        .route("/assessments/{id}/grades", get(get_grades).put(save_grades))
        .route("/assessments/{id}/publish", post(publish))
        .route("/assessments/{id}/unpublish", post(unpublish))
        .route("/classes/{id}/averages", get(averages))
}

type Res<T> = Result<Json<Envelope<T>>, ApiError>;

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

fn actor(u: &AuthUser) -> Actor {
    Actor { user_id: u.id, view_all: u.can("assessments.assessment.view_all"), manage_all: u.can("assessments.assessment.manage_all") }
}

fn repo(ctx: &TenantContext) -> AssessmentRepositorySqlx {
    AssessmentRepositorySqlx::new(ctx.pool.clone())
}

// ---- périodes ----
#[derive(Deserialize)]
struct TermQuery {
    academic_year_id: Option<Uuid>,
}

async fn list_terms(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(q): Query<TermQuery>) -> Res<Vec<Term>> {
    u.require("academic.term.read")?;
    let r = repo(&ctx);
    Ok(ok(AssessmentUseCases::new(&r).list_terms(q.academic_year_id).await?))
}

async fn create_term(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewTerm>) -> Result<(StatusCode, Json<Envelope<Term>>), ApiError> {
    u.require("academic.term.manage")?;
    let r = repo(&ctx);
    let t = AssessmentUseCases::new(&r).create_term(b).await?;
    audit(&ctx, &u, "academic.term.create", "term", t.id, None).await;
    Ok((StatusCode::CREATED, ok(t)))
}

// ---- évaluations ----
async fn list_assessments(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<AssessmentFilter>) -> Res<Vec<Assessment>> {
    u.require("assessments.assessment.read")?;
    let r = repo(&ctx);
    Ok(ok(AssessmentUseCases::new(&r).list_assessments(&actor(&u), f).await?))
}

async fn get_assessment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Assessment> {
    u.require("assessments.assessment.read")?;
    let r = repo(&ctx);
    Ok(ok(AssessmentUseCases::new(&r).get_assessment(&actor(&u), id).await?))
}

async fn create_assessment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(b): Json<NewAssessment>) -> Result<(StatusCode, Json<Envelope<Assessment>>), ApiError> {
    u.require("assessments.assessment.create")?;
    let r = repo(&ctx);
    let a = AssessmentUseCases::new(&r).create_assessment(&actor(&u), b).await?;
    audit(&ctx, &u, "assessments.assessment.create", "assessment", a.id, Some(&a.title)).await;
    Ok((StatusCode::CREATED, ok(a)))
}

// ---- notes ----
async fn get_grades(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Vec<GradeRow>> {
    u.require("assessments.grade.read")?;
    let r = repo(&ctx);
    Ok(ok(AssessmentUseCases::new(&r).grades(&actor(&u), id).await?))
}

async fn save_grades(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(b): Json<SaveGrades>) -> Res<Vec<GradeRow>> {
    u.require("assessments.grade.create")?;
    let r = repo(&ctx);
    let n = b.grades.len().to_string();
    let rows = AssessmentUseCases::new(&r).save_grades(&actor(&u), id, b).await?;
    audit(&ctx, &u, "assessments.grades.save", "assessment", id, Some(&format!("{n} lignes"))).await;
    Ok(ok(rows))
}

async fn publish(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Assessment> {
    u.require("assessments.assessment.publish")?;
    let r = repo(&ctx);
    let a = AssessmentUseCases::new(&r).set_published(&actor(&u), id, true).await?;
    audit(&ctx, &u, "assessments.assessment.publish", "assessment", id, None).await;
    Ok(ok(a))
}

async fn unpublish(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Assessment> {
    u.require("assessments.assessment.publish")?;
    let r = repo(&ctx);
    let a = AssessmentUseCases::new(&r).set_published(&actor(&u), id, false).await?;
    audit(&ctx, &u, "assessments.assessment.unpublish", "assessment", id, None).await;
    Ok(ok(a))
}

// ---- moyennes ----
#[derive(Deserialize)]
struct AvgQuery {
    term_id: Uuid,
}

async fn averages(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(class_id): Path<Uuid>, Query(q): Query<AvgQuery>) -> Res<Vec<StudentAverages>> {
    u.require("assessments.grade.read")?;
    let r = repo(&ctx);
    Ok(ok(AssessmentUseCases::new(&r).averages(&actor(&u), class_id, q.term_id).await?))
}
