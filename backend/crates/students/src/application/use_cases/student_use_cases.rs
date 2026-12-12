use chrono::{Datelike, NaiveDate};
use ecm_core::{error::AppError, response::PageMeta};
use uuid::Uuid;

use crate::{
    application::dto::*,
    domain::{
        entities::Student,
        repositories::{ListFilter, StudentRepository},
    },
};

pub struct StudentUseCases<'a> {
    repo: &'a dyn StudentRepository,
}

impl<'a> StudentUseCases<'a> {
    pub fn new(repo: &'a dyn StudentRepository) -> Self {
        Self { repo }
    }

    pub async fn create(&self, dto: CreateStudentDto, today: NaiveDate) -> Result<StudentResponse, AppError> {
        // Valider d'abord : on ne consomme pas de matricule pour une saisie invalide.
        Student::validate_profile(&dto.first_name, &dto.last_name, dto.birth_date, today)?;
        let number = self.repo.next_number(today.year()).await?;
        let student = Student::admit(number, &dto.first_name, &dto.last_name, dto.birth_date, dto.gender, today)?;
        self.repo.insert(&student).await?;
        Ok((&student).into())
    }

    pub async fn get(&self, id: Uuid) -> Result<StudentResponse, AppError> {
        Ok((&self.load(id).await?).into())
    }

    pub async fn list(&self, q: ListStudentsQuery) -> Result<(Vec<StudentResponse>, PageMeta), AppError> {
        let page = q.page.unwrap_or(1).max(1);
        let per_page = q.per_page.unwrap_or(20).clamp(1, 100);
        let q_text = q.q.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
        let (students, total) = self.repo.list(&ListFilter { q: q_text, status: q.status, page, per_page }).await?;
        Ok((students.iter().map(Into::into).collect(), PageMeta::new(page, per_page, total)))
    }

    pub async fn update(&self, id: Uuid, dto: UpdateStudentDto, today: NaiveDate) -> Result<StudentResponse, AppError> {
        let mut s = self.load(id).await?;
        s.update_profile(dto.first_name.as_deref(), dto.last_name.as_deref(), dto.birth_date, dto.gender, today)?;
        self.repo.update(&s).await?;
        Ok((&s).into())
    }

    pub async fn change_status(&self, id: Uuid, dto: ChangeStatusDto) -> Result<StudentResponse, AppError> {
        let mut s = self.load(id).await?;
        s.change_status(dto.status)?;
        self.repo.update(&s).await?;
        Ok((&s).into())
    }

    async fn load(&self, id: Uuid) -> Result<Student, AppError> {
        self.repo.find_by_id(id).await?.ok_or_else(|| AppError::NotFound("élève".into()))
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use async_trait::async_trait;

    use super::*;
    use crate::domain::value_objects::{StudentNumber, StudentStatus};

    #[derive(Default)]
    struct FakeRepo {
        items: Mutex<Vec<Student>>,
        counter: Mutex<u32>,
    }

    #[async_trait]
    impl StudentRepository for FakeRepo {
        async fn next_number(&self, year: i32) -> Result<StudentNumber, AppError> {
            let mut c = self.counter.lock().unwrap();
            *c += 1;
            StudentNumber::new(year, *c)
        }
        async fn insert(&self, s: &Student) -> Result<(), AppError> {
            self.items.lock().unwrap().push(s.clone());
            Ok(())
        }
        async fn find_by_id(&self, id: Uuid) -> Result<Option<Student>, AppError> {
            Ok(self.items.lock().unwrap().iter().find(|s| s.id == id).cloned())
        }
        async fn update(&self, s: &Student) -> Result<(), AppError> {
            let mut items = self.items.lock().unwrap();
            let slot = items.iter_mut().find(|x| x.id == s.id).ok_or(AppError::NotFound("élève".into()))?;
            *slot = s.clone();
            Ok(())
        }
        async fn list(&self, f: &ListFilter) -> Result<(Vec<Student>, u64), AppError> {
            let items = self.items.lock().unwrap();
            let v: Vec<Student> = items.iter().filter(|s| f.status.map_or(s.status != StudentStatus::Archived, |st| s.status == st)).cloned().collect();
            let n = v.len() as u64;
            Ok((v, n))
        }
    }

    fn dto(first: &str) -> CreateStudentDto {
        CreateStudentDto { first_name: first.into(), last_name: "Dupont".into(), birth_date: NaiveDate::from_ymd_opt(2014, 1, 1).unwrap(), gender: None }
    }

    #[tokio::test]
    async fn numbers_increment_and_invalid_input_burns_no_number() {
        let repo = FakeRepo::default();
        let uc = StudentUseCases::new(&repo);
        let today = NaiveDate::from_ymd_opt(2026, 9, 1).unwrap();
        assert_eq!(uc.create(dto("Jean"), today).await.unwrap().student_number, "ECM-2026-0001");
        assert!(uc.create(dto(" "), today).await.is_err());
        assert_eq!(uc.create(dto("Awa"), today).await.unwrap().student_number, "ECM-2026-0002");
    }

    #[tokio::test]
    async fn archived_students_are_hidden_by_default() {
        let repo = FakeRepo::default();
        let uc = StudentUseCases::new(&repo);
        let today = NaiveDate::from_ymd_opt(2026, 9, 1).unwrap();
        let s = uc.create(dto("Jean"), today).await.unwrap();
        uc.change_status(s.id, ChangeStatusDto { status: StudentStatus::Archived }).await.unwrap();
        let (items, meta) = uc.list(ListStudentsQuery { page: None, per_page: None, q: None, status: None }).await.unwrap();
        assert!(items.is_empty() && meta.total == 0);
    }
}
