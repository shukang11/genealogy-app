use crate::errors::{GenealogyError, Result};
use chrono::{DateTime, Utc};
use genealogy_database::entities::{Person, person};
use genealogy_types::person::{CreatePersonInput, PersonSchema, PersonSummary, UpdatePersonInput};
use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set};
use uuid::Uuid;

pub struct PersonService {
    db: DatabaseConnection,
}

impl PersonService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    pub async fn find_all(&self) -> Result<Vec<PersonSchema>> {
        let persons = Person::find().all(&self.db).await?;
        Ok(persons.into_iter().map(|p| self.db_to_domain(p)).collect())
    }

    pub async fn find_by_id(&self, id: Uuid) -> Result<Option<PersonSchema>> {
        let person = Person::find_by_id(id).one(&self.db).await?;
        Ok(person.map(|p| self.db_to_domain(p)))
    }

    pub async fn create(&self, input: CreatePersonInput) -> Result<PersonSchema> {
        let domain_person = PersonSchema::from(input);
        let active_model = self.domain_to_db_active(&domain_person, true);
        let person = active_model.insert(&self.db).await?;
        Ok(self.db_to_domain(person))
    }

    pub async fn update(&self, id: Uuid, input: UpdatePersonInput) -> Result<PersonSchema> {
        let existing = Person::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Person with id {} not found", id)))?;

        let mut active_model = person::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(first_name) = input.first_name {
            active_model.first_name = Set(first_name);
        }
        if let Some(last_name) = input.last_name {
            active_model.last_name = Set(last_name);
        }
        if let Some(middle_name) = input.middle_name {
            active_model.middle_name = Set(Some(middle_name));
        }
        if let Some(gender) = input.gender {
            active_model.gender = Set(gender.to_string());
        }
        if let Some(birth_date) = input.birth_date {
            active_model.birth_date = Set(Some(birth_date.naive_utc()));
        }
        if let Some(death_date) = input.death_date {
            active_model.death_date = Set(Some(death_date.naive_utc()));
        }
        if let Some(birth_place) = input.birth_place {
            active_model.birth_place = Set(Some(birth_place));
        }
        if let Some(death_place) = input.death_place {
            active_model.death_place = Set(Some(death_place));
        }
        if let Some(occupation) = input.occupation {
            active_model.occupation = Set(Some(occupation));
        }
        if let Some(biography) = input.biography {
            active_model.biography = Set(Some(biography));
        }
        if let Some(avatar) = input.avatar {
            active_model.avatar = Set(Some(avatar));
        }
        if let Some(is_living) = input.is_living {
            active_model.is_living = Set(is_living);
        }
        if let Some(privacy) = input.privacy {
            active_model.privacy = Set(privacy.to_string());
        }

        let person = active_model.update(&self.db).await?;
        Ok(self.db_to_domain(person))
    }

    pub async fn delete(&self, id: Uuid) -> Result<()> {
        Person::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    pub async fn find_by_name(
        &self,
        first_name: &str,
        last_name: &str,
    ) -> Result<Vec<PersonSchema>> {
        let persons = Person::find()
            .filter(person::Column::FirstName.contains(first_name))
            .filter(person::Column::LastName.contains(last_name))
            .all(&self.db)
            .await?;
        Ok(persons.into_iter().map(|p| self.db_to_domain(p)).collect())
    }

    pub async fn find_living(&self) -> Result<Vec<PersonSchema>> {
        let persons = Person::find()
            .filter(person::Column::IsLiving.eq(true))
            .all(&self.db)
            .await?;
        Ok(persons.into_iter().map(|p| self.db_to_domain(p)).collect())
    }

    pub async fn get_summaries(&self) -> Result<Vec<PersonSummary>> {
        let persons = Person::find().all(&self.db).await?;
        Ok(persons
            .into_iter()
            .map(|p| self.db_to_domain(p).to_summary())
            .collect())
    }

    fn db_to_domain(&self, db_person: person::Model) -> PersonSchema {
        PersonSchema {
            id: db_person.id,
            genealogy_id: db_person.genealogy_id,
            first_name: db_person.first_name,
            last_name: db_person.last_name,
            middle_name: db_person.middle_name,
            courtesy_name: db_person.courtesy_name,
            aliases: db_person
                .aliases
                .map(|s| serde_json::from_str(&s).unwrap_or_default())
                .unwrap_or_default(),
            generation: db_person.generation,
            generation_method: db_person.generation_method,
            generation_notes: db_person.generation_notes,
            birth_order: db_person.birth_order,
            birth_order_text: db_person.birth_order_text,
            adoption_status: db_person.adoption_status,
            adoption_from_person_id: db_person.adoption_from_person_id,
            adoption_to_person_id: db_person.adoption_to_person_id,
            adoption_notes: db_person.adoption_notes,
            residence: db_person.residence,
            married_out_to: db_person.married_out_to,
            gender: db_person.gender.parse().unwrap_or_default(),
            birth_date: db_person
                .birth_date
                .map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            death_date: db_person
                .death_date
                .map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            birth_year_text: db_person.birth_year_text,
            death_year_text: db_person.death_year_text,
            birth_place: db_person.birth_place,
            death_place: db_person.death_place,
            occupation: db_person.occupation,
            biography: db_person.biography,
            avatar: db_person.avatar,
            is_living: db_person.is_living,
            privacy: db_person.privacy.parse().unwrap_or_default(),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_person.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_person.updated_at, Utc),
        }
    }

    fn domain_to_db_active(
        &self,
        domain_person: &PersonSchema,
        is_new: bool,
    ) -> person::ActiveModel {
        if is_new {
            person::ActiveModel {
                id: Set(domain_person.id),
                genealogy_id: Set(domain_person.genealogy_id),
                first_name: Set(domain_person.first_name.clone()),
                last_name: Set(domain_person.last_name.clone()),
                middle_name: Set(domain_person.middle_name.clone()),
                courtesy_name: Set(domain_person.courtesy_name.clone()),
                aliases: Set(if domain_person.aliases.is_empty() {
                    None
                } else {
                    Some(serde_json::to_string(&domain_person.aliases).unwrap_or_default())
                }),
                generation: Set(domain_person.generation),
                generation_method: Set(domain_person.generation_method.clone()),
                generation_notes: Set(domain_person.generation_notes.clone()),
                birth_order: Set(domain_person.birth_order),
                birth_order_text: Set(domain_person.birth_order_text.clone()),
                adoption_status: Set(domain_person.adoption_status.clone()),
                adoption_from_person_id: Set(domain_person.adoption_from_person_id),
                adoption_to_person_id: Set(domain_person.adoption_to_person_id),
                adoption_notes: Set(domain_person.adoption_notes.clone()),
                residence: Set(domain_person.residence.clone()),
                married_out_to: Set(domain_person.married_out_to.clone()),
                gender: Set(domain_person.gender.to_string()),
                birth_date: Set(domain_person.birth_date.map(|dt| dt.naive_utc())),
                death_date: Set(domain_person.death_date.map(|dt| dt.naive_utc())),
                birth_year_text: Set(domain_person.birth_year_text.clone()),
                death_year_text: Set(domain_person.death_year_text.clone()),
                birth_place: Set(domain_person.birth_place.clone()),
                death_place: Set(domain_person.death_place.clone()),
                occupation: Set(domain_person.occupation.clone()),
                biography: Set(domain_person.biography.clone()),
                avatar: Set(domain_person.avatar.clone()),
                is_living: Set(domain_person.is_living),
                privacy: Set(domain_person.privacy.to_string()),
                created_at: Set(domain_person.created_at.naive_utc()),
                updated_at: Set(domain_person.updated_at.naive_utc()),
            }
        } else {
            person::ActiveModel {
                id: Set(domain_person.id),
                genealogy_id: Set(domain_person.genealogy_id),
                first_name: Set(domain_person.first_name.clone()),
                last_name: Set(domain_person.last_name.clone()),
                middle_name: Set(domain_person.middle_name.clone()),
                courtesy_name: Set(domain_person.courtesy_name.clone()),
                aliases: Set(if domain_person.aliases.is_empty() {
                    None
                } else {
                    Some(serde_json::to_string(&domain_person.aliases).unwrap_or_default())
                }),
                generation: Set(domain_person.generation),
                generation_method: Set(domain_person.generation_method.clone()),
                generation_notes: Set(domain_person.generation_notes.clone()),
                birth_order: Set(domain_person.birth_order),
                birth_order_text: Set(domain_person.birth_order_text.clone()),
                adoption_status: Set(domain_person.adoption_status.clone()),
                adoption_from_person_id: Set(domain_person.adoption_from_person_id),
                adoption_to_person_id: Set(domain_person.adoption_to_person_id),
                adoption_notes: Set(domain_person.adoption_notes.clone()),
                residence: Set(domain_person.residence.clone()),
                married_out_to: Set(domain_person.married_out_to.clone()),
                gender: Set(domain_person.gender.to_string()),
                birth_date: Set(domain_person.birth_date.map(|dt| dt.naive_utc())),
                death_date: Set(domain_person.death_date.map(|dt| dt.naive_utc())),
                birth_year_text: Set(domain_person.birth_year_text.clone()),
                death_year_text: Set(domain_person.death_year_text.clone()),
                birth_place: Set(domain_person.birth_place.clone()),
                death_place: Set(domain_person.death_place.clone()),
                occupation: Set(domain_person.occupation.clone()),
                biography: Set(domain_person.biography.clone()),
                avatar: Set(domain_person.avatar.clone()),
                is_living: Set(domain_person.is_living),
                privacy: Set(domain_person.privacy.to_string()),
                updated_at: Set(Utc::now().naive_utc()),
                ..Default::default()
            }
        }
    }
}
