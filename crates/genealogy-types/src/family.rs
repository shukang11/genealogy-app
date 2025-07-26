use crate::common::{FamilyRole, Privacy};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Domain model for a family
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FamilySchema {
    pub id: Uuid,
    pub family_name: String,
    pub description: Option<String>,
    pub founded_date: Option<DateTime<Utc>>,
    pub origin: Option<String>,
    pub motto: Option<String>,
    pub coat_of_arms: Option<String>,
    pub privacy: Privacy,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Domain model for family membership
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FamilyMemberSchema {
    pub id: Uuid,
    pub family_id: Uuid,
    pub person_id: Uuid,
    pub role: FamilyRole,
    pub joined_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// Input model for creating a new family
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateFamilyInput {
    pub family_name: String,
    pub description: Option<String>,
    pub founded_date: Option<DateTime<Utc>>,
    pub origin: Option<String>,
    pub motto: Option<String>,
    pub coat_of_arms: Option<String>,
    pub privacy: Privacy,
}

/// Input model for updating a family
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateFamilyInput {
    pub family_name: Option<String>,
    pub description: Option<String>,
    pub founded_date: Option<DateTime<Utc>>,
    pub origin: Option<String>,
    pub motto: Option<String>,
    pub coat_of_arms: Option<String>,
    pub privacy: Option<Privacy>,
}

/// Input model for adding a member to a family
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddFamilyMemberInput {
    pub family_id: Uuid,
    pub person_id: Uuid,
    pub role: FamilyRole,
    pub joined_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
}

impl FamilySchema {
    /// Get display name for the family
    pub fn display_name(&self) -> String {
        format!("{} Family", self.family_name)
    }
}

impl FamilyMemberSchema {
    /// Check if the member is a head of the family
    pub fn is_head(&self) -> bool {
        matches!(self.role, FamilyRole::Head)
    }

    /// Check if the member is a regular member
    pub fn is_member(&self) -> bool {
        matches!(self.role, FamilyRole::Member)
    }

    /// Check if the member is a guest
    pub fn is_guest(&self) -> bool {
        matches!(self.role, FamilyRole::Guest)
    }
}

impl From<FamilyRole> for String {
    fn from(role: FamilyRole) -> Self {
        match role {
            FamilyRole::Head => "head".to_string(),
            FamilyRole::Member => "member".to_string(),
            FamilyRole::Guest => "guest".to_string(),
        }
    }
}

impl From<String> for FamilyRole {
    fn from(s: String) -> Self {
        match s.as_str() {
            "head" => FamilyRole::Head,
            "member" => FamilyRole::Member,
            "guest" => FamilyRole::Guest,
            _ => FamilyRole::Member, // default
        }
    }
}

impl From<CreateFamilyInput> for FamilySchema {
    fn from(input: CreateFamilyInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            family_name: input.family_name,
            description: input.description,
            founded_date: input.founded_date,
            origin: input.origin,
            motto: input.motto,
            coat_of_arms: input.coat_of_arms,
            privacy: input.privacy,
            created_at: now,
            updated_at: now,
        }
    }
}

impl From<AddFamilyMemberInput> for FamilyMemberSchema {
    fn from(input: AddFamilyMemberInput) -> Self {
        Self {
            id: Uuid::new_v4(),
            family_id: input.family_id,
            person_id: input.person_id,
            role: input.role,
            joined_date: input.joined_date,
            notes: input.notes,
            created_at: Utc::now(),
        }
    }
}
