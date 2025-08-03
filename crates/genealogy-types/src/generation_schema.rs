use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Generation schema domain model
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GenerationSchemaSchema {
    pub id: Uuid,
    pub genealogy_id: Uuid,
    pub generation_number: i32, // 世代编号：1、2、3...
    pub generation_character: Option<String>, // 辈分字："联"、"世"、"树"、"德"等
    pub generation_name: Option<String>, // 世代名称："第一世"、"第二世"
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// Input model for creating a generation schema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateGenerationSchemaInput {
    pub genealogy_id: Uuid,
    pub generation_number: i32,
    pub generation_character: Option<String>,
    pub generation_name: Option<String>,
    pub notes: Option<String>,
}

/// Input model for updating a generation schema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateGenerationSchemaInput {
    pub generation_character: Option<String>,
    pub generation_name: Option<String>,
    pub notes: Option<String>,
}

/// Complete generation sequence for a genealogy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationSequence {
    pub genealogy_id: Uuid,
    pub generations: Vec<GenerationSchemaSchema>,
    pub sequence_text: String, // 完整的辈分字序列，如"联世树德大万代兴发长"
}

impl GenerationSchemaSchema {
    /// Get formatted generation display
    pub fn generation_display(&self) -> String {
        match (&self.generation_name, &self.generation_character) {
            (Some(name), Some(character)) => format!("{} ({}字辈)", name, character),
            (Some(name), None) => name.clone(),
            (None, Some(character)) => format!("第{}世 ({}字辈)", self.generation_number, character),
            (None, None) => format!("第{}世", self.generation_number),
        }
    }

    /// Get short display (character or number)
    pub fn short_display(&self) -> String {
        self.generation_character
            .clone()
            .unwrap_or_else(|| self.generation_number.to_string())
    }
}

impl GenerationSequence {
    /// Create a new generation sequence from individual schemas
    pub fn new(genealogy_id: Uuid, mut generations: Vec<GenerationSchemaSchema>) -> Self {
        // Sort by generation number
        generations.sort_by_key(|g| g.generation_number);
        
        // Build sequence text from characters
        let sequence_text = generations
            .iter()
            .filter_map(|g| g.generation_character.clone())
            .collect::<Vec<String>>()
            .join("");

        Self {
            genealogy_id,
            generations,
            sequence_text,
        }
    }

    /// Get generation by number
    pub fn get_generation(&self, number: i32) -> Option<&GenerationSchemaSchema> {
        self.generations.iter().find(|g| g.generation_number == number)
    }

    /// Get generation character by number
    pub fn get_generation_character(&self, number: i32) -> Option<String> {
        self.get_generation(number)?.generation_character.clone()
    }

    /// Get total number of defined generations
    pub fn total_generations(&self) -> usize {
        self.generations.len()
    }

    /// Get the maximum generation number
    pub fn max_generation(&self) -> Option<i32> {
        self.generations.iter().map(|g| g.generation_number).max()
    }

    /// Check if the sequence has gaps
    pub fn has_gaps(&self) -> bool {
        if self.generations.is_empty() {
            return false;
        }

        let min_gen = self.generations.iter().map(|g| g.generation_number).min().unwrap();
        let max_gen = self.generations.iter().map(|g| g.generation_number).max().unwrap();
        let expected_count = (max_gen - min_gen + 1) as usize;

        self.generations.len() != expected_count
    }

    /// Get missing generation numbers
    pub fn missing_generations(&self) -> Vec<i32> {
        if self.generations.is_empty() {
            return vec![];
        }

        let min_gen = self.generations.iter().map(|g| g.generation_number).min().unwrap();
        let max_gen = self.generations.iter().map(|g| g.generation_number).max().unwrap();
        let existing: std::collections::HashSet<i32> = 
            self.generations.iter().map(|g| g.generation_number).collect();

        (min_gen..=max_gen)
            .filter(|&n| !existing.contains(&n))
            .collect()
    }
}

impl From<CreateGenerationSchemaInput> for GenerationSchemaSchema {
    fn from(input: CreateGenerationSchemaInput) -> Self {
        Self {
            id: Uuid::new_v4(),
            genealogy_id: input.genealogy_id,
            generation_number: input.generation_number,
            generation_character: input.generation_character,
            generation_name: input.generation_name,
            notes: input.notes,
            created_at: Utc::now(),
        }
    }
}