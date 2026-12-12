use async_trait::async_trait;
use ecm_core::error::AppError;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    domain::{
        entities::Student,
        repositories::{ListFilter, StudentRepository},
        value_objects::StudentNumber,
    },
    infrastructure::{mappers::student_mapper::to_entity, persistence::student_model::StudentRow},
};

const COLUMNS: &str = "id, student_number, first_name, last_name, birth_date, gender, status";
// $1 = statut (NULL → tous sauf archivés), $2 = motif ILIKE (NULL → aucun filtre texte)
const FILTER: &str = "((($1::text IS NULL) AND status <> 'archived') OR status = $1)
    AND ($2::text IS NULL OR first_name ILIKE $2 OR last_name ILIKE $2 OR student_number ILIKE $2)";

pub struct StudentRepositorySqlx {
    pool: PgPool,
}

impl StudentRepositorySqlx {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn db(e: sqlx::Error) -> AppError {
    AppError::Internal(e.to_string())
}

fn like_pattern(q: &str) -> String {
    format!("%{}%", q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))
}

#[async_trait]
impl StudentRepository for StudentRepositorySqlx {
    async fn next_number(&self, year: i32) -> Result<StudentNumber, AppError> {
        let (n,): (i32,) = sqlx::query_as(
            "INSERT INTO student_number_sequences (year, last_value) VALUES ($1, 1)
             ON CONFLICT (year) DO UPDATE SET last_value = student_number_sequences.last_value + 1
             RETURNING last_value",
        )
        .bind(year)
        .fetch_one(&self.pool)
        .await
        .map_err(db)?;
        StudentNumber::new(year, n as u32)
    }

    async fn insert(&self, s: &Student) -> Result<(), AppError> {
        sqlx::query(
            "INSERT INTO students (id, student_number, first_name, last_name, birth_date, gender, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7)",
        )
        .bind(s.id)
        .bind(s.number.as_str())
        .bind(&s.first_name)
        .bind(&s.last_name)
        .bind(s.birth_date)
        .bind(s.gender.map(|g| g.as_str()))
        .bind(s.status.as_str())
        .execute(&self.pool)
        .await
        .map(|_| ())
        .map_err(|e| match e.as_database_error().and_then(|d| d.code()).as_deref() {
            Some("23505") => AppError::Conflict("Ce matricule existe déjà.".into()),
            _ => db(e),
        })
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<Student>, AppError> {
        let row: Option<StudentRow> = sqlx::query_as(&format!("SELECT {COLUMNS} FROM students WHERE id = $1"))
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(db)?;
        row.map(to_entity).transpose()
    }

    async fn update(&self, s: &Student) -> Result<(), AppError> {
        let res = sqlx::query(
            "UPDATE students SET first_name=$2, last_name=$3, birth_date=$4, gender=$5, status=$6, updated_at=now() WHERE id=$1",
        )
        .bind(s.id)
        .bind(&s.first_name)
        .bind(&s.last_name)
        .bind(s.birth_date)
        .bind(s.gender.map(|g| g.as_str()))
        .bind(s.status.as_str())
        .execute(&self.pool)
        .await
        .map_err(db)?;
        if res.rows_affected() == 0 { Err(AppError::NotFound("élève".into())) } else { Ok(()) }
    }

    async fn list(&self, f: &ListFilter) -> Result<(Vec<Student>, u64), AppError> {
        let status = f.status.map(|s| s.as_str());
        let pattern = f.q.as_deref().map(like_pattern);
        let (total,): (i64,) = sqlx::query_as(&format!("SELECT count(*) FROM students WHERE {FILTER}"))
            .bind(status)
            .bind(&pattern)
            .fetch_one(&self.pool)
            .await
            .map_err(db)?;
        let rows: Vec<StudentRow> = sqlx::query_as(&format!(
            "SELECT {COLUMNS} FROM students WHERE {FILTER} ORDER BY lower(last_name), lower(first_name), id LIMIT $3 OFFSET $4"
        ))
        .bind(status)
        .bind(&pattern)
        .bind(f.per_page as i64)
        .bind(((f.page - 1) as i64) * f.per_page as i64)
        .fetch_all(&self.pool)
        .await
        .map_err(db)?;
        Ok((rows.into_iter().map(to_entity).collect::<Result<_, _>>()?, total as u64))
    }
}
