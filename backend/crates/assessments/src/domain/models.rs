use chrono::NaiveDate;
use ecm_core::{error::AppError, validation::Check};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// ---------- Périodes (trimestres, semestres) ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Term {
    pub id: Uuid,
    pub academic_year_id: Uuid,
    pub name: String,
    pub starts_on: NaiveDate,
    pub ends_on: NaiveDate,
    pub position: i32,
}

#[derive(Debug, Deserialize)]
pub struct NewTerm {
    pub academic_year_id: Uuid,
    pub name: String,
    pub starts_on: NaiveDate,
    pub ends_on: NaiveDate,
    pub position: Option<i32>,
}

impl NewTerm {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let name = c.text("name", &self.name, 1, 50);
        if self.ends_on <= self.starts_on {
            c.fail("ends_on", "La date de fin doit suivre la date de début.");
        }
        if self.position.is_some_and(|p| !(1..=12).contains(&p)) {
            c.fail("position", "Position entre 1 et 12.");
        }
        c.done()?;
        Ok(Self { name, ..self })
    }
}

// ---------- Évaluations ----------
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssessmentKind {
    Quiz,
    Homework,
    Test,
    Exam,
}

impl AssessmentKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Quiz => "quiz",
            Self::Homework => "homework",
            Self::Test => "test",
            Self::Exam => "exam",
        }
    }
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Assessment {
    pub id: Uuid,
    pub class_subject_id: Uuid,
    pub class_id: Uuid,
    pub class_name: String,
    pub subject_code: String,
    pub subject_name: String,
    pub teacher_id: Option<Uuid>,
    pub term_id: Uuid,
    pub term_name: String,
    pub title: String,
    pub kind: String,
    pub max_score: Decimal,
    pub weight: Decimal,
    pub held_on: NaiveDate,
    pub status: String,
    pub enrolled_count: i64,
    pub graded_count: i64,
}

fn one() -> Decimal {
    Decimal::ONE
}

#[derive(Debug, Deserialize)]
pub struct NewAssessment {
    pub class_subject_id: Uuid,
    pub term_id: Uuid,
    pub title: String,
    pub kind: AssessmentKind,
    pub max_score: Decimal,
    #[serde(default = "one")]
    pub weight: Decimal,
    pub held_on: NaiveDate,
}

impl NewAssessment {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let title = c.text("title", &self.title, 1, 150);
        if self.max_score <= Decimal::ZERO || self.max_score > Decimal::from(100) || self.max_score.scale() > 2 {
            c.fail("max_score", "Barème > 0 et ≤ 100, 2 décimales maximum.");
        }
        if self.weight <= Decimal::ZERO || self.weight > Decimal::from(10) || self.weight.scale() > 2 {
            c.fail("weight", "Pondération > 0 et ≤ 10, 2 décimales maximum.");
        }
        c.done()?;
        Ok(Self { title, ..self })
    }
}

#[derive(Debug, Default, Deserialize)]
pub struct AssessmentFilter {
    pub class_subject_id: Option<Uuid>,
    pub term_id: Option<Uuid>,
    pub class_id: Option<Uuid>,
}

// ---------- Notes ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct GradeRow {
    pub enrollment_id: Uuid,
    pub student_id: Uuid,
    pub student_number: String,
    pub student_name: String,
    pub score: Option<Decimal>,
    pub absent: bool,
    pub comment: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GradeInput {
    pub enrollment_id: Uuid,
    pub score: Option<Decimal>,
    #[serde(default)]
    pub absent: bool,
    pub comment: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SaveGrades {
    pub grades: Vec<GradeInput>,
}

impl SaveGrades {
    /// Une ligne sans note et non absente efface la saisie. Toutes les erreurs sont renvoyées d'un coup.
    pub fn validate(self, max_score: Decimal) -> Result<Vec<GradeInput>, AppError> {
        let mut c = Check::default();
        if self.grades.is_empty() || self.grades.len() > 500 {
            c.fail("grades", "Entre 1 et 500 lignes.");
        }
        let mut seen = std::collections::HashSet::new();
        let mut out = Vec::with_capacity(self.grades.len());
        for (i, g) in self.grades.into_iter().enumerate() {
            let f = |name: &str| format!("grades[{i}].{name}");
            if !seen.insert(g.enrollment_id) {
                c.fail(&f("enrollment_id"), "Inscription en double.");
            }
            if g.absent && g.score.is_some() {
                c.fail(&f("score"), "Un élève absent n'a pas de note.");
            }
            if let Some(s) = g.score {
                if s < Decimal::ZERO || s > max_score || s.scale() > 2 {
                    c.fail(&f("score"), &format!("La note doit être comprise entre 0 et {max_score} (2 décimales maximum)."));
                }
            }
            let comment = g.comment.as_deref().map(|t| c.text(&f("comment"), t, 0, 300)).filter(|t| !t.is_empty());
            out.push(GradeInput { comment, ..g });
        }
        c.done()?;
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn gi(score: Option<Decimal>, absent: bool) -> GradeInput {
        GradeInput { enrollment_id: Uuid::new_v4(), score, absent, comment: None }
    }

    #[test]
    fn grade_validation_rules() {
        let max = Decimal::from(20);
        let d = |s: &str| s.parse::<Decimal>().unwrap();
        assert!(SaveGrades { grades: vec![gi(Some(d("20")), false), gi(Some(d("0")), false), gi(None, true), gi(None, false)] }.validate(max).is_ok());
        assert!(SaveGrades { grades: vec![gi(Some(d("20.01")), false)] }.validate(max).is_err());
        assert!(SaveGrades { grades: vec![gi(Some(d("-1")), false)] }.validate(max).is_err());
        assert!(SaveGrades { grades: vec![gi(Some(d("12.345")), false)] }.validate(max).is_err());
        assert!(SaveGrades { grades: vec![gi(Some(d("10")), true)] }.validate(max).is_err());
        let dup = gi(None, true);
        assert!(SaveGrades { grades: vec![dup.clone(), dup] }.validate(max).is_err());
        assert!(SaveGrades { grades: vec![] }.validate(max).is_err());
    }

    #[test]
    fn assessment_scale_and_weight_bounds() {
        let mk = |max: &str, w: &str| NewAssessment {
            class_subject_id: Uuid::nil(), term_id: Uuid::nil(), title: " Devoir 1 ".into(), kind: AssessmentKind::Test,
            max_score: max.parse().unwrap(), weight: w.parse().unwrap(), held_on: NaiveDate::from_ymd_opt(2026, 10, 1).unwrap(),
        };
        assert_eq!(mk("20", "1").validate().unwrap().title, "Devoir 1");
        assert!(mk("0", "1").validate().is_err() && mk("101", "1").validate().is_err() && mk("20", "0").validate().is_err() && mk("20", "11").validate().is_err());
        assert!(mk("20.5", "1.25").validate().is_ok() && mk("20.555", "1").validate().is_err());
    }
}
