use chrono::{Duration, NaiveDate, Utc};

/// Politique de dates : stockage en UTC (TIMESTAMPTZ) ; les « jours » métier suivent Africa/Douala (UTC+1, sans heure d'été).
pub fn today_local() -> NaiveDate {
    (Utc::now() + Duration::hours(1)).date_naive()
}
