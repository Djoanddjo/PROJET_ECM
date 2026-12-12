use async_trait::async_trait;
use chrono::NaiveDate;
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::{models::*, repository::AcademicRepository, rules};

pub struct AcademicRepositorySqlx {
    pool: PgPool,
}

impl AcademicRepositorySqlx {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn db(e: sqlx::Error) -> AppError {
    match e.as_database_error().and_then(|d| d.code()).as_deref() {
        Some("23505") => AppError::Conflict("Cet élément existe déjà.".into()),
        Some("23503") => AppError::validation("reference", "Référence inconnue."),
        Some("23514") => AppError::validation("value", "Valeur refusée par les contraintes."),
        _ => AppError::Internal(e.to_string()),
    }
}

const CLASS_SELECT: &str = "SELECT c.id, c.academic_year_id, c.campus_id, c.name, c.level, c.capacity,
    (SELECT count(*) FROM enrollments e WHERE e.class_id = c.id AND e.status = 'active') AS enrolled_count
    FROM classes c";

const ENROLLMENT_SELECT: &str = "SELECT e.id, e.student_id, s.student_number, s.first_name || ' ' || s.last_name AS student_name,
    e.class_id, c.name AS class_name, e.academic_year_id, e.status, e.enrolled_on, e.ended_on
    FROM enrollments e JOIN students s ON s.id = e.student_id JOIN classes c ON c.id = e.class_id";

const ASSIGNMENT_SELECT: &str = "SELECT cs.id, cs.class_id, c.name AS class_name, cs.subject_id, s.code AS subject_code, s.name AS subject_name,
    s.coefficient, cs.teacher_id,
    CASE WHEN t.id IS NULL THEN NULL ELSE t.first_name || ' ' || t.last_name END AS teacher_name, cs.weekly_hours
    FROM class_subjects cs JOIN classes c ON c.id = cs.class_id JOIN subjects s ON s.id = cs.subject_id
    LEFT JOIN teachers t ON t.id = cs.teacher_id";

const TEACHER_COLUMNS: &str = "id, user_id, first_name, last_name, email, phone, is_active";

fn like_pattern(q: &str) -> String {
    format!("%{}%", q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))
}

impl AcademicRepositorySqlx {
    async fn assignment_by_id(&self, id: Uuid) -> Result<ClassSubject, AppError> {
        sqlx::query_as(&format!("{ASSIGNMENT_SELECT} WHERE cs.id = $1"))
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(db)?
            .ok_or_else(|| AppError::NotFound("affectation".into()))
    }

    async fn enrollment_by_id(&self, id: Uuid) -> Result<Enrollment, AppError> {
        sqlx::query_as(&format!("{ENROLLMENT_SELECT} WHERE e.id = $1"))
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(db)?
            .ok_or_else(|| AppError::NotFound("inscription".into()))
    }
}

#[async_trait]
impl AcademicRepository for AcademicRepositorySqlx {
    async fn list_years(&self) -> Result<Vec<AcademicYear>, AppError> {
        sqlx::query_as("SELECT id, label, starts_on, ends_on, is_current FROM academic_years ORDER BY starts_on DESC")
            .fetch_all(&self.pool)
            .await
            .map_err(db)
    }

    async fn create_year(&self, y: &NewAcademicYear) -> Result<AcademicYear, AppError> {
        sqlx::query_as("INSERT INTO academic_years (label, starts_on, ends_on) VALUES ($1,$2,$3) RETURNING id, label, starts_on, ends_on, is_current")
            .bind(&y.label)
            .bind(y.starts_on)
            .bind(y.ends_on)
            .fetch_one(&self.pool)
            .await
            .map_err(db)
    }

    async fn set_current_year(&self, id: Uuid) -> Result<AcademicYear, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        sqlx::query("UPDATE academic_years SET is_current = FALSE WHERE is_current").execute(&mut *tx).await.map_err(db)?;
        let year: Option<AcademicYear> =
            sqlx::query_as("UPDATE academic_years SET is_current = TRUE WHERE id = $1 RETURNING id, label, starts_on, ends_on, is_current")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await
                .map_err(db)?;
        let year = year.ok_or_else(|| AppError::NotFound("année scolaire".into()))?; // rollback implicite
        tx.commit().await.map_err(db)?;
        Ok(year)
    }

    async fn list_campuses(&self) -> Result<Vec<Campus>, AppError> {
        sqlx::query_as("SELECT id, name, address, is_active FROM campuses ORDER BY name").fetch_all(&self.pool).await.map_err(db)
    }

    async fn create_campus(&self, c: &NewCampus) -> Result<Campus, AppError> {
        sqlx::query_as("INSERT INTO campuses (name, address) VALUES ($1,$2) RETURNING id, name, address, is_active")
            .bind(&c.name)
            .bind(&c.address)
            .fetch_one(&self.pool)
            .await
            .map_err(db)
    }

    async fn list_classes(&self, year: Option<Uuid>, campus: Option<Uuid>) -> Result<Vec<Class>, AppError> {
        sqlx::query_as(&format!(
            "{CLASS_SELECT} WHERE ($1::uuid IS NULL OR c.academic_year_id = $1) AND ($2::uuid IS NULL OR c.campus_id = $2) ORDER BY c.level, c.name"
        ))
        .bind(year)
        .bind(campus)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn get_class(&self, id: Uuid) -> Result<Option<Class>, AppError> {
        sqlx::query_as(&format!("{CLASS_SELECT} WHERE c.id = $1")).bind(id).fetch_optional(&self.pool).await.map_err(db)
    }

    async fn create_class(&self, c: &NewClass) -> Result<Class, AppError> {
        let (id,): (Uuid,) = sqlx::query_as("INSERT INTO classes (academic_year_id, campus_id, name, level, capacity) VALUES ($1,$2,$3,$4,$5) RETURNING id")
            .bind(c.academic_year_id)
            .bind(c.campus_id)
            .bind(&c.name)
            .bind(&c.level)
            .bind(c.capacity)
            .fetch_one(&self.pool)
            .await
            .map_err(db)?;
        self.get_class(id).await?.ok_or_else(|| AppError::Internal("classe introuvable après création".into()))
    }

    async fn list_subjects(&self) -> Result<Vec<Subject>, AppError> {
        sqlx::query_as("SELECT id, code, name, coefficient FROM subjects ORDER BY code").fetch_all(&self.pool).await.map_err(db)
    }

    async fn create_subject(&self, s: &NewSubject) -> Result<Subject, AppError> {
        sqlx::query_as("INSERT INTO subjects (code, name, coefficient) VALUES ($1,$2,$3) RETURNING id, code, name, coefficient")
            .bind(&s.code)
            .bind(&s.name)
            .bind(s.coefficient)
            .fetch_one(&self.pool)
            .await
            .map_err(db)
    }

    async fn enroll(&self, e: &NewEnrollment, today: NaiveDate) -> Result<Enrollment, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        // Ordre de verrouillage constant (classe puis élève) : pas d'interblocage, pas de dépassement de capacité concurrent.
        let class: Option<(Uuid, i32)> = sqlx::query_as("SELECT academic_year_id, capacity FROM classes WHERE id = $1 FOR UPDATE")
            .bind(e.class_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(db)?;
        let (year_id, capacity) = class.ok_or_else(|| AppError::NotFound("classe".into()))?;
        let student: Option<(String,)> = sqlx::query_as("SELECT status FROM students WHERE id = $1 FOR UPDATE")
            .bind(e.student_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(db)?;
        let (status,) = student.ok_or_else(|| AppError::NotFound("élève".into()))?;
        let (active,): (i64,) = sqlx::query_as("SELECT count(*) FROM enrollments WHERE class_id = $1 AND status = 'active'")
            .bind(e.class_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(db)?;
        rules::check_enrollment(&status, active, capacity)?;

        let inserted: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
            "INSERT INTO enrollments (student_id, class_id, academic_year_id, status, enrolled_on) VALUES ($1,$2,$3,'active',$4) RETURNING id",
        )
        .bind(e.student_id)
        .bind(e.class_id)
        .bind(year_id)
        .bind(today)
        .fetch_one(&mut *tx)
        .await;
        let (id,) = match inserted {
            Ok(r) => r,
            Err(err) if err.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => {
                return Err(AppError::Conflict("Cet élève est déjà inscrit pour cette année scolaire.".into()));
            }
            Err(err) => return Err(db(err)),
        };
        // Un élève admis devient actif dès sa première inscription (même base tenant, même transaction).
        sqlx::query("UPDATE students SET status = 'active', updated_at = now() WHERE id = $1 AND status = 'admitted'")
            .bind(e.student_id)
            .execute(&mut *tx)
            .await
            .map_err(db)?;
        tx.commit().await.map_err(db)?;
        self.enrollment_by_id(id).await
    }

    async fn list_enrollments(&self, f: &EnrollmentFilter) -> Result<Vec<Enrollment>, AppError> {
        sqlx::query_as(&format!(
            "{ENROLLMENT_SELECT} WHERE ($1::uuid IS NULL OR e.class_id = $1) AND ($2::uuid IS NULL OR e.student_id = $2)
               AND ($3::uuid IS NULL OR e.academic_year_id = $3) AND ($4::bool OR e.status = 'active')
             ORDER BY lower(s.last_name), lower(s.first_name), e.id LIMIT 500"
        ))
        .bind(f.class_id)
        .bind(f.student_id)
        .bind(f.academic_year_id)
        .bind(f.include_inactive)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn withdraw(&self, id: Uuid, today: NaiveDate) -> Result<Enrollment, AppError> {
        let res = sqlx::query("UPDATE enrollments SET status = 'withdrawn', ended_on = GREATEST($2, enrolled_on) WHERE id = $1 AND status = 'active'")
            .bind(id)
            .bind(today)
            .execute(&self.pool)
            .await
            .map_err(db)?;
        let e = self.enrollment_by_id(id).await?; // NotFound si l'identifiant n'existe pas
        if res.rows_affected() == 0 {
            return Err(AppError::Conflict("Cette inscription n'est plus active.".into()));
        }
        Ok(e)
    }

    async fn list_teachers(&self, q: Option<&str>, include_inactive: bool) -> Result<Vec<Teacher>, AppError> {
        let pattern = q.map(like_pattern);
        sqlx::query_as(&format!(
            "SELECT {TEACHER_COLUMNS} FROM teachers
              WHERE ($1::bool OR is_active) AND ($2::text IS NULL OR first_name ILIKE $2 OR last_name ILIKE $2 OR email ILIKE $2)
              ORDER BY lower(last_name), lower(first_name), id LIMIT 500"
        ))
        .bind(include_inactive)
        .bind(pattern)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn get_teacher(&self, id: Uuid) -> Result<Option<Teacher>, AppError> {
        sqlx::query_as(&format!("SELECT {TEACHER_COLUMNS} FROM teachers WHERE id = $1")).bind(id).fetch_optional(&self.pool).await.map_err(db)
    }

    async fn create_teacher(&self, t: &NewTeacher) -> Result<Teacher, AppError> {
        sqlx::query_as(&format!("INSERT INTO teachers (first_name, last_name, email, phone) VALUES ($1,$2,$3,$4) RETURNING {TEACHER_COLUMNS}"))
            .bind(&t.first_name)
            .bind(&t.last_name)
            .bind(&t.email)
            .bind(&t.phone)
            .fetch_one(&self.pool)
            .await
            .map_err(db)
    }

    async fn update_teacher(&self, id: Uuid, t: &UpdateTeacher) -> Result<Teacher, AppError> {
        sqlx::query_as(&format!(
            "UPDATE teachers SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name),
                    email = COALESCE($4, email), phone = COALESCE($5, phone), is_active = COALESCE($6, is_active), user_id = COALESCE($7, user_id), updated_at = now()
              WHERE id = $1 RETURNING {TEACHER_COLUMNS}"
        ))
        .bind(id)
        .bind(&t.first_name)
        .bind(&t.last_name)
        .bind(&t.email)
        .bind(&t.phone)
        .bind(t.is_active)
        .bind(t.user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(db)?
        .ok_or_else(|| AppError::NotFound("enseignant".into()))
    }

    async fn list_assignments(&self, f: &AssignmentFilter) -> Result<Vec<ClassSubject>, AppError> {
        sqlx::query_as(&format!(
            "{ASSIGNMENT_SELECT} WHERE ($1::uuid IS NULL OR cs.class_id = $1) AND ($2::uuid IS NULL OR cs.teacher_id = $2) ORDER BY c.name, s.code"
        ))
        .bind(f.class_id)
        .bind(f.teacher_id)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn assign(&self, a: &NewAssignment) -> Result<ClassSubject, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        if let Some(tid) = a.teacher_id {
            let t: Option<(bool,)> = sqlx::query_as("SELECT is_active FROM teachers WHERE id = $1 FOR SHARE").bind(tid).fetch_optional(&mut *tx).await.map_err(db)?;
            rules::check_teacher_assignable(t.ok_or_else(|| AppError::NotFound("enseignant".into()))?.0)?;
        }
        let inserted: Result<(Uuid,), sqlx::Error> =
            sqlx::query_as("INSERT INTO class_subjects (class_id, subject_id, teacher_id, weekly_hours) VALUES ($1,$2,$3,$4) RETURNING id")
                .bind(a.class_id)
                .bind(a.subject_id)
                .bind(a.teacher_id)
                .bind(a.weekly_hours)
                .fetch_one(&mut *tx)
                .await;
        let (id,) = match inserted {
            Ok(r) => r,
            Err(e) if e.as_database_error().and_then(|d| d.code()).as_deref() == Some("23505") => {
                return Err(AppError::Conflict("Cette matière est déjà affectée à cette classe.".into()));
            }
            Err(e) => return Err(db(e)),
        };
        tx.commit().await.map_err(db)?;
        self.assignment_by_id(id).await
    }

    async fn update_assignment(&self, id: Uuid, u: &UpdateAssignment) -> Result<ClassSubject, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        if let Some(tid) = u.teacher_id {
            let t: Option<(bool,)> = sqlx::query_as("SELECT is_active FROM teachers WHERE id = $1 FOR SHARE").bind(tid).fetch_optional(&mut *tx).await.map_err(db)?;
            rules::check_teacher_assignable(t.ok_or_else(|| AppError::NotFound("enseignant".into()))?.0)?;
        }
        let res = sqlx::query(
            "UPDATE class_subjects SET teacher_id = CASE WHEN $4 THEN NULL ELSE COALESCE($2, teacher_id) END,
                    weekly_hours = COALESCE($3, weekly_hours) WHERE id = $1",
        )
        .bind(id)
        .bind(u.teacher_id)
        .bind(u.weekly_hours)
        .bind(u.clear_teacher)
        .execute(&mut *tx)
        .await
        .map_err(db)?;
        if res.rows_affected() == 0 {
            return Err(AppError::NotFound("affectation".into()));
        }
        tx.commit().await.map_err(db)?;
        self.assignment_by_id(id).await
    }

    async fn remove_assignment(&self, id: Uuid) -> Result<(), AppError> {
        let res = sqlx::query("DELETE FROM class_subjects WHERE id = $1").bind(id).execute(&self.pool).await.map_err(db)?;
        if res.rows_affected() == 0 { Err(AppError::NotFound("affectation".into())) } else { Ok(()) }
    }
}
