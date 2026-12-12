use axum::{
    extract::{Extension, Path, Query},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use ecm_academic::{application::AcademicUseCases, domain::models::*, infrastructure::AcademicRepositorySqlx};
use ecm_core::{response::Envelope, time::today_local};
use ecm_tenancy::TenantContext;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::common::{audit, rid};
use crate::{errors::ApiError, middleware::authentication::Authenticated, state::AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/academic-years", get(list_years).post(create_year))
        .route("/academic-years/{id}/set-current", post(set_current_year))
        .route("/campuses", get(list_campuses).post(create_campus))
        .route("/classes", get(list_classes).post(create_class))
        .route("/classes/{id}", get(get_class))
        .route("/subjects", get(list_subjects).post(create_subject))
        .route("/enrollments", get(list_enrollments).post(enroll))
        .route("/enrollments/{id}/withdraw", post(withdraw))
        .route("/teachers", get(list_teachers).post(create_teacher))
        .route("/teachers/{id}", get(get_teacher).patch(update_teacher))
        .route("/class-subjects", get(list_assignments).post(assign))
        .route("/class-subjects/{id}", axum::routing::patch(update_assignment).delete(remove_assignment))
}

type Res<T> = Result<Json<Envelope<T>>, ApiError>;
type Created<T> = Result<(StatusCode, Json<Envelope<T>>), ApiError>;

fn ok<T: Serialize>(data: T) -> Json<Envelope<T>> {
    Json(Envelope::new(data, rid()))
}

fn created<T: Serialize>(data: T) -> (StatusCode, Json<Envelope<T>>) {
    (StatusCode::CREATED, ok(data))
}

// ---- années scolaires ----
async fn list_years(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated) -> Res<Vec<AcademicYear>> {
    u.require("academic.year.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_years().await?))
}

async fn create_year(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewAcademicYear>) -> Created<AcademicYear> {
    u.require("academic.year.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let y = AcademicUseCases::new(&repo).create_year(body).await?;
    audit(&ctx, &u, "academic.year.create", "academic_year", y.id, None).await;
    Ok(created(y))
}

async fn set_current_year(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<AcademicYear> {
    u.require("academic.year.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let y = AcademicUseCases::new(&repo).set_current_year(id).await?;
    audit(&ctx, &u, "academic.year.set_current", "academic_year", id, Some(&y.label)).await;
    Ok(ok(y))
}

// ---- campus ----
async fn list_campuses(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated) -> Res<Vec<Campus>> {
    u.require("academic.campus.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_campuses().await?))
}

async fn create_campus(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewCampus>) -> Created<Campus> {
    u.require("academic.campus.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let c = AcademicUseCases::new(&repo).create_campus(body).await?;
    audit(&ctx, &u, "academic.campus.create", "campus", c.id, None).await;
    Ok(created(c))
}

// ---- classes ----
#[derive(Deserialize)]
struct ClassFilter {
    academic_year_id: Option<Uuid>,
    campus_id: Option<Uuid>,
}

async fn list_classes(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<ClassFilter>) -> Res<Vec<Class>> {
    u.require("academic.class.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_classes(f.academic_year_id, f.campus_id).await?))
}

async fn get_class(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Class> {
    u.require("academic.class.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).get_class(id).await?))
}

async fn create_class(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewClass>) -> Created<Class> {
    u.require("academic.class.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let c = AcademicUseCases::new(&repo).create_class(body).await?;
    audit(&ctx, &u, "academic.class.create", "class", c.id, None).await;
    Ok(created(c))
}

// ---- matières ----
async fn list_subjects(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated) -> Res<Vec<Subject>> {
    u.require("academic.subject.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_subjects().await?))
}

async fn create_subject(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewSubject>) -> Created<Subject> {
    u.require("academic.subject.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let s = AcademicUseCases::new(&repo).create_subject(body).await?;
    audit(&ctx, &u, "academic.subject.create", "subject", s.id, None).await;
    Ok(created(s))
}

// ---- inscriptions ----
async fn list_enrollments(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<EnrollmentFilter>) -> Res<Vec<Enrollment>> {
    u.require("students.enrollment.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_enrollments(f).await?))
}

async fn enroll(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewEnrollment>) -> Created<Enrollment> {
    u.require("students.enrollment.create")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let e = AcademicUseCases::new(&repo).enroll(body, today_local()).await?;
    audit(&ctx, &u, "students.enrollment.create", "enrollment", e.id, Some(&e.class_name)).await;
    Ok(created(e))
}

async fn withdraw(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Enrollment> {
    u.require("students.enrollment.create")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let e = AcademicUseCases::new(&repo).withdraw(id, today_local()).await?;
    audit(&ctx, &u, "students.enrollment.withdraw", "enrollment", id, None).await;
    Ok(ok(e))
}

// ---- enseignants ----
#[derive(Deserialize)]
struct TeacherQuery {
    q: Option<String>,
    #[serde(default)]
    include_inactive: bool,
}

async fn list_teachers(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<TeacherQuery>) -> Res<Vec<Teacher>> {
    u.require("academic.teacher.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_teachers(f.q, f.include_inactive).await?))
}

async fn get_teacher(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Res<Teacher> {
    u.require("academic.teacher.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).get_teacher(id).await?))
}

async fn create_teacher(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewTeacher>) -> Created<Teacher> {
    u.require("academic.teacher.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let t = AcademicUseCases::new(&repo).create_teacher(body).await?;
    audit(&ctx, &u, "academic.teacher.create", "teacher", t.id, None).await;
    Ok(created(t))
}

async fn update_teacher(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(body): Json<UpdateTeacher>) -> Res<Teacher> {
    u.require("academic.teacher.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let activation = body.is_active;
    let t = AcademicUseCases::new(&repo).update_teacher(id, body).await?;
    let action = match activation {
        Some(true) => "academic.teacher.activate",
        Some(false) => "academic.teacher.deactivate",
        None => "academic.teacher.update",
    };
    audit(&ctx, &u, action, "teacher", id, None).await;
    Ok(ok(t))
}

// ---- affectations matière/classe/enseignant ----
async fn list_assignments(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Query(f): Query<AssignmentFilter>) -> Res<Vec<ClassSubject>> {
    u.require("academic.class.read")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    Ok(ok(AcademicUseCases::new(&repo).list_assignments(f).await?))
}

async fn assign(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Json(body): Json<NewAssignment>) -> Created<ClassSubject> {
    u.require("academic.assignment.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let a = AcademicUseCases::new(&repo).assign(body).await?;
    audit(&ctx, &u, "academic.assignment.create", "class_subject", a.id, Some(&a.subject_code)).await;
    Ok(created(a))
}

async fn update_assignment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>, Json(body): Json<UpdateAssignment>) -> Res<ClassSubject> {
    u.require("academic.assignment.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    let a = AcademicUseCases::new(&repo).update_assignment(id, body).await?;
    audit(&ctx, &u, "academic.assignment.update", "class_subject", id, None).await;
    Ok(ok(a))
}

async fn remove_assignment(Extension(ctx): Extension<TenantContext>, Authenticated(u): Authenticated, Path(id): Path<Uuid>) -> Result<StatusCode, ApiError> {
    u.require("academic.assignment.manage")?;
    let repo = AcademicRepositorySqlx::new(ctx.pool.clone());
    AcademicUseCases::new(&repo).remove_assignment(id).await?;
    audit(&ctx, &u, "academic.assignment.remove", "class_subject", id, None).await;
    Ok(StatusCode::NO_CONTENT)
}
