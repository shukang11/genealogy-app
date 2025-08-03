use sea_orm::{DatabaseConnection, EntityTrait, QueryFilter, ColumnTrait, QueryOrder, QuerySelect};
use crate::errors::Result;
use genealogy_database::entities::{person, family, event, Person, Family, Event};
use genealogy_types::person::PersonSchema;
use genealogy_types::family::FamilySchema;
use genealogy_types::event::EventSchema;
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc, TimeZone};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResults {
    pub persons: Vec<PersonSchema>,
    pub families: Vec<FamilySchema>,
    pub events: Vec<EventSchema>,
    pub total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchSuggestions {
    pub suggestions: Vec<String>,
}

pub struct SearchService {
    db: DatabaseConnection,
}

impl SearchService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    pub async fn global_search(&self, query: &str, search_type: Option<&str>, limit: Option<u64>) -> Result<SearchResults> {
        let search_limit = limit.unwrap_or(20);
        
        let (persons, families, events) = match search_type {
            Some("person") => (
                self.search_persons(query, Some(search_limit)).await?,
                Vec::new(),
                Vec::new(),
            ),
            Some("family") => (
                Vec::new(),
                self.search_families(query, Some(search_limit)).await?,
                Vec::new(),
            ),
            Some("event") => (
                Vec::new(),
                Vec::new(),
                self.search_events(query, Some(search_limit)).await?,
            ),
            _ => {
                // Search all types with equal distribution
                let per_type_limit = search_limit / 3;
                let remainder = search_limit % 3;
                
                let person_limit = per_type_limit + if remainder > 0 { 1 } else { 0 };
                let family_limit = per_type_limit + if remainder > 1 { 1 } else { 0 };
                let event_limit = per_type_limit;
                
                (
                    self.search_persons(query, Some(person_limit)).await?,
                    self.search_families(query, Some(family_limit)).await?,
                    self.search_events(query, Some(event_limit)).await?,
                )
            }
        };

        let total = persons.len() + families.len() + events.len();

        Ok(SearchResults {
            persons,
            families,
            events,
            total,
        })
    }

    pub async fn search_persons(&self, query: &str, limit: Option<u64>) -> Result<Vec<PersonSchema>> {
        let mut db_query = Person::find()
            .filter(
                person::Column::FirstName.contains(query)
                    .or(person::Column::LastName.contains(query))
                    .or(person::Column::MiddleName.contains(query))
                    .or(person::Column::CourtesyName.contains(query))
                    .or(person::Column::Aliases.contains(query))
                    .or(person::Column::Occupation.contains(query))
                    .or(person::Column::BirthPlace.contains(query))
                    .or(person::Column::DeathPlace.contains(query))
                    .or(person::Column::BirthYearText.contains(query))
                    .or(person::Column::DeathYearText.contains(query))
                    .or(person::Column::Biography.contains(query))
                    .or(person::Column::GenerationNotes.contains(query))
            )
            .order_by_desc(person::Column::UpdatedAt);

        if let Some(limit) = limit {
            db_query = db_query.limit(limit);
        }

        let persons = db_query.all(&self.db).await?;
        Ok(persons.into_iter().map(|p| self.person_db_to_domain(p)).collect())
    }

    pub async fn search_families(&self, query: &str, limit: Option<u64>) -> Result<Vec<FamilySchema>> {
        let mut db_query = Family::find()
            .filter(
                family::Column::FamilyName.contains(query)
                    .or(family::Column::Description.contains(query))
                    .or(family::Column::Origin.contains(query))
                    .or(family::Column::Motto.contains(query))
            )
            .order_by_desc(family::Column::UpdatedAt);

        if let Some(limit) = limit {
            db_query = db_query.limit(limit);
        }

        let families = db_query.all(&self.db).await?;
        Ok(families.into_iter().map(|f| self.family_db_to_domain(f)).collect())
    }

    pub async fn search_events(&self, query: &str, limit: Option<u64>) -> Result<Vec<EventSchema>> {
        let mut db_query = Event::find()
            .filter(
                event::Column::Title.contains(query)
                    .or(event::Column::Description.contains(query))
                    .or(event::Column::Location.contains(query))
                    .or(event::Column::Source.contains(query))
            )
            .order_by_desc(event::Column::UpdatedAt);

        if let Some(limit) = limit {
            db_query = db_query.limit(limit);
        }

        let events = db_query.all(&self.db).await?;
        Ok(events.into_iter().map(|e| self.event_db_to_domain(e)).collect())
    }

    pub async fn get_search_suggestions(&self, query: &str, limit: Option<u64>) -> Result<SearchSuggestions> {
        let suggestion_limit = limit.unwrap_or(10);
        let mut suggestions = Vec::new();

        // Get person name suggestions
        let persons = Person::find()
            .filter(
                person::Column::FirstName.starts_with(query)
                    .or(person::Column::LastName.starts_with(query))
                    .or(person::Column::CourtesyName.starts_with(query))
            )
            .limit(suggestion_limit / 3)
            .all(&self.db)
            .await?;

        for person in persons {
            suggestions.push(format!("{} {}", person.first_name, person.last_name));
            if let Some(courtesy_name) = person.courtesy_name {
                suggestions.push(format!("{} {} 字{}", person.first_name, person.last_name, courtesy_name));
            }
        }

        // Get family name suggestions
        let families = Family::find()
            .filter(family::Column::FamilyName.starts_with(query))
            .limit(suggestion_limit / 3)
            .all(&self.db)
            .await?;

        for family in families {
            suggestions.push(family.family_name);
        }

        // Get event title suggestions
        let events = Event::find()
            .filter(event::Column::Title.starts_with(query))
            .limit(suggestion_limit / 3)
            .all(&self.db)
            .await?;

        for event in events {
            suggestions.push(event.title);
        }

        // Remove duplicates and sort
        suggestions.sort();
        suggestions.dedup();
        suggestions.truncate(suggestion_limit as usize);

        Ok(SearchSuggestions { suggestions })
    }

    pub async fn search_by_location(&self, location: &str) -> Result<SearchResults> {
        let persons = Person::find()
            .filter(
                person::Column::BirthPlace.contains(location)
                    .or(person::Column::DeathPlace.contains(location))
            )
            .all(&self.db)
            .await?;

        let events = Event::find()
            .filter(event::Column::Location.contains(location))
            .all(&self.db)
            .await?;

        let families = Family::find()
            .filter(family::Column::Origin.contains(location))
            .all(&self.db)
            .await?;

        let total = persons.len() + families.len() + events.len();

        Ok(SearchResults {
            persons: persons.into_iter().map(|p| self.person_db_to_domain(p)).collect(),
            families: families.into_iter().map(|f| self.family_db_to_domain(f)).collect(),
            events: events.into_iter().map(|e| self.event_db_to_domain(e)).collect(),
            total,
        })
    }

    pub async fn search_by_date_range(
        &self,
        start_date: chrono::DateTime<chrono::Utc>,
        end_date: chrono::DateTime<chrono::Utc>,
    ) -> Result<SearchResults> {
        let persons = Person::find()
            .filter(
                person::Column::BirthDate.between(start_date, end_date)
                    .or(person::Column::DeathDate.between(start_date, end_date))
            )
            .all(&self.db)
            .await?;

        let events = Event::find()
            .filter(event::Column::EventDate.between(start_date, end_date))
            .all(&self.db)
            .await?;

        let families = Family::find()
            .filter(family::Column::FoundedDate.between(start_date, end_date))
            .all(&self.db)
            .await?;

        let total = persons.len() + families.len() + events.len();

        Ok(SearchResults {
            persons: persons.into_iter().map(|p| self.person_db_to_domain(p)).collect(),
            families: families.into_iter().map(|f| self.family_db_to_domain(f)).collect(),
            events: events.into_iter().map(|e| self.event_db_to_domain(e)).collect(),
            total,
        })
    }

    pub async fn advanced_person_search(
        &self,
        first_name: Option<&str>,
        last_name: Option<&str>,
        birth_year: Option<i32>,
        death_year: Option<i32>,
        location: Option<&str>,
        is_living: Option<bool>,
    ) -> Result<Vec<PersonSchema>> {
        let mut query = Person::find();

        if let Some(first_name) = first_name {
            query = query.filter(person::Column::FirstName.contains(first_name));
        }
        if let Some(last_name) = last_name {
            query = query.filter(person::Column::LastName.contains(last_name));
        }
        if let Some(birth_year) = birth_year {
            // Filter by birth year
            let start_of_year = chrono::Utc.with_ymd_and_hms(birth_year, 1, 1, 0, 0, 0).unwrap();
            let end_of_year = chrono::Utc.with_ymd_and_hms(birth_year, 12, 31, 23, 59, 59).unwrap();
            query = query.filter(person::Column::BirthDate.between(start_of_year, end_of_year));
        }
        if let Some(death_year) = death_year {
            // Filter by death year
            let start_of_year = chrono::Utc.with_ymd_and_hms(death_year, 1, 1, 0, 0, 0).unwrap();
            let end_of_year = chrono::Utc.with_ymd_and_hms(death_year, 12, 31, 23, 59, 59).unwrap();
            query = query.filter(person::Column::DeathDate.between(start_of_year, end_of_year));
        }
        if let Some(location) = location {
            query = query.filter(
                person::Column::BirthPlace.contains(location)
                    .or(person::Column::DeathPlace.contains(location))
            );
        }
        if let Some(is_living) = is_living {
            query = query.filter(person::Column::IsLiving.eq(is_living));
        }

        let persons = query.all(&self.db).await?;
        Ok(persons.into_iter().map(|p| self.person_db_to_domain(p)).collect())
    }

    // Helper methods for conversions
    fn person_db_to_domain(&self, db_person: person::Model) -> PersonSchema {
        use genealogy_types::common::{Gender, Privacy};
        
        PersonSchema {
            id: db_person.id,
            genealogy_id: db_person.genealogy_id,
            first_name: db_person.first_name,
            last_name: db_person.last_name,
            middle_name: db_person.middle_name,
            courtesy_name: db_person.courtesy_name,
            aliases: db_person.aliases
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
            gender: db_person.gender.parse().unwrap_or(Gender::Unknown),
            birth_date: db_person.birth_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            death_date: db_person.death_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            birth_year_text: db_person.birth_year_text,
            death_year_text: db_person.death_year_text,
            birth_place: db_person.birth_place,
            death_place: db_person.death_place,
            occupation: db_person.occupation,
            biography: db_person.biography,
            avatar: db_person.avatar,
            is_living: db_person.is_living,
            privacy: db_person.privacy.parse().unwrap_or(Privacy::Public),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_person.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_person.updated_at, Utc),
        }
    }

    fn family_db_to_domain(&self, db_family: family::Model) -> FamilySchema {
        use genealogy_types::common::Privacy;
        
        FamilySchema {
            id: db_family.id,
            family_name: db_family.family_name,
            description: db_family.description,
            founded_date: db_family.founded_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            origin: db_family.origin,
            motto: db_family.motto,
            coat_of_arms: db_family.coat_of_arms,
            privacy: db_family.privacy.parse().unwrap_or(Privacy::Public),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_family.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_family.updated_at, Utc),
        }
    }

    fn event_db_to_domain(&self, db_event: event::Model) -> EventSchema {
        use genealogy_types::common::Certainty;
        
        EventSchema {
            id: db_event.id,
            person_id: db_event.person_id,
            event_type: db_event.event_type.parse().unwrap_or_default(),
            title: db_event.title,
            description: db_event.description,
            event_date: db_event.event_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            location: db_event.location,
            source: db_event.source,
            certainty: db_event.certainty.parse().unwrap_or(Certainty::Unknown),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_event.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_event.updated_at, Utc),
        }
    }
}