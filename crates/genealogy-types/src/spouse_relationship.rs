use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Spouse relationship domain model
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SpouseRelationshipSchema {
    pub id: Uuid,
    pub genealogy_id: Uuid,
    pub husband_id: Uuid,
    pub wife_id: Uuid,
    pub marriage_order: i32, // 1=正室，2=继室，3=侧室
    pub marriage_type: MarriageType,
    pub marriage_date: Option<DateTime<Utc>>,
    pub marriage_date_text: Option<String>, // 模糊日期文本
    pub divorce_date: Option<DateTime<Utc>>,
    pub death_end_date: Option<DateTime<Utc>>, // 因死亡结束的婚姻
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Marriage type enumeration
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MarriageType {
    Primary,   // 正室
    Secondary, // 继室
    Concubine, // 侧室/妾
}

impl Default for MarriageType {
    fn default() -> Self {
        MarriageType::Primary
    }
}

impl std::fmt::Display for MarriageType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            MarriageType::Primary => write!(f, "正室"),
            MarriageType::Secondary => write!(f, "继室"),
            MarriageType::Concubine => write!(f, "侧室"),
        }
    }
}

/// Input model for creating a spouse relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSpouseRelationshipInput {
    pub genealogy_id: Uuid,
    pub husband_id: Uuid,
    pub wife_id: Uuid,
    pub marriage_order: Option<i32>,
    pub marriage_type: Option<MarriageType>,
    pub marriage_date: Option<DateTime<Utc>>,
    pub marriage_date_text: Option<String>,
    pub divorce_date: Option<DateTime<Utc>>,
    pub death_end_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
}

/// Input model for updating a spouse relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateSpouseRelationshipInput {
    pub marriage_order: Option<i32>,
    pub marriage_type: Option<MarriageType>,
    pub marriage_date: Option<DateTime<Utc>>,
    pub marriage_date_text: Option<String>,
    pub divorce_date: Option<DateTime<Utc>>,
    pub death_end_date: Option<DateTime<Utc>>,
    pub notes: Option<String>,
}

impl SpouseRelationshipSchema {
    /// Get the marriage type display text
    pub fn marriage_type_display(&self) -> String {
        match self.marriage_order {
            1 => format!("{}（{}）", self.marriage_type, "正室"),
            order => format!("{}（第{}位）", self.marriage_type, order),
        }
    }

    /// Get formatted marriage date
    pub fn marriage_date_display(&self) -> Option<String> {
        if let Some(ref text) = self.marriage_date_text {
            Some(text.clone())
        } else if let Some(date) = self.marriage_date {
            Some(date.format("%Y年%m月%d日").to_string())
        } else {
            None
        }
    }

    /// Check if the marriage is currently active
    pub fn is_active(&self) -> bool {
        self.divorce_date.is_none() && self.death_end_date.is_none()
    }

    /// Get the end reason of the marriage
    pub fn end_reason_display(&self) -> Option<String> {
        if self.divorce_date.is_some() {
            Some("离异".to_string())
        } else if self.death_end_date.is_some() {
            Some("丧偶".to_string())
        } else {
            None
        }
    }
}

impl From<CreateSpouseRelationshipInput> for SpouseRelationshipSchema {
    fn from(input: CreateSpouseRelationshipInput) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4(),
            genealogy_id: input.genealogy_id,
            husband_id: input.husband_id,
            wife_id: input.wife_id,
            marriage_order: input.marriage_order.unwrap_or(1),
            marriage_type: input.marriage_type.unwrap_or_default(),
            marriage_date: input.marriage_date,
            marriage_date_text: input.marriage_date_text,
            divorce_date: input.divorce_date,
            death_end_date: input.death_end_date,
            notes: input.notes,
            created_at: now,
            updated_at: now,
        }
    }
}