use chrono::NaiveDate;
use ecm_core::error::AppError;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::check::Check;

// ---------- Années scolaires ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct AcademicYear {
    pub id: Uuid,
    pub label: String,
    pub starts_on: NaiveDate,
    pub ends_on: NaiveDate,
    pub is_current: bool,
}

#[derive(Debug, Deserialize)]
pub struct NewAcademicYear {
    pub label: String,
    pub starts_on: NaiveDate,
    pub ends_on: NaiveDate,
}

impl NewAcademicYear {
    /// Libellé `AAAA-AAAA` avec deux années consécutives (ex. 2026-2027).
    pub fn validate(mut self) -> Result<Self, AppError> {
        let mut c = Check::default();
        self.label = self.label.trim().to_owned();
        let ok = self.label.is_ascii()
            && self.label.len() == 9
            && self.label.as_bytes()[4] == b'-'
            && matches!(
                (self.label.get(..4).and_then(|s| s.parse::<i32>().ok()), self.label.get(5..).and_then(|s| s.parse::<i32>().ok())),
                (Some(a), Some(b)) if b == a + 1
            );
        if !ok {
            c.fail("label", "Format attendu : AAAA-AAAA avec deux années consécutives (ex. 2026-2027).");
        }
        if self.ends_on <= self.starts_on {
            c.fail("ends_on", "La date de fin doit suivre la date de début.");
        }
        c.done()?;
        Ok(self)
    }
}

// ---------- Campus ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Campus {
    pub id: Uuid,
    pub name: String,
    pub address: Option<String>,
    pub is_active: bool,
}

#[derive(Debug, Deserialize)]
pub struct NewCampus {
    pub name: String,
    pub address: Option<String>,
}

impl NewCampus {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let name = c.text("name", &self.name, 1, 100);
        let address = self.address.as_deref().map(|a| c.text("address", a, 0, 200)).filter(|a| !a.is_empty());
        c.done()?;
        Ok(Self { name, address })
    }
}

// ---------- Classes ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Class {
    pub id: Uuid,
    pub academic_year_id: Uuid,
    pub campus_id: Uuid,
    pub name: String,
    pub level: String,
    pub capacity: i32,
    pub enrolled_count: i64,
}

#[derive(Debug, Deserialize)]
pub struct NewClass {
    pub academic_year_id: Uuid,
    pub campus_id: Uuid,
    pub name: String,
    pub level: String,
    pub capacity: i32,
}

impl NewClass {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let name = c.text("name", &self.name, 1, 50);
        let level = c.text("level", &self.level, 1, 50);
        if !(1..=500).contains(&self.capacity) {
            c.fail("capacity", "La capacité doit être comprise entre 1 et 500.");
        }
        c.done()?;
        Ok(Self { name, level, ..self })
    }
}

// ---------- Matières ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Subject {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub coefficient: Decimal,
}

fn one() -> Decimal {
    Decimal::ONE
}

#[derive(Debug, Deserialize)]
pub struct NewSubject {
    pub code: String,
    pub name: String,
    #[serde(default = "one")]
    pub coefficient: Decimal,
}

impl NewSubject {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let code = c.text("code", &self.code, 2, 20).to_uppercase();
        if !code.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '-') {
            c.fail("code", "Lettres, chiffres et tirets uniquement.");
        }
        let name = c.text("name", &self.name, 1, 100);
        if self.coefficient <= Decimal::ZERO || self.coefficient > Decimal::from(20) || self.coefficient.scale() > 2 {
            c.fail("coefficient", "Le coefficient doit être > 0 et ≤ 20, avec 2 décimales maximum.");
        }
        c.done()?;
        Ok(Self { code, name, coefficient: self.coefficient })
    }
}

// ---------- Inscriptions ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Enrollment {
    pub id: Uuid,
    pub student_id: Uuid,
    pub student_number: String,
    pub student_name: String,
    pub class_id: Uuid,
    pub class_name: String,
    pub academic_year_id: Uuid,
    pub status: String,
    pub enrolled_on: NaiveDate,
    pub ended_on: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
pub struct NewEnrollment {
    pub student_id: Uuid,
    pub class_id: Uuid,
}

#[derive(Debug, Default, Deserialize)]
pub struct EnrollmentFilter {
    pub class_id: Option<Uuid>,
    pub student_id: Option<Uuid>,
    pub academic_year_id: Option<Uuid>,
    #[serde(default)]
    pub include_inactive: bool,
}


// ---------- Enseignants ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Teacher {
    pub id: Uuid,
    pub user_id: Option<Uuid>,
    pub first_name: String,
    pub last_name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub is_active: bool,
}

fn clean_email(c: &mut Check, raw: &str) -> Option<String> {
    let e = c.text("email", raw, 0, 254).to_lowercase();
    if e.is_empty() {
        return None;
    }
    let valid = e.split_once('@').is_some_and(|(l, d)| !l.is_empty() && d.contains('.') && !d.starts_with('.') && !d.ends_with('.')) && !e.contains(' ');
    if !valid {
        c.fail("email", "Adresse e-mail invalide.");
    }
    Some(e)
}

fn clean_phone(c: &mut Check, raw: &str) -> Option<String> {
    let p = c.text("phone", raw, 0, 30);
    if p.is_empty() {
        return None;
    }
    if !p.chars().all(|ch| ch.is_ascii_digit() || " +-()".contains(ch)) {
        c.fail("phone", "Chiffres, espaces, +, - et parenthèses uniquement.");
    }
    Some(p)
}

#[derive(Debug, Deserialize)]
pub struct NewTeacher {
    pub first_name: String,
    pub last_name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
}

impl NewTeacher {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let first_name = c.text("first_name", &self.first_name, 1, 100);
        let last_name = c.text("last_name", &self.last_name, 1, 100);
        let email = self.email.as_deref().and_then(|e| clean_email(&mut c, e));
        let phone = self.phone.as_deref().and_then(|p| clean_phone(&mut c, p));
        c.done()?;
        Ok(Self { first_name, last_name, email, phone })
    }
}

/// Modification partielle : seuls les champs fournis changent (l'e-mail et le téléphone ne s'effacent pas ici).
#[derive(Debug, Deserialize)]
pub struct UpdateTeacher {
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub is_active: Option<bool>,
    /// Lie l'enseignant à son compte de connexion (nécessaire pour saisir ses notes).
    pub user_id: Option<Uuid>,
}

impl UpdateTeacher {
    pub fn validate(self) -> Result<Self, AppError> {
        let mut c = Check::default();
        let first_name = self.first_name.as_deref().map(|v| c.text("first_name", v, 1, 100));
        let last_name = self.last_name.as_deref().map(|v| c.text("last_name", v, 1, 100));
        let email = self.email.as_deref().and_then(|e| clean_email(&mut c, e));
        let phone = self.phone.as_deref().and_then(|p| clean_phone(&mut c, p));
        c.done()?;
        Ok(Self { first_name, last_name, email, phone, is_active: self.is_active, user_id: self.user_id })
    }
}

// ---------- Affectations (matière dans une classe) ----------
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ClassSubject {
    pub id: Uuid,
    pub class_id: Uuid,
    pub class_name: String,
    pub subject_id: Uuid,
    pub subject_code: String,
    pub subject_name: String,
    pub coefficient: Decimal,
    pub teacher_id: Option<Uuid>,
    pub teacher_name: Option<String>,
    pub weekly_hours: i32,
}

#[derive(Debug, Deserialize)]
pub struct NewAssignment {
    pub class_id: Uuid,
    pub subject_id: Uuid,
    pub teacher_id: Option<Uuid>,
    pub weekly_hours: i32,
}

impl NewAssignment {
    pub fn validate(self) -> Result<Self, AppError> {
        check_hours(self.weekly_hours)?;
        Ok(self)
    }
}

#[derive(Debug, Deserialize)]
pub struct UpdateAssignment {
    pub teacher_id: Option<Uuid>,
    /// Retire l'enseignant (un `null` JSON ne se distingue pas d'un champ absent).
    #[serde(default)]
    pub clear_teacher: bool,
    pub weekly_hours: Option<i32>,
}

impl UpdateAssignment {
    pub fn validate(self) -> Result<Self, AppError> {
        if let Some(h) = self.weekly_hours {
            check_hours(h)?;
        }
        if self.clear_teacher && self.teacher_id.is_some() {
            return Err(AppError::validation("teacher_id", "teacher_id et clear_teacher sont exclusifs."));
        }
        Ok(self)
    }
}

fn check_hours(h: i32) -> Result<(), AppError> {
    if (1..=40).contains(&h) { Ok(()) } else { Err(AppError::validation("weekly_hours", "Entre 1 et 40 heures par semaine.")) }
}

#[derive(Debug, Default, Deserialize)]
pub struct AssignmentFilter {
    pub class_id: Option<Uuid>,
    pub teacher_id: Option<Uuid>,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    #[test]
    fn year_label_must_be_consecutive_years() {
        let ok = |l: &str| NewAcademicYear { label: l.into(), starts_on: d(2026, 9, 1), ends_on: d(2027, 6, 30) }.validate().is_ok();
        assert!(ok("2026-2027"));
        assert!(!ok("2026-2028") && !ok("2026/2027") && !ok("26-27") && !ok("éééé-éééé"));
        assert!(NewAcademicYear { label: "2026-2027".into(), starts_on: d(2027, 1, 1), ends_on: d(2026, 1, 1) }.validate().is_err());
    }

    #[test]
    fn subject_code_uppercased_and_coefficient_bounded() {
        let s = NewSubject { code: " math-6 ".into(), name: "Mathématiques".into(), coefficient: Decimal::new(250, 2) }.validate().unwrap();
        assert_eq!(s.code, "MATH-6");
        for bad in [Decimal::ZERO, Decimal::new(-1, 0), Decimal::from(21), Decimal::new(1005, 3)] {
            assert!(NewSubject { code: "MA".into(), name: "x".into(), coefficient: bad }.validate().is_err(), "{bad}");
        }
        assert!(NewSubject { code: "M A".into(), name: "x".into(), coefficient: Decimal::ONE }.validate().is_err());
    }

    #[test]
    fn class_capacity_bounds() {
        let mk = |cap| NewClass { academic_year_id: Uuid::nil(), campus_id: Uuid::nil(), name: " 6ème A ".into(), level: "6ème".into(), capacity: cap };
        assert_eq!(mk(40).validate().unwrap().name, "6ème A");
        assert!(mk(0).validate().is_err() && mk(501).validate().is_err());
    }

    #[test]
    fn teacher_email_phone_and_hours() {
        let t = NewTeacher { first_name: " Awa ".into(), last_name: "Mbarga".into(), email: Some(" AWA@Ecole.CM ".into()), phone: Some("+237 6 55 00 00 00".into()) }.validate().unwrap();
        assert_eq!((t.first_name.as_str(), t.email.as_deref()), ("Awa", Some("awa@ecole.cm")));
        for bad in ["a@b", "@x.cm", "a b@x.cm", "a@.cm"] {
            assert!(NewTeacher { first_name: "A".into(), last_name: "B".into(), email: Some(bad.into()), phone: None }.validate().is_err(), "{bad}");
        }
        assert!(NewTeacher { first_name: "A".into(), last_name: "B".into(), email: Some("".into()), phone: Some("abc".into()) }.validate().is_err());
        assert!(NewAssignment { class_id: Uuid::nil(), subject_id: Uuid::nil(), teacher_id: None, weekly_hours: 0 }.validate().is_err());
        assert!(UpdateAssignment { teacher_id: Some(Uuid::nil()), clear_teacher: true, weekly_hours: None }.validate().is_err());
    }
}
