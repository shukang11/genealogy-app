use crate::errors::{GenealogyError, Result};
use crate::services::{EventService, FamilyService, MediaService, PersonService};
use chrono::{DateTime, Utc};
use genealogy_database::entities::{Event, Family, Media, Person, event, family, media, person};
use genealogy_types::event::EventSchema;
use genealogy_types::event::EventType;
use genealogy_types::media::MediaType;
use genealogy_types::person::PersonSchema;
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, QuerySelect};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OverviewStats {
    pub total_persons: u64,
    pub total_families: u64,
    pub total_events: u64,
    pub total_media: u64,
    pub living_persons: u64,
    pub deceased_persons: u64,
    pub recent_events: Vec<EventSchema>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyStats {
    pub total_members: u64,
    pub generations: i32,
    pub oldest_member: Option<PersonSchema>,
    pub youngest_member: Option<PersonSchema>,
    pub members_by_generation: Vec<GenerationCount>,
    pub average_age: Option<f64>,
    pub birth_decade_distribution: Vec<DecadeCount>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationCount {
    pub generation: i32,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecadeCount {
    pub decade: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaStats {
    pub total_files: u64,
    pub total_size: i64,
    pub by_type: Vec<MediaTypeCount>,
    pub recent_uploads: Vec<String>,
    pub largest_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaTypeCount {
    pub media_type: MediaType,
    pub count: u64,
    pub total_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventTypeStats {
    pub event_type: EventType,
    pub count: u64,
    pub recent_events: Vec<EventSchema>,
}

pub struct StatsService {
    db: DatabaseConnection,
    person_service: PersonService,
    family_service: FamilyService,
    event_service: EventService,
    media_service: MediaService,
}

impl StatsService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self {
            person_service: PersonService::new(db.clone()),
            family_service: FamilyService::new(db.clone()),
            event_service: EventService::new(db.clone()),
            media_service: MediaService::new(db.clone()),
            db,
        }
    }

    pub async fn get_overview_stats(&self) -> Result<OverviewStats> {
        // Get basic counts
        let total_persons = Person::find().count(&self.db).await?;
        let total_families = Family::find().count(&self.db).await?;
        let total_events = Event::find().count(&self.db).await?;
        let total_media = Media::find().count(&self.db).await?;

        // Get living vs deceased counts
        let living_persons = Person::find()
            .filter(person::Column::IsLiving.eq(true))
            .count(&self.db)
            .await?;
        let deceased_persons = total_persons - living_persons;

        // Get recent events
        let recent_events = self.event_service.find_recent_events(5).await?;

        Ok(OverviewStats {
            total_persons,
            total_families,
            total_events,
            total_media,
            living_persons,
            deceased_persons,
            recent_events,
        })
    }

    pub async fn get_family_stats(&self, family_id: Uuid) -> Result<FamilyStats> {
        // Get family members
        let family_members = self.family_service.get_family_members(family_id).await?;
        let total_members = family_members.len() as u64;

        if total_members == 0 {
            return Ok(FamilyStats {
                total_members: 0,
                generations: 0,
                oldest_member: None,
                youngest_member: None,
                members_by_generation: Vec::new(),
                average_age: None,
                birth_decade_distribution: Vec::new(),
            });
        }

        // Get person details for all members
        let mut persons = Vec::new();
        for member in family_members {
            if let Some(person) = self.person_service.find_by_id(member.person_id).await? {
                persons.push(person);
            }
        }

        // Find oldest and youngest members
        let oldest_member = persons
            .iter()
            .filter(|p| p.birth_date.is_some())
            .min_by_key(|p| p.birth_date.unwrap())
            .cloned();

        let youngest_member = persons
            .iter()
            .filter(|p| p.birth_date.is_some())
            .max_by_key(|p| p.birth_date.unwrap())
            .cloned();

        // Calculate average age
        let ages: Vec<i32> = persons.iter().filter_map(|p| p.age()).collect();
        let average_age = if !ages.is_empty() {
            Some(ages.iter().sum::<i32>() as f64 / ages.len() as f64)
        } else {
            None
        };

        // Calculate birth decade distribution
        let birth_decade_distribution = self.calculate_birth_decade_distribution(&persons);

        // For now, we'll use a simple generation calculation
        // In a real implementation, you might want to calculate actual generations based on relationships
        let generations = if total_members > 0 {
            ((total_members as f64).log2().ceil() as i32).max(1)
        } else {
            0
        };

        let members_by_generation = vec![GenerationCount {
            generation: 1,
            count: total_members,
        }];

        Ok(FamilyStats {
            total_members,
            generations,
            oldest_member,
            youngest_member,
            members_by_generation,
            average_age,
            birth_decade_distribution,
        })
    }

    pub async fn get_media_stats(&self) -> Result<MediaStats> {
        let total_files = Media::find().count(&self.db).await?;
        let total_size = self.media_service.get_total_storage_used().await?;

        // Get counts by media type
        let mut by_type = Vec::new();
        for media_type in [
            MediaType::Photo,
            MediaType::Document,
            MediaType::Video,
            MediaType::Audio,
        ] {
            let count = self.media_service.count_by_type(media_type.clone()).await?;

            // Get total size for this type (simplified query)
            let size_result = Media::find()
                .filter(media::Column::MediaType.eq(media_type.to_string()))
                .select_only()
                .column_as(media::Column::FileSize.sum(), "total_size")
                .into_tuple::<Option<i64>>()
                .one(&self.db)
                .await?;
            let type_total_size = size_result.flatten().unwrap_or(0);

            by_type.push(MediaTypeCount {
                media_type,
                count,
                total_size: type_total_size,
            });
        }

        // Get recent uploads (file names)
        let recent_media = self.media_service.get_recent_uploads(10).await?;
        let recent_uploads = recent_media.iter().map(|m| m.file_name.clone()).collect();

        // Get largest files
        let large_files = self.media_service.find_large_files(1024 * 1024).await?; // Files > 1MB
        let largest_files = large_files
            .iter()
            .take(5)
            .map(|m| m.file_name.clone())
            .collect();

        Ok(MediaStats {
            total_files,
            total_size,
            by_type,
            recent_uploads,
            largest_files,
        })
    }

    pub async fn get_event_type_stats(&self) -> Result<Vec<EventTypeStats>> {
        let mut stats = Vec::new();

        for event_type in [
            EventType::Birth,
            EventType::Death,
            EventType::Marriage,
            EventType::Divorce,
            EventType::Baptism,
            EventType::Graduation,
            EventType::Employment,
            EventType::Migration,
            EventType::Military,
            EventType::Other,
        ] {
            let count = self.event_service.count_by_type(event_type.clone()).await?;

            // Get recent events of this type
            let all_events = self.event_service.find_by_type(event_type.clone()).await?;
            let recent_events = all_events.into_iter().take(3).collect();

            stats.push(EventTypeStats {
                event_type,
                count,
                recent_events,
            });
        }

        // Sort by count (descending)
        stats.sort_by(|a, b| b.count.cmp(&a.count));

        Ok(stats)
    }

    pub async fn get_birth_trends(&self) -> Result<Vec<DecadeCount>> {
        let all_persons = self.person_service.find_all().await?;
        Ok(self.calculate_birth_decade_distribution(&all_persons))
    }

    pub async fn get_age_distribution(&self) -> Result<Vec<(String, u64)>> {
        let living_persons = self.person_service.find_living().await?;
        let mut age_groups = vec![
            ("0-10", 0u64),
            ("11-20", 0u64),
            ("21-30", 0u64),
            ("31-40", 0u64),
            ("41-50", 0u64),
            ("51-60", 0u64),
            ("61-70", 0u64),
            ("71-80", 0u64),
            ("81-90", 0u64),
            ("90+", 0u64),
        ];

        for person in living_persons {
            if let Some(age) = person.age() {
                let index = match age {
                    0..=10 => 0,
                    11..=20 => 1,
                    21..=30 => 2,
                    31..=40 => 3,
                    41..=50 => 4,
                    51..=60 => 5,
                    61..=70 => 6,
                    71..=80 => 7,
                    81..=90 => 8,
                    _ => 9,
                };
                age_groups[index].1 += 1;
            }
        }

        Ok(age_groups
            .into_iter()
            .map(|(range, count)| (range.to_string(), count))
            .collect())
    }

    pub async fn get_location_stats(&self) -> Result<Vec<(String, u64)>> {
        // Get birth place statistics
        let birth_places = Person::find()
            .filter(person::Column::BirthPlace.is_not_null())
            .all(&self.db)
            .await?;

        let mut location_counts = std::collections::HashMap::new();
        for person in birth_places {
            if let Some(place) = person.birth_place {
                *location_counts.entry(place).or_insert(0u64) += 1;
            }
        }

        let mut sorted_locations: Vec<_> = location_counts.into_iter().collect();
        sorted_locations.sort_by(|a, b| b.1.cmp(&a.1));
        sorted_locations.truncate(10); // Top 10 locations

        Ok(sorted_locations)
    }

    fn calculate_birth_decade_distribution(&self, persons: &[PersonSchema]) -> Vec<DecadeCount> {
        let mut decade_counts = std::collections::HashMap::new();

        for person in persons {
            if let Some(birth_date) = person.birth_date {
                let year = birth_date.year();
                let decade = (year / 10) * 10;
                let decade_str = format!("{}s", decade);
                *decade_counts.entry(decade_str).or_insert(0u64) += 1;
            }
        }

        let mut distribution: Vec<_> = decade_counts
            .into_iter()
            .map(|(decade, count)| DecadeCount { decade, count })
            .collect();

        distribution.sort_by(|a, b| a.decade.cmp(&b.decade));
        distribution
    }

    pub async fn get_growth_trends(&self) -> Result<Vec<(String, u64)>> {
        // Get person creation trends by month for the last year
        let one_year_ago = Utc::now() - chrono::Duration::days(365);

        let recent_persons = Person::find()
            .filter(person::Column::CreatedAt.gte(one_year_ago))
            .order_by_asc(person::Column::CreatedAt)
            .all(&self.db)
            .await?;

        let mut monthly_counts = std::collections::HashMap::new();
        for person in recent_persons {
            let month_key = format!(
                "{}-{:02}",
                person.created_at.year(),
                person.created_at.month()
            );
            *monthly_counts.entry(month_key).or_insert(0u64) += 1;
        }

        let mut trends: Vec<_> = monthly_counts.into_iter().collect();
        trends.sort_by(|a, b| a.0.cmp(&b.0));

        Ok(trends)
    }
}
