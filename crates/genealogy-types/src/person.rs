use crate::common::{Gender, Privacy};
use chrono::{DateTime, Datelike, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Domain model for a person in the genealogy system
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PersonSchema {
    pub id: Uuid,
    pub genealogy_id: Uuid,  // 关联到特定族谱
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub gender: Gender,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_place: Option<String>,
    pub death_place: Option<String>,
    pub occupation: Option<String>,
    pub biography: Option<String>,
    pub avatar: Option<String>,
    pub is_living: bool,
    pub privacy: Privacy,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Input model for creating a new person
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePersonInput {
    pub genealogy_id: Uuid,  // 关联到特定族谱
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub gender: Gender,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_place: Option<String>,
    pub death_place: Option<String>,
    pub occupation: Option<String>,
    pub biography: Option<String>,
    pub avatar: Option<String>,
    pub is_living: bool,
    pub privacy: Privacy,
}

/// Input model for updating a person
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePersonInput {
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub middle_name: Option<String>,
    pub gender: Option<Gender>,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_place: Option<String>,
    pub death_place: Option<String>,
    pub occupation: Option<String>,
    pub biography: Option<String>,
    pub avatar: Option<String>,
    pub is_living: Option<bool>,
    pub privacy: Option<Privacy>,
}

/// Summary information for a person (for lists and search results)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonSummary {
    pub id: Uuid,
    pub first_name: String,
    pub last_name: String,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub is_living: bool,
    pub avatar: Option<String>,
}

impl PersonSchema {
    /// Get the full name of the person
    pub fn full_name(&self) -> String {
        match &self.middle_name {
            Some(middle) => format!("{} {} {}", self.first_name, middle, self.last_name),
            None => format!("{} {}", self.first_name, self.last_name),
        }
    }

    /// Get the display name (first + last only)
    pub fn display_name(&self) -> String {
        format!("{} {}", self.first_name, self.last_name)
    }

    /// Check if the person has valid date range
    pub fn has_valid_dates(&self) -> bool {
        match (self.birth_date, self.death_date) {
            (Some(birth), Some(death)) => birth <= death,
            _ => true, // Valid if either is missing
        }
    }

    /// Get age in years (if calculable)
    pub fn age(&self) -> Option<i32> {
        let birth = self.birth_date?;
        let end_date = self.death_date.unwrap_or_else(Utc::now);

        let years = end_date.year() - birth.year();
        Some(years)
    }

    /// Check if the person is deceased
    pub fn is_deceased(&self) -> bool {
        !self.is_living || self.death_date.is_some()
    }

    /// Convert to summary
    pub fn to_summary(&self) -> PersonSummary {
        PersonSummary {
            id: self.id,
            first_name: self.first_name.clone(),
            last_name: self.last_name.clone(),
            birth_date: self.birth_date,
            death_date: self.death_date,
            is_living: self.is_living,
            avatar: self.avatar.clone(),
        }
    }
}

impl From<CreatePersonInput> for PersonSchema {
    fn from(input: CreatePersonInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            genealogy_id: input.genealogy_id,
            first_name: input.first_name,
            last_name: input.last_name,
            middle_name: input.middle_name,
            gender: input.gender,
            birth_date: input.birth_date,
            death_date: input.death_date,
            birth_place: input.birth_place,
            death_place: input.death_place,
            occupation: input.occupation,
            biography: input.biography,
            avatar: input.avatar,
            is_living: input.is_living,
            privacy: input.privacy,
            created_at: now,
            updated_at: now,
        }
    }
}
