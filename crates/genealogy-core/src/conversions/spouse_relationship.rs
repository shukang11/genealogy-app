use chrono::Utc;
use genealogy_database::entities::spouse_relationship;
use genealogy_types::{
    CreateSpouseRelationshipInput, SpouseRelationshipSchema as DomainSpouseRelationship, 
    UpdateSpouseRelationshipInput, MarriageType,
};
use sea_orm::ActiveValue::Set;
use uuid::Uuid;

use super::person::{ToDomain, ToActiveModel};

/// Conversion from database model to domain model
impl ToDomain<DomainSpouseRelationship> for spouse_relationship::Model {
    fn to_domain(self) -> DomainSpouseRelationship {
        DomainSpouseRelationship {
            id: self.id,
            genealogy_id: self.genealogy_id,
            husband_id: self.husband_id,
            wife_id: self.wife_id,
            marriage_order: self.marriage_order,
            marriage_type: match self.marriage_type.as_str() {
                "primary" => MarriageType::Primary,
                "secondary" => MarriageType::Secondary,
                "concubine" => MarriageType::Concubine,
                _ => MarriageType::Primary,
            },
            marriage_date: self.marriage_date.map(|dt| dt.and_utc()),
            marriage_date_text: self.marriage_date_text,
            divorce_date: self.divorce_date.map(|dt| dt.and_utc()),
            death_end_date: self.death_end_date.map(|dt| dt.and_utc()),
            notes: self.notes,
            created_at: self.created_at.and_utc(),
            updated_at: self.updated_at.and_utc(),
        }
    }
}

/// Conversion from domain model to database active model
impl ToActiveModel<spouse_relationship::ActiveModel> for DomainSpouseRelationship {
    fn to_active_model(self) -> spouse_relationship::ActiveModel {
        spouse_relationship::ActiveModel {
            id: Set(self.id),
            genealogy_id: Set(self.genealogy_id),
            husband_id: Set(self.husband_id),
            wife_id: Set(self.wife_id),
            marriage_order: Set(self.marriage_order),
            marriage_type: Set(match self.marriage_type {
                MarriageType::Primary => "primary".to_string(),
                MarriageType::Secondary => "secondary".to_string(),
                MarriageType::Concubine => "concubine".to_string(),
            }),
            marriage_date: Set(self.marriage_date.map(|dt| dt.naive_utc())),
            marriage_date_text: Set(self.marriage_date_text),
            divorce_date: Set(self.divorce_date.map(|dt| dt.naive_utc())),
            death_end_date: Set(self.death_end_date.map(|dt| dt.naive_utc())),
            notes: Set(self.notes),
            created_at: Set(self.created_at.naive_utc()),
            updated_at: Set(self.updated_at.naive_utc()),
        }
    }
}

/// Helper functions for creating spouse relationship active models
pub struct SpouseRelationshipActiveModel;

impl SpouseRelationshipActiveModel {
    /// Create a new ActiveModel from CreateSpouseRelationshipInput
    pub fn from_create_input(input: CreateSpouseRelationshipInput) -> spouse_relationship::ActiveModel {
        let now = Utc::now().naive_utc();
        spouse_relationship::ActiveModel {
            id: Set(Uuid::new_v4()),
            genealogy_id: Set(input.genealogy_id),
            husband_id: Set(input.husband_id),
            wife_id: Set(input.wife_id),
            marriage_order: Set(input.marriage_order.unwrap_or(1)),
            marriage_type: Set(input.marriage_type.map_or("primary".to_string(), |mt| match mt {
                MarriageType::Primary => "primary".to_string(),
                MarriageType::Secondary => "secondary".to_string(),
                MarriageType::Concubine => "concubine".to_string(),
            })),
            marriage_date: Set(input.marriage_date.map(|dt| dt.naive_utc())),
            marriage_date_text: Set(input.marriage_date_text),
            divorce_date: Set(input.divorce_date.map(|dt| dt.naive_utc())),
            death_end_date: Set(input.death_end_date.map(|dt| dt.naive_utc())),
            notes: Set(input.notes),
            created_at: Set(now),
            updated_at: Set(now),
        }
    }

    /// Update ActiveModel from UpdateSpouseRelationshipInput
    pub fn from_update_input(id: Uuid, genealogy_id: Uuid, input: UpdateSpouseRelationshipInput) -> spouse_relationship::ActiveModel {
        use sea_orm::ActiveValue::NotSet;

        spouse_relationship::ActiveModel {
            id: Set(id),
            genealogy_id: Set(genealogy_id),
            husband_id: NotSet,
            wife_id: NotSet,
            marriage_order: Set(input.marriage_order.unwrap_or(1)),
            marriage_type: Set(input.marriage_type.map_or("primary".to_string(), |mt| match mt {
                MarriageType::Primary => "primary".to_string(),
                MarriageType::Secondary => "secondary".to_string(),
                MarriageType::Concubine => "concubine".to_string(),
            })),
            marriage_date: Set(input.marriage_date.map(|dt| dt.naive_utc())),
            marriage_date_text: Set(input.marriage_date_text),
            divorce_date: Set(input.divorce_date.map(|dt| dt.naive_utc())),
            death_end_date: Set(input.death_end_date.map(|dt| dt.naive_utc())),
            notes: Set(input.notes),
            created_at: NotSet,
            updated_at: Set(Utc::now().naive_utc()),
        }
    }
}