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
    pub courtesy_name: Option<String>, // 字号，如"字奎山"
    pub aliases: Vec<String>, // 别名列表
    pub generation: Option<i32>, // 世代，如第五世为5
    pub generation_method: Option<String>, // 世代确定方式：auto/manual/paternal/maternal
    pub generation_notes: Option<String>, // 世代备注，解释特殊情况
    pub birth_order: Option<i32>, // 排行：1=长子，2=次子
    pub birth_order_text: Option<String>, // 排行文本："长子"、"次子"、"长女"
    pub adoption_status: Option<String>, // 'biological', 'adopted_in', 'adopted_out'
    pub adoption_from_person_id: Option<Uuid>, // 承嗣来源
    pub adoption_to_person_id: Option<Uuid>, // 出嗣去向
    pub adoption_notes: Option<String>, // 出嗣/承嗣备注
    pub residence: Option<String>, // 居住地
    pub married_out_to: Option<String>, // 女性外嫁到哪个家族
    pub gender: Gender,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_year_text: Option<String>, // 模糊年代文本，如"明朝末年"
    pub death_year_text: Option<String>, // 模糊年代文本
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
    pub courtesy_name: Option<String>, // 字号
    pub aliases: Option<Vec<String>>, // 别名列表
    pub generation: Option<i32>, // 世代
    pub generation_method: Option<String>, // auto/manual/paternal/maternal
    pub generation_notes: Option<String>, // 世代备注
    pub birth_order: Option<i32>, // 排行：1=长子，2=次子
    pub birth_order_text: Option<String>, // 排行文本："长子"、"次子"、"长女"
    pub adoption_status: Option<String>, // 'biological', 'adopted_in', 'adopted_out'
    pub adoption_from_person_id: Option<Uuid>, // 承嗣来源
    pub adoption_to_person_id: Option<Uuid>, // 出嗣去向
    pub adoption_notes: Option<String>, // 出嗣/承嗣备注
    pub residence: Option<String>, // 居住地
    pub married_out_to: Option<String>, // 女性外嫁到哪个家族
    pub gender: Gender,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_year_text: Option<String>, // 模糊年代文本
    pub death_year_text: Option<String>, // 模糊年代文本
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
    pub courtesy_name: Option<String>, // 字号
    pub aliases: Option<Vec<String>>, // 别名列表
    pub generation: Option<i32>, // 世代
    pub generation_method: Option<String>, // auto/manual/paternal/maternal
    pub generation_notes: Option<String>, // 世代备注
    pub birth_order: Option<i32>, // 排行：1=长子，2=次子
    pub birth_order_text: Option<String>, // 排行文本："长子"、"次子"、"长女"
    pub adoption_status: Option<String>, // 'biological', 'adopted_in', 'adopted_out'
    pub adoption_from_person_id: Option<Uuid>, // 承嗣来源
    pub adoption_to_person_id: Option<Uuid>, // 出嗣去向
    pub adoption_notes: Option<String>, // 出嗣/承嗣备注
    pub residence: Option<String>, // 居住地
    pub married_out_to: Option<String>, // 女性外嫁到哪个家族
    pub gender: Option<Gender>,
    pub birth_date: Option<DateTime<Utc>>,
    pub death_date: Option<DateTime<Utc>>,
    pub birth_year_text: Option<String>, // 模糊年代文本
    pub death_year_text: Option<String>, // 模糊年代文本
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

    /// Get the display name with courtesy name if available
    pub fn display_name_with_courtesy(&self) -> String {
        let base_name = self.display_name();
        match &self.courtesy_name {
            Some(courtesy) => format!("{} 字{}", base_name, courtesy),
            None => base_name,
        }
    }

    /// Get the display name (first + last only)
    pub fn display_name(&self) -> String {
        format!("{} {}", self.first_name, self.last_name)
    }

    /// Get formatted birth date or text
    pub fn birth_display(&self) -> Option<String> {
        if let Some(ref text) = self.birth_year_text {
            Some(text.clone())
        } else if let Some(date) = self.birth_date {
            Some(date.format("%Y年%m月%d日").to_string())
        } else {
            None
        }
    }

    /// Get formatted death date or text
    pub fn death_display(&self) -> Option<String> {
        if let Some(ref text) = self.death_year_text {
            Some(text.clone())
        } else if let Some(date) = self.death_date {
            Some(date.format("%Y年%m月%d日").to_string())
        } else {
            None
        }
    }

    /// Get generation display text with method info
    pub fn generation_display_detailed(&self) -> Option<String> {
        match (self.generation, &self.generation_method) {
            (Some(g), Some(method)) => {
                let base = format!("第{}世", g);
                match method.as_str() {
                    "manual" => Some(format!("{} (手动设置)", base)),
                    "paternal" => Some(format!("{} (按父系)", base)),
                    "maternal" => Some(format!("{} (按母系)", base)),
                    "auto" => Some(base),
                    _ => Some(base),
                }
            },
            (Some(g), None) => Some(format!("第{}世", g)),
            _ => None,
        }
    }

    /// Check if generation might have conflicts
    pub fn has_generation_conflicts(&self) -> bool {
        // 如果有世代备注，通常意味着存在特殊情况
        self.generation_notes.is_some() && 
        self.generation_method.as_ref().map_or(false, |m| m != "auto")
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
            courtesy_name: input.courtesy_name,
            aliases: input.aliases.unwrap_or_default(),
            generation: input.generation,
            generation_method: input.generation_method,
            generation_notes: input.generation_notes,
            birth_order: input.birth_order,
            birth_order_text: input.birth_order_text,
            adoption_status: input.adoption_status,
            adoption_from_person_id: input.adoption_from_person_id,
            adoption_to_person_id: input.adoption_to_person_id,
            adoption_notes: input.adoption_notes,
            residence: input.residence,
            married_out_to: input.married_out_to,
            gender: input.gender,
            birth_date: input.birth_date,
            death_date: input.death_date,
            birth_year_text: input.birth_year_text,
            death_year_text: input.death_year_text,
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
