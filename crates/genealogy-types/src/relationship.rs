use serde::{Deserialize, Serialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};
use std::fmt;
use std::str::FromStr;

/// Types of relationships between people
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub enum RelationshipType {
    #[default]
    Parent,
    Child,
    Spouse,
    Sibling,
    Grandparent,
    Grandchild,
    UncleAunt,
    NephewNiece,
    Cousin,
}

impl fmt::Display for RelationshipType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RelationshipType::Parent => write!(f, "parent"),
            RelationshipType::Child => write!(f, "child"),
            RelationshipType::Spouse => write!(f, "spouse"),
            RelationshipType::Sibling => write!(f, "sibling"),
            RelationshipType::Grandparent => write!(f, "grandparent"),
            RelationshipType::Grandchild => write!(f, "grandchild"),
            RelationshipType::UncleAunt => write!(f, "uncle_aunt"),
            RelationshipType::NephewNiece => write!(f, "nephew_niece"),
            RelationshipType::Cousin => write!(f, "cousin"),
        }  
    }
}

impl FromStr for RelationshipType {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_lowercase().as_str() {
            "parent" => Ok(RelationshipType::Parent),
            "child" => Ok(RelationshipType::Child),
            "spouse" => Ok(RelationshipType::Spouse),
            "sibling" => Ok(RelationshipType::Sibling),
            "grandparent" => Ok(RelationshipType::Grandparent),
            "grandchild" => Ok(RelationshipType::Grandchild),
            "uncle_aunt" => Ok(RelationshipType::UncleAunt),
            "nephew_niece" => Ok(RelationshipType::NephewNiece),
            "cousin" => Ok(RelationshipType::Cousin),
            _ => Err(format!("Unknown relationship type: {}", s)),
        }
    }
}

/// Domain model for relationships between people
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Relationship {
    pub id: Uuid,
    pub genealogy_id: Uuid,  // 关联到特定族谱
    pub person1_id: Uuid,
    pub person2_id: Uuid,
    pub relationship_type: RelationshipType,
    pub start_date: Option<DateTime<Utc>>,
    pub end_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Input model for creating a new relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateRelationshipInput {
    pub genealogy_id: Uuid,  // 关联到特定族谱
    pub person1_id: Uuid,
    pub person2_id: Uuid,
    pub relationship_type: RelationshipType,
    pub start_date: Option<DateTime<Utc>>,
    pub end_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
}

/// Input model for updating a relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateRelationshipInput {
    pub relationship_type: Option<RelationshipType>,
    pub start_date: Option<DateTime<Utc>>,
    pub end_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
}

impl RelationshipType {
    /// Get the inverse relationship type
    pub fn inverse(&self) -> Self {
        match self {
            RelationshipType::Parent => RelationshipType::Child,
            RelationshipType::Child => RelationshipType::Parent,
            RelationshipType::Spouse => RelationshipType::Spouse,
            RelationshipType::Sibling => RelationshipType::Sibling,
            RelationshipType::Grandparent => RelationshipType::Grandchild,
            RelationshipType::Grandchild => RelationshipType::Grandparent,
            RelationshipType::UncleAunt => RelationshipType::NephewNiece,
            RelationshipType::NephewNiece => RelationshipType::UncleAunt,
            RelationshipType::Cousin => RelationshipType::Cousin,
        }
    }

    /// Check if this relationship type is symmetric (same in both directions)
    pub fn is_symmetric(&self) -> bool {
        matches!(self, RelationshipType::Spouse | RelationshipType::Sibling | RelationshipType::Cousin)
    }

    /// Get display name for the relationship
    pub fn display_name(&self) -> &'static str {
        match self {
            RelationshipType::Parent => "Parent",
            RelationshipType::Child => "Child",
            RelationshipType::Spouse => "Spouse",
            RelationshipType::Sibling => "Sibling",
            RelationshipType::Grandparent => "Grandparent",
            RelationshipType::Grandchild => "Grandchild",
            RelationshipType::UncleAunt => "Uncle/Aunt",
            RelationshipType::NephewNiece => "Nephew/Niece",
            RelationshipType::Cousin => "Cousin",
        }
    }
}

impl Relationship {
    /// Check if the relationship has valid date range
    pub fn has_valid_dates(&self) -> bool {
        match (self.start_date, self.end_date) {
            (Some(start), Some(end)) => start <= end,
            _ => true, // Valid if either is missing
        }
    }

    /// Check if the relationship is currently active
    pub fn is_active(&self) -> bool {
        match self.end_date {
            Some(end_date) => Utc::now() <= end_date,
            None => true,
        }
    }

    /// Get the other person's ID in the relationship
    pub fn get_other_person_id(&self, person_id: Uuid) -> Option<Uuid> {
        if self.person1_id == person_id {
            Some(self.person2_id)
        } else if self.person2_id == person_id {
            Some(self.person1_id)
        } else {
            None
        }
    }

    /// Get the relationship type from the perspective of a specific person
    pub fn get_relationship_type_for_person(&self, person_id: Uuid) -> Option<RelationshipType> {
        if self.person1_id == person_id {
            Some(self.relationship_type.clone())
        } else if self.person2_id == person_id {
            Some(self.relationship_type.inverse())
        } else {
            None
        }
    }
}

impl From<RelationshipType> for String {
    fn from(rel_type: RelationshipType) -> Self {
        match rel_type {
            RelationshipType::Parent => "parent".to_string(),
            RelationshipType::Child => "child".to_string(),
            RelationshipType::Spouse => "spouse".to_string(),
            RelationshipType::Sibling => "sibling".to_string(),
            RelationshipType::Grandparent => "grandparent".to_string(),
            RelationshipType::Grandchild => "grandchild".to_string(),
            RelationshipType::UncleAunt => "uncle_aunt".to_string(),
            RelationshipType::NephewNiece => "nephew_niece".to_string(),
            RelationshipType::Cousin => "cousin".to_string(),
        }
    }
}

impl From<String> for RelationshipType {
    fn from(s: String) -> Self {
        match s.as_str() {
            "parent" => RelationshipType::Parent,
            "child" => RelationshipType::Child,
            "spouse" => RelationshipType::Spouse,
            "sibling" => RelationshipType::Sibling,
            "grandparent" => RelationshipType::Grandparent,
            "grandchild" => RelationshipType::Grandchild,
            "uncle_aunt" => RelationshipType::UncleAunt,
            "nephew_niece" => RelationshipType::NephewNiece,
            "cousin" => RelationshipType::Cousin,
            _ => RelationshipType::Sibling, // default
        }
    }
}

impl From<CreateRelationshipInput> for Relationship {
    fn from(input: CreateRelationshipInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            genealogy_id: input.genealogy_id,
            person1_id: input.person1_id,
            person2_id: input.person2_id,
            relationship_type: input.relationship_type,
            start_date: input.start_date,
            end_date: input.end_date,
            notes: input.notes,
            created_at: now,
            updated_at: now,
        }
    }
}