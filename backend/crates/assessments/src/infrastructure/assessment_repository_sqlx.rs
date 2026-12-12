use async_trait::async_trait;
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::{averages::ScoreRow, models::*, repository::AssessmentRepository};

pub struct AssessmentRepositorySqlx {
    pool: PgPool,
}

impl AssessmentRepositorySqlx {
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

const ASSESSMENT_SELECT: &str = "SELECT a.id, a.class_subject_id, cs.class_id, c.name AS class_name, s.code AS subject_code, s.name AS subject_name,
    cs.teacher_id, a.term_id, tm.name AS term_name, a.title, a.kind, a.max_score, a.weight, a.held_on, a.status,
    (SELECT count(*) FROM enrollments e WHERE e.class_id = cs.class_id AND e.status = 'active') AS enrolled_count,
    (SELECT count(*) FROM grades g JOIN enrollments e ON e.id = g.enrollment_id WHERE g.assessment_id = a.id AND e.status = 'active') AS graded_count
    FROM assessments a
    JOIN class_subjects cs ON cs.id = a.class_subject_id
    JOIN classes c ON c.id = cs.class_id
    JOIN subjects s ON s.id = cs.subject_id
    JOIN terms tm ON tm.id = a.term_id
    LEFT JOIN teachers t ON t.id = cs.teacher_id";

#[async_trait]
impl AssessmentRepository for AssessmentRepositorySqlx {
    async fn list_terms(&self, year: Option<Uuid>) -> Result<Vec<Term>, AppError> {
        sqlx::query_as("SELECT id, academic_year_id, name, starts_on, ends_on, position FROM terms WHERE ($1::uuid IS NULL OR academic_year_id = $1) ORDER BY starts_on, position")
            .bind(year)
            .fetch_all(&self.pool)
            .await
            .map_err(db)
    }

    async fn create_term(&self, t: &NewTerm) -> Result<Term, AppError> {
        sqlx::query_as(
            "INSERT INTO terms (academic_year_id, name, starts_on, ends_on, position)
             VALUES ($1, $2, $3, $4, COALESCE($5, (SELECT COALESCE(max(position), 0) + 1 FROM terms WHERE academic_year_id = $1)))
             RETURNING id, academic_year_id, name, starts_on, ends_on, position",
        )
        .bind(t.academic_year_id)
        .bind(&t.name)
        .bind(t.starts_on)
        .bind(t.ends_on)
        .bind(t.position)
        .fetch_one(&self.pool)
        .await
        .map_err(db)
    }

    async fn list_assessments(&self, f: &AssessmentFilter, only_user: Option<Uuid>) -> Result<Vec<Assessment>, AppError> {
        sqlx::query_as(&format!(
            "{ASSESSMENT_SELECT}
              WHERE ($1::uuid IS NULL OR a.class_subject_id = $1) AND ($2::uuid IS NULL OR a.term_id = $2)
                AND ($3::uuid IS NULL OR cs.class_id = $3) AND ($4::uuid IS NULL OR t.user_id = $4)
              ORDER BY a.held_on DESC, a.created_at DESC LIMIT 500"
        ))
        .bind(f.class_subject_id)
        .bind(f.term_id)
        .bind(f.class_id)
        .bind(only_user)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn get_assessment(&self, id: Uuid) -> Result<Option<Assessment>, AppError> {
        sqlx::query_as(&format!("{ASSESSMENT_SELECT} WHERE a.id = $1")).bind(id).fetch_optional(&self.pool).await.map_err(db)
    }

    async fn is_owner(&self, class_subject_id: Uuid, user_id: Uuid) -> Result<bool, AppError> {
        sqlx::query_scalar(
            "SELECT EXISTS (SELECT 1 FROM class_subjects cs JOIN teachers t ON t.id = cs.teacher_id
                             WHERE cs.id = $1 AND t.user_id = $2 AND t.is_active)",
        )
        .bind(class_subject_id)
        .bind(user_id)
        .fetch_one(&self.pool)
        .await
        .map_err(db)
    }

    async fn create_assessment(&self, a: &NewAssessment, created_by: Uuid) -> Result<Assessment, AppError> {
        let class_year: Option<(Uuid,)> = sqlx::query_as("SELECT c.academic_year_id FROM class_subjects cs JOIN classes c ON c.id = cs.class_id WHERE cs.id = $1")
            .bind(a.class_subject_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(db)?;
        let term_year: Option<(Uuid,)> = sqlx::query_as("SELECT academic_year_id FROM terms WHERE id = $1").bind(a.term_id).fetch_optional(&self.pool).await.map_err(db)?;
        let (cy, ty) = (
            class_year.ok_or_else(|| AppError::NotFound("matière de classe".into()))?.0,
            term_year.ok_or_else(|| AppError::NotFound("période".into()))?.0,
        );
        if cy != ty {
            return Err(AppError::Conflict("Cette période n'appartient pas à l'année scolaire de la classe.".into()));
        }
        let (id,): (Uuid,) = sqlx::query_as(
            "INSERT INTO assessments (class_subject_id, term_id, title, kind, max_score, weight, held_on, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        )
        .bind(a.class_subject_id)
        .bind(a.term_id)
        .bind(&a.title)
        .bind(a.kind.as_str())
        .bind(a.max_score)
        .bind(a.weight)
        .bind(a.held_on)
        .bind(created_by)
        .fetch_one(&self.pool)
        .await
        .map_err(db)?;
        self.get_assessment(id).await?.ok_or_else(|| AppError::Internal("évaluation introuvable après création".into()))
    }

    async fn roster_grades(&self, assessment_id: Uuid) -> Result<Vec<GradeRow>, AppError> {
        sqlx::query_as(
            "SELECT e.id AS enrollment_id, e.student_id, s.student_number, s.first_name || ' ' || s.last_name AS student_name,
                    g.score, COALESCE(g.absent, FALSE) AS absent, g.comment
               FROM assessments a
               JOIN class_subjects cs ON cs.id = a.class_subject_id
               JOIN enrollments e ON e.class_id = cs.class_id AND e.status = 'active'
               JOIN students s ON s.id = e.student_id
               LEFT JOIN grades g ON g.assessment_id = a.id AND g.enrollment_id = e.id
              WHERE a.id = $1
              ORDER BY lower(s.last_name), lower(s.first_name), e.id",
        )
        .bind(assessment_id)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }

    async fn save_grades(&self, assessment_id: Uuid, entered_by: Uuid, grades: &[GradeInput]) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        let row: Option<(String, Uuid)> = sqlx::query_as(
            "SELECT a.status, cs.class_id FROM assessments a JOIN class_subjects cs ON cs.id = a.class_subject_id WHERE a.id = $1 FOR UPDATE OF a",
        )
        .bind(assessment_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(db)?;
        let (status, class_id) = row.ok_or_else(|| AppError::NotFound("évaluation".into()))?;
        if status != "draft" {
            return Err(AppError::Conflict("Les résultats sont publiés : dépubliez l'évaluation avant de modifier les notes.".into()));
        }
        let ids: Vec<Uuid> = grades.iter().map(|g| g.enrollment_id).collect();
        let (valid,): (i64,) = sqlx::query_as("SELECT count(*) FROM enrollments WHERE class_id = $1 AND status = 'active' AND id = ANY($2)")
            .bind(class_id)
            .bind(&ids)
            .fetch_one(&mut *tx)
            .await
            .map_err(db)?;
        if valid != ids.len() as i64 {
            return Err(AppError::validation("grades", "Une inscription est inconnue ou inactive dans cette classe."));
        }
        for g in grades {
            if g.score.is_none() && !g.absent {
                sqlx::query("DELETE FROM grades WHERE assessment_id = $1 AND enrollment_id = $2").bind(assessment_id).bind(g.enrollment_id).execute(&mut *tx).await.map_err(db)?;
            } else {
                sqlx::query(
                    "INSERT INTO grades (assessment_id, enrollment_id, score, absent, comment, entered_by) VALUES ($1,$2,$3,$4,$5,$6)
                     ON CONFLICT (assessment_id, enrollment_id) DO UPDATE
                       SET score = EXCLUDED.score, absent = EXCLUDED.absent, comment = EXCLUDED.comment,
                           entered_by = EXCLUDED.entered_by, updated_at = now()",
                )
                .bind(assessment_id)
                .bind(g.enrollment_id)
                .bind(g.score)
                .bind(g.absent)
                .bind(&g.comment)
                .bind(entered_by)
                .execute(&mut *tx)
                .await
                .map_err(db)?;
            }
        }
        tx.commit().await.map_err(db)
    }

    async fn set_published(&self, id: Uuid, published: bool) -> Result<Assessment, AppError> {
        let mut tx = self.pool.begin().await.map_err(db)?;
        let row: Option<(String, Uuid)> = sqlx::query_as(
            "SELECT a.status, cs.class_id FROM assessments a JOIN class_subjects cs ON cs.id = a.class_subject_id WHERE a.id = $1 FOR UPDATE OF a",
        )
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(db)?;
        let (status, class_id) = row.ok_or_else(|| AppError::NotFound("évaluation".into()))?;
        if published {
            if status != "draft" {
                return Err(AppError::Conflict("Cette évaluation est déjà publiée.".into()));
            }
            let (active, missing): (i64, i64) = sqlx::query_as(
                "SELECT count(*), count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM grades g WHERE g.assessment_id = $2 AND g.enrollment_id = e.id))
                   FROM enrollments e WHERE e.class_id = $1 AND e.status = 'active'",
            )
            .bind(class_id)
            .bind(id)
            .fetch_one(&mut *tx)
            .await
            .map_err(db)?;
            if active == 0 {
                return Err(AppError::Conflict("Aucun élève inscrit dans cette classe.".into()));
            }
            if missing > 0 {
                return Err(AppError::Conflict(format!("{missing} élève(s) sans note ni absence : complétez la saisie avant de publier.")));
            }
        } else if status != "published" {
            return Err(AppError::Conflict("Cette évaluation n'est pas publiée.".into()));
        }
        sqlx::query("UPDATE assessments SET status = $2, published_at = CASE WHEN $3 THEN now() ELSE NULL END WHERE id = $1")
            .bind(id)
            .bind(if published { "published" } else { "draft" })
            .bind(published)
            .execute(&mut *tx)
            .await
            .map_err(db)?;
        tx.commit().await.map_err(db)?;
        self.get_assessment(id).await?.ok_or_else(|| AppError::NotFound("évaluation".into()))
    }

    async fn score_rows(&self, class_id: Uuid, term_id: Uuid) -> Result<Vec<ScoreRow>, AppError> {
        sqlx::query_as(
            "SELECT e.id AS enrollment_id, s.student_number, s.first_name || ' ' || s.last_name AS student_name,
                    cs.id AS class_subject_id, sb.code AS subject_code, sb.name AS subject_name, sb.coefficient,
                    a.weight, a.max_score, g.score, COALESCE(g.absent, FALSE) AS absent
               FROM assessments a
               JOIN class_subjects cs ON cs.id = a.class_subject_id
               JOIN subjects sb ON sb.id = cs.subject_id
               JOIN enrollments e ON e.class_id = cs.class_id AND e.status = 'active'
               JOIN students s ON s.id = e.student_id
               LEFT JOIN grades g ON g.assessment_id = a.id AND g.enrollment_id = e.id
              WHERE cs.class_id = $1 AND a.term_id = $2 AND a.status = 'published'",
        )
        .bind(class_id)
        .bind(term_id)
        .fetch_all(&self.pool)
        .await
        .map_err(db)
    }
}
