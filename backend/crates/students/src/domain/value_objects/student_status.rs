use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StudentStatus {
    Admitted,
    Active,
    Transferred,
    Graduated,
    Archived,
}

impl StudentStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Admitted => "admitted",
            Self::Active => "active",
            Self::Transferred => "transferred",
            Self::Graduated => "graduated",
            Self::Archived => "archived",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "admitted" => Some(Self::Admitted),
            "active" => Some(Self::Active),
            "transferred" => Some(Self::Transferred),
            "graduated" => Some(Self::Graduated),
            "archived" => Some(Self::Archived),
            _ => None,
        }
    }

    /// Cycle de vie d'un dossier : un dossier archivé est terminal.
    pub fn next_states(self) -> &'static [StudentStatus] {
        use StudentStatus::*;
        match self {
            Admitted => &[Active, Archived],
            Active => &[Transferred, Graduated, Archived],
            Transferred | Graduated => &[Archived],
            Archived => &[],
        }
    }

    pub fn can_transition_to(self, next: Self) -> bool {
        self.next_states().contains(&next)
    }
}

#[cfg(test)]
mod tests {
    use super::StudentStatus::*;

    #[test]
    fn archived_is_terminal() {
        assert!(!Archived.can_transition_to(Active));
        assert!(Active.can_transition_to(Transferred));
        assert!(!Admitted.can_transition_to(Graduated));
    }
}
