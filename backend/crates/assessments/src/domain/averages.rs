//! Calcul des moyennes (pur, sans base de données).
//!
//! Règles :
//! - chaque note est ramenée sur 20 : `score / barème × 20` ;
//! - moyenne d'une matière = moyenne pondérée (poids de l'évaluation) des notes saisies ; les absences sont exclues ;
//! - moyenne générale = moyenne des moyennes de matières **arrondies à 2 décimales**, pondérée par les coefficients
//!   des matières (ce qu'un parent peut recalculer à la main depuis le bulletin) ;
//! - arrondi « demi vers le haut » ; rang à égalité partagé (1, 2, 2, 4).
use std::collections::BTreeMap;

use rust_decimal::{Decimal, RoundingStrategy};
use serde::Serialize;
use uuid::Uuid;

/// Une ligne = (élève inscrit actif) × (évaluation publiée), avec sa note éventuelle.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ScoreRow {
    pub enrollment_id: Uuid,
    pub student_number: String,
    pub student_name: String,
    pub class_subject_id: Uuid,
    pub subject_code: String,
    pub subject_name: String,
    pub coefficient: Decimal,
    pub weight: Decimal,
    pub max_score: Decimal,
    pub score: Option<Decimal>,
    pub absent: bool,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct SubjectAverage {
    pub subject_code: String,
    pub subject_name: String,
    pub coefficient: Decimal,
    pub average: Option<Decimal>,
}

#[derive(Debug, Serialize)]
pub struct StudentAverages {
    pub enrollment_id: Uuid,
    pub student_number: String,
    pub student_name: String,
    pub subjects: Vec<SubjectAverage>,
    pub overall: Option<Decimal>,
    pub rank: Option<u32>,
}

fn round2(d: Decimal) -> Decimal {
    let mut r = d.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero);
    r.rescale(2);
    r
}

pub fn compute_averages(rows: &[ScoreRow]) -> Vec<StudentAverages> {
    #[derive(Default)]
    struct Acc {
        number: String,
        name: String,
        // class_subject_id -> (code, name, coefficient, Σ note/20×poids, Σ poids)
        subjects: BTreeMap<Uuid, (String, String, Decimal, Decimal, Decimal)>,
    }
    let mut students: BTreeMap<Uuid, Acc> = BTreeMap::new();
    for r in rows {
        let acc = students.entry(r.enrollment_id).or_default();
        acc.number = r.student_number.clone();
        acc.name = r.student_name.clone();
        let s = acc.subjects.entry(r.class_subject_id).or_insert_with(|| (r.subject_code.clone(), r.subject_name.clone(), r.coefficient, Decimal::ZERO, Decimal::ZERO));
        if let (Some(score), false) = (r.score, r.absent) {
            s.3 += score / r.max_score * Decimal::from(20) * r.weight;
            s.4 += r.weight;
        }
    }

    let mut out: Vec<StudentAverages> = students
        .into_iter()
        .map(|(enrollment_id, acc)| {
            let mut subjects: Vec<SubjectAverage> = acc
                .subjects
                .into_values()
                .map(|(code, name, coef, sum, w)| SubjectAverage {
                    subject_code: code,
                    subject_name: name,
                    coefficient: coef,
                    average: (w > Decimal::ZERO).then(|| round2(sum / w)),
                })
                .collect();
            subjects.sort_by(|a, b| a.subject_code.cmp(&b.subject_code));
            let (num, den) = subjects.iter().filter_map(|s| s.average.map(|a| (a * s.coefficient, s.coefficient))).fold((Decimal::ZERO, Decimal::ZERO), |(n, d), (x, c)| (n + x, d + c));
            let overall = (den > Decimal::ZERO).then(|| round2(num / den));
            StudentAverages { enrollment_id, student_number: acc.number, student_name: acc.name, subjects, overall, rank: None }
        })
        .collect();

    let overalls: Vec<Decimal> = out.iter().filter_map(|s| s.overall).collect();
    for s in &mut out {
        s.rank = s.overall.map(|o| 1 + overalls.iter().filter(|x| **x > o).count() as u32);
    }
    out.sort_by(|a, b| match (a.rank, b.rank) {
        (Some(x), Some(y)) => x.cmp(&y).then_with(|| a.student_name.to_lowercase().cmp(&b.student_name.to_lowercase())),
        (Some(_), None) => std::cmp::Ordering::Less,
        (None, Some(_)) => std::cmp::Ordering::Greater,
        (None, None) => a.student_name.to_lowercase().cmp(&b.student_name.to_lowercase()),
    });
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Decimal {
        s.parse().unwrap()
    }

    struct Ids {
        math: Uuid,
        fra: Uuid,
    }

    fn row(e: Uuid, name: &str, ids: &Ids, math: bool, weight: &str, max: &str, score: Option<&str>, absent: bool) -> ScoreRow {
        ScoreRow {
            enrollment_id: e,
            student_number: "ECM-2026-0001".into(),
            student_name: name.into(),
            class_subject_id: if math { ids.math } else { ids.fra },
            subject_code: if math { "MATH" } else { "FRA" }.into(),
            subject_name: if math { "Maths" } else { "Français" }.into(),
            coefficient: if math { d("3") } else { d("2") },
            weight: d(weight),
            max_score: d(max),
            score: score.map(d),
            absent,
        }
    }

    #[test]
    fn weighted_averages_rounding_absence_and_overall() {
        let ids = Ids { math: Uuid::new_v4(), fra: Uuid::new_v4() };
        let (a, b) = (Uuid::new_v4(), Uuid::new_v4());
        let rows = vec![
            // A : maths 15/20 (poids 1) et 8/10 (poids 2) → (15 + 16×2)/3 = 15,67 ; français 12/20
            row(a, "Awa", &ids, true, "1", "20", Some("15"), false),
            row(a, "Awa", &ids, true, "2", "10", Some("8"), false),
            row(a, "Awa", &ids, false, "1", "20", Some("12"), false),
            // B : absent au 1er devoir de maths (exclu), 6/10 au 2e → 12,00 ; français 10/20
            row(b, "Paul", &ids, true, "1", "20", None, true),
            row(b, "Paul", &ids, true, "2", "10", Some("6"), false),
            row(b, "Paul", &ids, false, "1", "20", Some("10"), false),
        ];
        let r = compute_averages(&rows);
        assert_eq!((r[0].student_name.as_str(), r[0].rank), ("Awa", Some(1)));
        let math = r[0].subjects.iter().find(|s| s.subject_code == "MATH").unwrap();
        assert_eq!(math.average.unwrap().to_string(), "15.67");
        // (15,67×3 + 12,00×2) / 5 = 14,202 → 14,20
        assert_eq!(r[0].overall.unwrap().to_string(), "14.20");
        assert_eq!((r[1].student_name.as_str(), r[1].rank), ("Paul", Some(2)));
        assert_eq!(r[1].subjects[1].average.unwrap().to_string(), "12.00");
        assert_eq!(r[1].overall.unwrap().to_string(), "11.20");
    }

    #[test]
    fn ties_share_rank_and_unscored_students_have_no_average() {
        let ids = Ids { math: Uuid::new_v4(), fra: Uuid::new_v4() };
        let (a, b, c, z) = (Uuid::new_v4(), Uuid::new_v4(), Uuid::new_v4(), Uuid::new_v4());
        let rows = vec![
            row(a, "A", &ids, true, "1", "20", Some("15"), false),
            row(b, "B", &ids, true, "1", "20", Some("15"), false),
            row(c, "C", &ids, true, "1", "20", Some("10"), false),
            row(z, "Z", &ids, true, "1", "20", None, true),
        ];
        let r = compute_averages(&rows);
        assert_eq!(r.iter().map(|s| s.rank).collect::<Vec<_>>(), vec![Some(1), Some(1), Some(3), None]);
        assert!(r[3].overall.is_none() && r[3].subjects[0].average.is_none());
    }

    #[test]
    fn midpoint_rounds_up_and_empty_input_is_empty() {
        let ids = Ids { math: Uuid::new_v4(), fra: Uuid::new_v4() };
        let e = Uuid::new_v4();
        // 12,345/20 n'est pas saisissable, mais 12,34 et 12,36 sur 20 → 1/3 d'écart de poids : vérifie l'arrondi demi-haut
        let rows = vec![row(e, "A", &ids, true, "1", "20", Some("12.34"), false), row(e, "A", &ids, true, "1", "20", Some("12.35"), false)];
        assert_eq!(compute_averages(&rows)[0].overall.unwrap().to_string(), "12.35"); // 12,345 → 12,35
        assert!(compute_averages(&[]).is_empty());
    }
}
