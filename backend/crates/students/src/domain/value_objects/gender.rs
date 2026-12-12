use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Gender {
    F,
    M,
}

impl Gender {
    pub fn as_str(self) -> &'static str {
        match self { Gender::F => "F", Gender::M => "M" }
    }
    pub fn parse(s: &str) -> Option<Self> {
        match s { "F" => Some(Gender::F), "M" => Some(Gender::M), _ => None }
    }
}
