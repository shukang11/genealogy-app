use serde::{Deserialize, Serialize};
use std::fmt::{Display, Formatter, Result as FmtResult};
use std::str::FromStr;

/// Privacy level for genealogy data
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Privacy {
    Public,
    Family,
    Private,
}

/// Gender options
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Gender {
    Male,
    Female,
    Unknown,
}

/// Certainty levels for genealogy information
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Certainty {
    Certain,
    Probable,
    Possible,
    Unknown,
}

/// Family member roles
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum FamilyRole {
    Head,
    Member,
    Guest,
}

impl Default for Privacy {
    fn default() -> Self {
        Privacy::Private
    }
}

impl Default for Gender {
    fn default() -> Self {
        Gender::Unknown
    }
}

impl Default for Certainty {
    fn default() -> Self {
        Certainty::Unknown
    }
}

impl Default for FamilyRole {
    fn default() -> Self {
        FamilyRole::Member
    }
}

impl From<Privacy> for String {
    fn from(privacy: Privacy) -> Self {
        match privacy {
            Privacy::Public => "public".to_string(),
            Privacy::Family => "family".to_string(),
            Privacy::Private => "private".to_string(),
        }
    }
}

impl From<String> for Privacy {
    fn from(s: String) -> Self {
        match s.as_str() {
            "public" => Privacy::Public,
            "family" => Privacy::Family,
            "private" => Privacy::Private,
            _ => Privacy::Private, // default to private
        }
    }
}

impl From<Gender> for String {
    fn from(gender: Gender) -> Self {
        match gender {
            Gender::Male => "male".to_string(),
            Gender::Female => "female".to_string(),
            Gender::Unknown => "unknown".to_string(),
        }
    }
}

impl From<String> for Gender {
    fn from(s: String) -> Self {
        match s.as_str() {
            "male" => Gender::Male,
            "female" => Gender::Female,
            "unknown" => Gender::Unknown,
            _ => Gender::Unknown,
        }
    }
}

impl Display for Gender {
    fn fmt(&self, f: &mut Formatter<'_>) -> FmtResult {
        write!(f, "{}", String::from(self.clone()))
    }
}

impl FromStr for Gender {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(Self::from(s.to_string()))
    }
}

impl Display for Privacy {
    fn fmt(&self, f: &mut Formatter<'_>) -> FmtResult {
        write!(f, "{}", String::from(self.clone()))
    }
}

impl FromStr for Privacy {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(Self::from(s.to_string()))
    }
}

impl From<Certainty> for String {
    fn from(certainty: Certainty) -> Self {
        match certainty {
            Certainty::Certain => "certain".to_string(),
            Certainty::Probable => "probable".to_string(),
            Certainty::Possible => "possible".to_string(),
            Certainty::Unknown => "unknown".to_string(),
        }
    }
}

impl From<String> for Certainty {
    fn from(s: String) -> Self {
        match s.as_str() {
            "certain" => Certainty::Certain,
            "probable" => Certainty::Probable,
            "possible" => Certainty::Possible,
            "unknown" => Certainty::Unknown,
            _ => Certainty::Unknown,
        }
    }
}

impl Display for Certainty {
    fn fmt(&self, f: &mut Formatter<'_>) -> FmtResult {
        write!(f, "{}", String::from(self.clone()))
    }
}

impl FromStr for Certainty {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(Self::from(s.to_string()))
    }
}

impl Display for FamilyRole {
    fn fmt(&self, f: &mut Formatter<'_>) -> FmtResult {
        write!(f, "{}", String::from(self.clone()))
    }
}

impl FromStr for FamilyRole {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(Self::from(s.to_string()))
    }
}
