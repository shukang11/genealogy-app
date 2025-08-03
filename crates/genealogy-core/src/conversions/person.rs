use chrono::Utc;
use genealogy_database::entities::person;
use genealogy_types::{
    CreatePersonInput, Gender, PersonSchema as DomainPerson, Privacy, UpdatePersonInput,
};
use sea_orm::ActiveValue::Set;
use uuid::Uuid;

/// Trait for converting database models to domain models
pub trait ToDomain<T> {
    fn to_domain(self) -> T;
}

/// Trait for converting domain models to database models
pub trait ToActiveModel<T> {
    fn to_active_model(self) -> T;
}

/// Conversion from database model to domain model
impl ToDomain<DomainPerson> for person::Model {
    fn to_domain(self) -> DomainPerson {
        DomainPerson {
            id: self.id,
            genealogy_id: self.genealogy_id,
            first_name: self.first_name,
            last_name: self.last_name,
            middle_name: self.middle_name,
            courtesy_name: self.courtesy_name,
            aliases: self.aliases.map(|s| serde_json::from_str(&s).unwrap_or_default()).unwrap_or_default(),
            generation: self.generation,
            generation_method: self.generation_method,
            generation_notes: self.generation_notes,
            birth_order: self.birth_order,
            birth_order_text: self.birth_order_text,
            adoption_status: self.adoption_status,
            adoption_from_person_id: self.adoption_from_person_id,
            adoption_to_person_id: self.adoption_to_person_id,
            adoption_notes: self.adoption_notes,
            residence: self.residence,
            married_out_to: self.married_out_to,
            gender: Gender::from(self.gender),
            birth_date: self.birth_date.map(|dt| dt.and_utc()),
            death_date: self.death_date.map(|dt| dt.and_utc()),
            birth_year_text: self.birth_year_text,
            death_year_text: self.death_year_text,
            birth_place: self.birth_place,
            death_place: self.death_place,
            occupation: self.occupation,
            biography: self.biography,
            avatar: self.avatar,
            is_living: self.is_living,
            privacy: Privacy::from(self.privacy),
            created_at: self.created_at.and_utc(),
            updated_at: self.updated_at.and_utc(),
        }
    }
}

/// Conversion from domain model to database active model
impl ToActiveModel<person::ActiveModel> for DomainPerson {
    fn to_active_model(self) -> person::ActiveModel {
        person::ActiveModel {
            id: Set(self.id),
            genealogy_id: Set(self.genealogy_id),
            first_name: Set(self.first_name),
            last_name: Set(self.last_name),
            middle_name: Set(self.middle_name),
            courtesy_name: Set(self.courtesy_name),
            aliases: Set(if self.aliases.is_empty() { 
                None 
            } else { 
                Some(serde_json::to_string(&self.aliases).unwrap_or_default()) 
            }),
            generation: Set(self.generation),
            generation_method: Set(self.generation_method),
            generation_notes: Set(self.generation_notes),
            birth_order: Set(self.birth_order),
            birth_order_text: Set(self.birth_order_text),
            adoption_status: Set(self.adoption_status),
            adoption_from_person_id: Set(self.adoption_from_person_id),
            adoption_to_person_id: Set(self.adoption_to_person_id),
            adoption_notes: Set(self.adoption_notes),
            residence: Set(self.residence),
            married_out_to: Set(self.married_out_to),
            gender: Set(String::from(self.gender)),
            birth_date: Set(self.birth_date.map(|dt| dt.naive_utc())),
            death_date: Set(self.death_date.map(|dt| dt.naive_utc())),
            birth_year_text: Set(self.birth_year_text),
            death_year_text: Set(self.death_year_text),
            birth_place: Set(self.birth_place),
            death_place: Set(self.death_place),
            occupation: Set(self.occupation),
            biography: Set(self.biography),
            avatar: Set(self.avatar),
            is_living: Set(self.is_living),
            privacy: Set(String::from(self.privacy)),
            created_at: Set(self.created_at.naive_utc()),
            updated_at: Set(self.updated_at.naive_utc()),
        }
    }
}

/// Helper functions for creating person active models
pub struct PersonActiveModel;

impl PersonActiveModel {
    /// Create a new ActiveModel from CreatePersonInput
    pub fn from_create_input(input: CreatePersonInput) -> person::ActiveModel {
        let now = Utc::now().naive_utc();
        person::ActiveModel {
            id: Set(Uuid::new_v4()),
            genealogy_id: Set(input.genealogy_id),
            first_name: Set(input.first_name),
            last_name: Set(input.last_name),
            middle_name: Set(input.middle_name),
            courtesy_name: Set(input.courtesy_name),
            aliases: Set(input.aliases.and_then(|aliases| {
                if aliases.is_empty() {
                    None
                } else {
                    Some(serde_json::to_string(&aliases).unwrap_or_default())
                }
            })),
            generation: Set(input.generation),
            generation_method: Set(input.generation_method),
            generation_notes: Set(input.generation_notes),
            birth_order: Set(input.birth_order),
            birth_order_text: Set(input.birth_order_text),
            adoption_status: Set(input.adoption_status),
            adoption_from_person_id: Set(input.adoption_from_person_id),
            adoption_to_person_id: Set(input.adoption_to_person_id),
            adoption_notes: Set(input.adoption_notes),
            residence: Set(input.residence),
            married_out_to: Set(input.married_out_to),
            gender: Set(String::from(input.gender)),
            birth_date: Set(input.birth_date.map(|dt| dt.naive_utc())),
            death_date: Set(input.death_date.map(|dt| dt.naive_utc())),
            birth_year_text: Set(input.birth_year_text),
            death_year_text: Set(input.death_year_text),
            birth_place: Set(input.birth_place),
            death_place: Set(input.death_place),
            occupation: Set(input.occupation),
            biography: Set(input.biography),
            avatar: Set(input.avatar),
            is_living: Set(input.is_living),
            privacy: Set(String::from(input.privacy)),
            created_at: Set(now),
            updated_at: Set(now),
        }
    }

    /// Update ActiveModel from UpdatePersonInput
    pub fn from_update_input(id: Uuid, genealogy_id: Uuid, input: UpdatePersonInput) -> person::ActiveModel {
        use sea_orm::ActiveValue::NotSet;

        person::ActiveModel {
            id: Set(id),
            genealogy_id: Set(genealogy_id),
            first_name: input.first_name.map_or(NotSet, Set),
            last_name: input.last_name.map_or(NotSet, Set),
            middle_name: Set(input.middle_name),
            courtesy_name: Set(input.courtesy_name),
            aliases: Set(input.aliases.map(|aliases| {
                if aliases.is_empty() {
                    None
                } else {
                    Some(serde_json::to_string(&aliases).unwrap_or_default())
                }
            }).flatten()),
            generation: Set(input.generation),
            generation_method: Set(input.generation_method),
            generation_notes: Set(input.generation_notes),
            birth_order: Set(input.birth_order),
            birth_order_text: Set(input.birth_order_text),
            adoption_status: Set(input.adoption_status),
            adoption_from_person_id: Set(input.adoption_from_person_id),
            adoption_to_person_id: Set(input.adoption_to_person_id),
            adoption_notes: Set(input.adoption_notes),
            residence: Set(input.residence),
            married_out_to: Set(input.married_out_to),
            gender: input.gender.map_or(NotSet, |g| Set(String::from(g))),
            birth_date: Set(input.birth_date.map(|dt| dt.naive_utc())),
            death_date: Set(input.death_date.map(|dt| dt.naive_utc())),
            birth_year_text: Set(input.birth_year_text),
            death_year_text: Set(input.death_year_text),
            birth_place: Set(input.birth_place),
            death_place: Set(input.death_place),
            occupation: Set(input.occupation),
            biography: Set(input.biography),
            avatar: Set(input.avatar),
            is_living: input.is_living.map_or(NotSet, Set),
            privacy: input.privacy.map_or(NotSet, |p| Set(String::from(p))),
            created_at: NotSet,
            updated_at: Set(Utc::now().naive_utc()),
        }
    }
}
