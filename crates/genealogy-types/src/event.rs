use crate::common::Certainty;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt::{Display, Formatter, Result as FmtResult};
use std::str::FromStr;
use uuid::Uuid;

/// Types of events in a person's life
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum EventType {
    Birth,
    Death,
    Marriage,
    Divorce,
    Baptism,
    Graduation,
    Employment,
    Migration,
    Military,
    Other,
}

/// Domain model for life events
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EventSchema {
    pub id: Uuid,
    pub person_id: Uuid,
    pub event_type: EventType,
    pub title: String,
    pub description: Option<String>,
    pub event_date: Option<DateTime<Utc>>,
    pub location: Option<String>,
    pub source: Option<String>,
    pub certainty: Certainty,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Input model for creating a new event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateEventInput {
    pub person_id: Uuid,
    pub event_type: EventType,
    pub title: String,
    pub description: Option<String>,
    pub event_date: Option<DateTime<Utc>>,
    pub location: Option<String>,
    pub source: Option<String>,
    pub certainty: Certainty,
}

/// Input model for updating an event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateEventInput {
    pub event_type: Option<EventType>,
    pub title: Option<String>,
    pub description: Option<String>,
    pub event_date: Option<DateTime<Utc>>,
    pub location: Option<String>,
    pub source: Option<String>,
    pub certainty: Option<Certainty>,
}

impl EventType {
    /// Get display name for the event type
    pub fn display_name(&self) -> &'static str {
        match self {
            EventType::Birth => "Birth",
            EventType::Death => "Death",
            EventType::Marriage => "Marriage",
            EventType::Divorce => "Divorce",
            EventType::Baptism => "Baptism",
            EventType::Graduation => "Graduation",
            EventType::Employment => "Employment",
            EventType::Migration => "Migration",
            EventType::Military => "Military Service",
            EventType::Other => "Other",
        }
    }

    /// Check if this event type is a life milestone
    pub fn is_milestone(&self) -> bool {
        matches!(
            self,
            EventType::Birth | EventType::Death | EventType::Marriage | EventType::Graduation
        )
    }

    /// Get icon name for the event type (for UI)
    pub fn icon_name(&self) -> &'static str {
        match self {
            EventType::Birth => "baby",
            EventType::Death => "cross",
            EventType::Marriage => "heart",
            EventType::Divorce => "heart-broken",
            EventType::Baptism => "droplet",
            EventType::Graduation => "graduation-cap",
            EventType::Employment => "briefcase",
            EventType::Migration => "map-pin",
            EventType::Military => "shield",
            EventType::Other => "calendar",
        }
    }
}

impl EventSchema {
    /// Get a short description of the event
    pub fn short_description(&self) -> String {
        match &self.description {
            Some(desc) if desc.len() > 100 => format!("{}...", &desc[..97]),
            Some(desc) => desc.clone(),
            None => self.title.clone(),
        }
    }

    /// Check if the event has a specific date
    pub fn has_date(&self) -> bool {
        self.event_date.is_some()
    }

    /// Get formatted date string
    pub fn formatted_date(&self) -> Option<String> {
        self.event_date
            .map(|date| date.format("%Y-%m-%d").to_string())
    }

    /// Check if the event is certain
    pub fn is_certain(&self) -> bool {
        matches!(self.certainty, Certainty::Certain)
    }
}

impl From<EventType> for String {
    fn from(event_type: EventType) -> Self {
        match event_type {
            EventType::Birth => "birth".to_string(),
            EventType::Death => "death".to_string(),
            EventType::Marriage => "marriage".to_string(),
            EventType::Divorce => "divorce".to_string(),
            EventType::Baptism => "baptism".to_string(),
            EventType::Graduation => "graduation".to_string(),
            EventType::Employment => "employment".to_string(),
            EventType::Migration => "migration".to_string(),
            EventType::Military => "military".to_string(),
            EventType::Other => "other".to_string(),
        }
    }
}

impl From<String> for EventType {
    fn from(s: String) -> Self {
        match s.as_str() {
            "birth" => EventType::Birth,
            "death" => EventType::Death,
            "marriage" => EventType::Marriage,
            "divorce" => EventType::Divorce,
            "baptism" => EventType::Baptism,
            "graduation" => EventType::Graduation,
            "employment" => EventType::Employment,
            "migration" => EventType::Migration,
            "military" => EventType::Military,
            "other" => EventType::Other,
            _ => EventType::Other, // default
        }
    }
}

impl Display for EventType {
    fn fmt(&self, f: &mut Formatter<'_>) -> FmtResult {
        write!(f, "{}", String::from(self.clone()))
    }
}

impl FromStr for EventType {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(Self::from(s.to_string()))
    }
}

impl Default for EventType {
    fn default() -> Self {
        EventType::Other
    }
}

impl From<CreateEventInput> for EventSchema {
    fn from(input: CreateEventInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            person_id: input.person_id,
            event_type: input.event_type,
            title: input.title,
            description: input.description,
            event_date: input.event_date,
            location: input.location,
            source: input.source,
            certainty: input.certainty,
            created_at: now,
            updated_at: now,
        }
    }
}
