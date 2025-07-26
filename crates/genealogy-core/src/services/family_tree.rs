use sea_orm::DatabaseConnection;
use crate::errors::{GenealogyError, Result};
use crate::services::{PersonService, RelationshipService};
use genealogy_types::person::PersonSchema;
use genealogy_types::relationship::RelationshipType;
use uuid::Uuid;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyTreeNode {
    pub person: PersonSchema,
    pub relationships: FamilyTreeRelationships,
    pub generation: i32,
    pub position: Option<TreePosition>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyTreeRelationships {
    pub spouses: Vec<PersonSchema>,
    pub children: Vec<PersonSchema>,
    pub parents: Vec<PersonSchema>,
    pub siblings: Vec<PersonSchema>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TreePosition {
    pub x: f64,
    pub y: f64,
    pub level: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FamilyTree {
    pub root_person: PersonSchema,
    pub nodes: Vec<FamilyTreeNode>,
    pub total_generations: i32,
    pub tree_stats: TreeStats,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TreeStats {
    pub total_persons: usize,
    pub ancestors_count: usize,
    pub descendants_count: usize,
    pub living_count: usize,
    pub deceased_count: usize,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TreeDirection {
    Ancestors,
    Descendants,
    Both,
}

pub struct FamilyTreeService {
    #[allow(dead_code)]
    db: DatabaseConnection,
    person_service: PersonService,
    relationship_service: RelationshipService,
}

impl FamilyTreeService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self {
            person_service: PersonService::new(db.clone()),
            relationship_service: RelationshipService::new(db.clone()),
            db,
        }
    }

    pub async fn build_family_tree(
        &self,
        root_person_id: Uuid,
        generations: i32,
        direction: TreeDirection,
    ) -> Result<FamilyTree> {
        let root_person = self.person_service.find_by_id(root_person_id).await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Person with id {} not found", root_person_id)))?;

        let mut nodes = Vec::new();
        let mut visited = HashSet::new();

        // Build the tree based on direction
        match direction {
            TreeDirection::Ancestors => {
                self.build_ancestors(&root_person, generations, 0, &mut nodes, &mut visited).await?;
            }
            TreeDirection::Descendants => {
                self.build_descendants(&root_person, generations, 0, &mut nodes, &mut visited).await?;
            }
            TreeDirection::Both => {
                // Build ancestors
                self.build_ancestors(&root_person, generations, 0, &mut nodes, &mut visited).await?;
                // Reset visited for descendants (but keep root)
                visited.clear();
                visited.insert(root_person_id);
                // Build descendants
                self.build_descendants(&root_person, generations, 0, &mut nodes, &mut visited).await?;
            }
        }

        // Calculate positions
        self.calculate_tree_positions(&mut nodes);

        // Calculate statistics
        let tree_stats = self.calculate_tree_stats(&nodes, &root_person, direction);

        Ok(FamilyTree {
            root_person,
            total_generations: generations,
            nodes,
            tree_stats,
        })
    }

    #[async_recursion::async_recursion]
    async fn build_ancestors(
        &self,
        person: &PersonSchema,
        max_generations: i32,
        current_generation: i32,
        nodes: &mut Vec<FamilyTreeNode>,
        visited: &mut HashSet<Uuid>,
    ) -> Result<()> {
        if current_generation >= max_generations || visited.contains(&person.id) {
            return Ok(());
        }

        visited.insert(person.id);

        // Get relationships for this person
        let relationships = self.get_person_relationships(person.id).await?;

        // Create the node
        let node = FamilyTreeNode {
            person: person.clone(),
            relationships,
            generation: -current_generation, // Negative for ancestors
            position: None, // Will be calculated later
        };
        nodes.push(node);

        // Find parents and recurse
        let parent_ids = self.relationship_service.find_relatives(person.id, RelationshipType::Parent).await?;
        for parent_id in parent_ids {
            if let Some(parent) = self.person_service.find_by_id(parent_id).await? {
                self.build_ancestors(&parent, max_generations, current_generation + 1, nodes, visited).await?;
            }
        }

        Ok(())
    }

    #[async_recursion::async_recursion]
    async fn build_descendants(
        &self,
        person: &PersonSchema,
        max_generations: i32,
        current_generation: i32,
        nodes: &mut Vec<FamilyTreeNode>,
        visited: &mut HashSet<Uuid>,
    ) -> Result<()> {
        if current_generation >= max_generations || visited.contains(&person.id) {
            return Ok(());
        }

        visited.insert(person.id);

        // Get relationships for this person
        let relationships = self.get_person_relationships(person.id).await?;

        // Create the node (check if it already exists for root in "both" direction)
        if !nodes.iter().any(|n| n.person.id == person.id) {
            let node = FamilyTreeNode {
                person: person.clone(),
                relationships,
                generation: current_generation, // Positive for descendants
                position: None, // Will be calculated later
            };
            nodes.push(node);
        }

        // Find children and recurse
        let child_ids = self.relationship_service.find_relatives(person.id, RelationshipType::Child).await?;
        for child_id in child_ids {
            if let Some(child) = self.person_service.find_by_id(child_id).await? {
                self.build_descendants(&child, max_generations, current_generation + 1, nodes, visited).await?;
            }
        }

        Ok(())
    }

    async fn get_person_relationships(&self, person_id: Uuid) -> Result<FamilyTreeRelationships> {
        // Get all relationships for this person
        let all_relationships = self.relationship_service.find_by_person(person_id).await?;

        let mut spouses = Vec::new();
        let mut children = Vec::new();
        let mut parents = Vec::new();
        let mut siblings = Vec::new();

        // Process each relationship
        for relationship in all_relationships {
            if let Some(other_person_id) = relationship.get_other_person_id(person_id) {
                if let Some(other_person) = self.person_service.find_by_id(other_person_id).await? {
                    if let Some(rel_type) = relationship.get_relationship_type_for_person(person_id) {
                        match rel_type {
                            RelationshipType::Spouse => spouses.push(other_person),
                            RelationshipType::Child => children.push(other_person),
                            RelationshipType::Parent => parents.push(other_person),
                            RelationshipType::Sibling => siblings.push(other_person),
                            _ => {} // Ignore other relationship types for tree view
                        }
                    }
                }
            }
        }

        Ok(FamilyTreeRelationships {
            spouses,
            children,
            parents,
            siblings,
        })
    }

    fn calculate_tree_positions(&self, nodes: &mut Vec<FamilyTreeNode>) {
        // Simple layout algorithm - arrange by generation and position within generation
        let mut generation_map: HashMap<i32, Vec<&mut FamilyTreeNode>> = HashMap::new();

        // Group nodes by generation
        for node in nodes.iter_mut() {
            generation_map.entry(node.generation).or_insert_with(Vec::new).push(node);
        }

        // Position nodes within each generation
        for (generation, generation_nodes) in generation_map.iter_mut() {
            let count = generation_nodes.len();
            let spacing = 200.0; // Horizontal spacing between nodes
            let start_x = -(count as f64 - 1.0) * spacing / 2.0;

            for (index, node) in generation_nodes.iter_mut().enumerate() {
                node.position = Some(TreePosition {
                    x: start_x + index as f64 * spacing,
                    y: *generation as f64 * 150.0, // Vertical spacing between generations
                    level: *generation,
                });
            }
        }
    }

    fn calculate_tree_stats(&self, nodes: &[FamilyTreeNode], _root_person: &PersonSchema, _direction: TreeDirection) -> TreeStats {
        let total_persons = nodes.len();
        let mut ancestors_count = 0;
        let mut descendants_count = 0;
        let mut living_count = 0;
        let mut deceased_count = 0;

        for node in nodes {
            match node.generation {
                generation if generation < 0 => ancestors_count += 1,
                generation if generation > 0 => descendants_count += 1,
                _ => {} // Root person (generation 0)
            }

            if node.person.is_living {
                living_count += 1;
            } else {
                deceased_count += 1;
            }
        }

        TreeStats {
            total_persons,
            ancestors_count,
            descendants_count,
            living_count,
            deceased_count,
        }
    }

    pub async fn find_shortest_path(&self, person1_id: Uuid, person2_id: Uuid) -> Result<Vec<PersonSchema>> {
        let mut queue = VecDeque::new();
        let mut visited = HashSet::new();
        let mut parent_map: HashMap<Uuid, Uuid> = HashMap::new();

        queue.push_back(person1_id);
        visited.insert(person1_id);

        while let Some(current_id) = queue.pop_front() {
            if current_id == person2_id {
                // Found the target, reconstruct path
                return self.reconstruct_path(person1_id, person2_id, &parent_map).await;
            }

            // Get all related people
            let related_ids = self.get_all_related_person_ids(current_id).await?;

            for related_id in related_ids {
                if !visited.contains(&related_id) {
                    visited.insert(related_id);
                    parent_map.insert(related_id, current_id);
                    queue.push_back(related_id);
                }
            }
        }

        // No path found
        Err(GenealogyError::NotFound("No relationship path found between these persons".to_string()))
    }

    async fn get_all_related_person_ids(&self, person_id: Uuid) -> Result<Vec<Uuid>> {
        let relationships = self.relationship_service.find_by_person(person_id).await?;
        let mut related_ids = Vec::new();

        for relationship in relationships {
            if let Some(other_id) = relationship.get_other_person_id(person_id) {
                related_ids.push(other_id);
            }
        }

        Ok(related_ids)
    }

    async fn reconstruct_path(&self, start_id: Uuid, end_id: Uuid, parent_map: &HashMap<Uuid, Uuid>) -> Result<Vec<PersonSchema>> {
        let mut path = Vec::new();
        let mut current_id = end_id;

        // Build path backwards from end to start
        while current_id != start_id {
            if let Some(person) = self.person_service.find_by_id(current_id).await? {
                path.push(person);
            }
            
            current_id = *parent_map.get(&current_id)
                .ok_or_else(|| GenealogyError::Internal("Invalid path reconstruction".to_string()))?;
        }

        // Add the start person
        if let Some(start_person) = self.person_service.find_by_id(start_id).await? {
            path.push(start_person);
        }

        // Reverse to get correct order
        path.reverse();
        Ok(path)
    }

    pub async fn find_common_ancestors(&self, person1_id: Uuid, person2_id: Uuid, max_generations: i32) -> Result<Vec<PersonSchema>> {
        // Get ancestors for both persons
        let ancestors1 = self.get_ancestors(person1_id, max_generations).await?;
        let ancestors2 = self.get_ancestors(person2_id, max_generations).await?;

        // Find common ancestors
        let ancestors1_ids: HashSet<Uuid> = ancestors1.iter().map(|p| p.id).collect();
        let common_ancestors: Vec<PersonSchema> = ancestors2
            .into_iter()
            .filter(|p| ancestors1_ids.contains(&p.id))
            .collect();

        Ok(common_ancestors)
    }

    async fn get_ancestors(&self, person_id: Uuid, max_generations: i32) -> Result<Vec<PersonSchema>> {
        let mut ancestors = Vec::new();
        let mut visited = HashSet::new();
        let mut queue = VecDeque::new();

        if let Some(person) = self.person_service.find_by_id(person_id).await? {
            queue.push_back((person, 0));
        }

        while let Some((current_person, generation)) = queue.pop_front() {
            if generation >= max_generations || visited.contains(&current_person.id) {
                continue;
            }

            visited.insert(current_person.id);
            if generation > 0 { // Don't include the starting person
                ancestors.push(current_person.clone());
            }

            // Get parents
            let parent_ids = self.relationship_service.find_relatives(current_person.id, RelationshipType::Parent).await?;
            for parent_id in parent_ids {
                if let Some(parent) = self.person_service.find_by_id(parent_id).await? {
                    queue.push_back((parent, generation + 1));
                }
            }
        }

        Ok(ancestors)
    }
}