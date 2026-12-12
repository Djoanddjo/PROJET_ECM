//! Politique de rétention grand-père/père/fils : on garde la plus récente sauvegarde de chacun des N derniers jours,
//! de chacune des N dernières semaines ISO et de chacun des N derniers mois — et toujours la toute dernière.
use std::collections::HashSet;

use chrono::{DateTime, Datelike, Utc};
use uuid::Uuid;

#[derive(Debug, Clone, Copy)]
pub struct Policy {
    pub daily: usize,
    pub weekly: usize,
    pub monthly: usize,
}

impl Default for Policy {
    fn default() -> Self {
        Self { daily: 7, weekly: 4, monthly: 12 }
    }
}

impl Policy {
    pub fn from_env() -> Self {
        let n = |k: &str, d: usize| std::env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d);
        Self { daily: n("BACKUP_KEEP_DAILY", 7), weekly: n("BACKUP_KEEP_WEEKLY", 4), monthly: n("BACKUP_KEEP_MONTHLY", 12) }
    }
}

pub fn select_to_keep(backups: &[(Uuid, DateTime<Utc>)], p: &Policy) -> HashSet<Uuid> {
    let mut sorted = backups.to_vec();
    sorted.sort_by(|a, b| b.1.cmp(&a.1));
    let (mut days, mut weeks, mut months) = (HashSet::new(), HashSet::new(), HashSet::new());
    let mut keep = HashSet::new();
    for (id, t) in &sorted {
        let w = t.iso_week();
        if days.len() < p.daily && days.insert(t.date_naive()) {
            keep.insert(*id);
        }
        if weeks.len() < p.weekly && weeks.insert((w.year(), w.week())) {
            keep.insert(*id);
        }
        if months.len() < p.monthly && months.insert((t.year(), t.month())) {
            keep.insert(*id);
        }
    }
    if let Some((id, _)) = sorted.first() {
        keep.insert(*id);
    }
    keep
}

#[cfg(test)]
mod tests {
    use chrono::{Duration, TimeZone};

    use super::*;

    fn daily_series(n: i64) -> Vec<(Uuid, DateTime<Utc>)> {
        let start = Utc.with_ymd_and_hms(2026, 1, 1, 2, 0, 0).unwrap();
        (0..n).map(|i| (Uuid::new_v4(), start + Duration::days(i))).collect()
    }

    #[test]
    fn keeps_recent_days_and_one_per_week_and_month() {
        let all = daily_series(120);
        let keep = select_to_keep(&all, &Policy { daily: 7, weekly: 4, monthly: 3 });
        let newest = all.iter().max_by_key(|b| b.1).unwrap().0;
        assert!(keep.contains(&newest));
        // les 7 derniers jours sont tous conservés
        let mut by_date = all.clone();
        by_date.sort_by(|a, b| b.1.cmp(&a.1));
        assert!(by_date.iter().take(7).all(|(id, _)| keep.contains(id)));
        // au-delà : bien moins que 120, mais plus que 7 (semaines + mois)
        assert!(keep.len() > 7 && keep.len() <= 7 + 4 + 3, "{}", keep.len());
        assert!(!keep.contains(&by_date[60].0), "une sauvegarde de 2 mois en arrière, hors semaine/mois retenus, est élaguée");
    }

    #[test]
    fn same_day_duplicates_keep_only_newest() {
        let t = Utc.with_ymd_and_hms(2026, 3, 10, 2, 0, 0).unwrap();
        let (old, new) = ((Uuid::new_v4(), t), (Uuid::new_v4(), t + Duration::hours(5)));
        let keep = select_to_keep(&[old, new], &Policy { daily: 1, weekly: 0, monthly: 0 });
        assert_eq!(keep, HashSet::from([new.0]));
    }

    #[test]
    fn newest_is_always_kept_even_with_zero_policy_and_empty_is_fine() {
        let all = daily_series(3);
        let keep = select_to_keep(&all, &Policy { daily: 0, weekly: 0, monthly: 0 });
        assert_eq!(keep.len(), 1);
        assert!(select_to_keep(&[], &Policy::default()).is_empty());
    }
}
