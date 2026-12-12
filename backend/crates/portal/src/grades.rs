//! Notes visibles par les familles : uniquement les évaluations **publiées**, moyennes calculées par le même domaine que les bulletins.
use chrono::NaiveDate;
use ecm_assessments::{domain::averages::compute_averages, domain::repository::AssessmentRepository, infrastructure::AssessmentRepositorySqlx};
use ecm_core::error::AppError;
use rust_decimal::Decimal;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

#[derive(Debug, Serialize, sqlx::FromRow, Clone)]
pub struct AssessmentGrade {
    #[serde(skip)]
    pub subject_code: String,
    pub title: String,
    pub kind: String,
    pub held_on: NaiveDate,
    pub max_score: Decimal,
    pub weight: Decimal,
    pub score: Option<Decimal>,
    pub absent: bool,
    pub comment: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SubjectBlock {
    pub subject_code: String,
    pub subject_name: String,
    pub coefficient: Decimal,
    pub average: Option<Decimal>,
    pub assessments: Vec<AssessmentGrade>,
}

#[derive(Debug, Serialize)]
pub struct ChildGrades {
    pub term_id: Uuid,
    pub class_name: String,
    pub subjects: Vec<SubjectBlock>,
    pub overall: Option<Decimal>,
    pub rank: Option<u32>,
    pub class_size: usize,
}

pub async fn child_grades(pool: &PgPool, student_id: Uuid, term_id: Uuid) -> Result<ChildGrades, AppError> {
    let enr: Option<(Uuid, Uuid, String)> = sqlx::query_as(
        "SELECT e.id, e.class_id, c.name FROM enrollments e JOIN classes c ON c.id = e.class_id JOIN terms t ON t.academic_year_id = e.academic_year_id
          WHERE e.student_id = $1 AND t.id = $2 AND e.status = 'active'",
    )
    .bind(student_id)
    .bind(term_id)
    .fetch_optional(pool)
    .await
    .map_err(db)?;
    let (enrollment_id, class_id, class_name) = enr.ok_or_else(|| AppError::NotFound("inscription active pour cette période".into()))?;

    let averages = compute_averages(&AssessmentRepositorySqlx::new(pool.clone()).score_rows(class_id, term_id).await?);
    let class_size = averages.iter().filter(|a| a.overall.is_some()).count();
    let me = averages.into_iter().find(|a| a.enrollment_id == enrollment_id);

    let details: Vec<AssessmentGrade> = sqlx::query_as(
        "SELECT sb.code AS subject_code, a.title, a.kind, a.held_on, a.max_score, a.weight, g.score, COALESCE(g.absent, FALSE) AS absent, g.comment
           FROM class_subjects cs
           JOIN assessments a ON a.class_subject_id = cs.id AND a.status = 'published' AND a.term_id = $2
           JOIN subjects sb ON sb.id = cs.subject_id
           LEFT JOIN grades g ON g.assessment_id = a.id AND g.enrollment_id = $3
          WHERE cs.class_id = $1 ORDER BY sb.code, a.held_on, a.created_at",
    )
    .bind(class_id)
    .bind(term_id)
    .bind(enrollment_id)
    .fetch_all(pool)
    .await
    .map_err(db)?;

    let (subjects, overall, rank) = match me {
        Some(m) => (
            m.subjects
                .into_iter()
                .map(|s| SubjectBlock {
                    assessments: details.iter().filter(|d| d.subject_code == s.subject_code).cloned().collect(),
                    subject_code: s.subject_code,
                    subject_name: s.subject_name,
                    coefficient: s.coefficient,
                    average: s.average,
                })
                .collect(),
            m.overall,
            m.rank,
        ),
        None => (vec![], None, None),
    };
    Ok(ChildGrades { term_id, class_name, subjects, overall, rank, class_size })
}
