use crate::errors::{GenealogyError, Result};
use chrono::{DateTime, Utc};
use genealogy_database::entities::{Family, FamilyMember, family, family_member};
use genealogy_types::family::{
    AddFamilyMemberInput, CreateFamilyInput, FamilyMemberSchema, FamilySchema, UpdateFamilyInput,
};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, PaginatorTrait, QueryFilter, QueryOrder,
    QuerySelect, Set,
};
use uuid::Uuid;

pub struct FamilyService {
    db: DatabaseConnection,
}

impl FamilyService {
    pub fn new(db: DatabaseConnection) -> Self {
        Self { db }
    }

    // Family CRUD operations
    pub async fn find_all(&self) -> Result<Vec<FamilySchema>> {
        let families = Family::find().all(&self.db).await?;
        Ok(families
            .into_iter()
            .map(|f| self.family_db_to_domain(f))
            .collect())
    }

    pub async fn find_by_id(&self, id: Uuid) -> Result<Option<FamilySchema>> {
        let family = Family::find_by_id(id).one(&self.db).await?;
        Ok(family.map(|f| self.family_db_to_domain(f)))
    }

    pub async fn create_family(&self, input: CreateFamilyInput) -> Result<FamilySchema> {
        let domain_family = FamilySchema::from(input);
        let active_model = self.family_domain_to_db_active(&domain_family, true);
        let family = active_model.insert(&self.db).await?;
        Ok(self.family_db_to_domain(family))
    }

    pub async fn update_family(&self, id: Uuid, input: UpdateFamilyInput) -> Result<FamilySchema> {
        let existing = Family::find_by_id(id)
            .one(&self.db)
            .await?
            .ok_or_else(|| GenealogyError::NotFound(format!("Family with id {} not found", id)))?;

        let mut active_model = family::ActiveModel {
            id: Set(existing.id),
            updated_at: Set(Utc::now().naive_utc()),
            ..Default::default()
        };

        if let Some(family_name) = input.family_name {
            active_model.family_name = Set(family_name);
        }
        if let Some(description) = input.description {
            active_model.description = Set(Some(description));
        }
        if let Some(founded_date) = input.founded_date {
            active_model.founded_date = Set(Some(founded_date.naive_utc()));
        }
        if let Some(origin) = input.origin {
            active_model.origin = Set(Some(origin));
        }
        if let Some(motto) = input.motto {
            active_model.motto = Set(Some(motto));
        }
        if let Some(coat_of_arms) = input.coat_of_arms {
            active_model.coat_of_arms = Set(Some(coat_of_arms));
        }
        if let Some(privacy) = input.privacy {
            active_model.privacy = Set(privacy.to_string());
        }

        let family = active_model.update(&self.db).await?;
        Ok(self.family_db_to_domain(family))
    }

    pub async fn delete_family(&self, id: Uuid) -> Result<()> {
        // First delete all family members
        FamilyMember::delete_many()
            .filter(family_member::Column::FamilyId.eq(id))
            .exec(&self.db)
            .await?;

        // Then delete the family
        Family::delete_by_id(id).exec(&self.db).await?;
        Ok(())
    }

    pub async fn search_families(&self, search_term: &str) -> Result<Vec<FamilySchema>> {
        let families = Family::find()
            .filter(family::Column::FamilyName.contains(search_term))
            .all(&self.db)
            .await?;
        Ok(families
            .into_iter()
            .map(|f| self.family_db_to_domain(f))
            .collect())
    }

    // Family Member operations
    pub async fn add_member(&self, input: AddFamilyMemberInput) -> Result<FamilyMemberSchema> {
        // Check if family exists
        self.find_by_id(input.family_id).await?.ok_or_else(|| {
            GenealogyError::NotFound(format!("Family with id {} not found", input.family_id))
        })?;

        // Check if member already exists
        let existing = FamilyMember::find()
            .filter(family_member::Column::FamilyId.eq(input.family_id))
            .filter(family_member::Column::PersonId.eq(input.person_id))
            .one(&self.db)
            .await?;

        if existing.is_some() {
            return Err(GenealogyError::Conflict(
                "Person is already a member of this family".to_string(),
            ));
        }

        let domain_member = FamilyMemberSchema::from(input);
        let active_model = self.member_domain_to_db_active(&domain_member);
        let member = active_model.insert(&self.db).await?;
        Ok(self.member_db_to_domain(member))
    }

    pub async fn remove_member(&self, family_id: Uuid, person_id: Uuid) -> Result<()> {
        let deleted = FamilyMember::delete_many()
            .filter(family_member::Column::FamilyId.eq(family_id))
            .filter(family_member::Column::PersonId.eq(person_id))
            .exec(&self.db)
            .await?;

        if deleted.rows_affected == 0 {
            return Err(GenealogyError::NotFound(
                "Family member not found".to_string(),
            ));
        }

        Ok(())
    }

    pub async fn get_family_members(&self, family_id: Uuid) -> Result<Vec<FamilyMemberSchema>> {
        let members = FamilyMember::find()
            .filter(family_member::Column::FamilyId.eq(family_id))
            .order_by_asc(family_member::Column::JoinedDate)
            .all(&self.db)
            .await?;
        Ok(members
            .into_iter()
            .map(|m| self.member_db_to_domain(m))
            .collect())
    }

    pub async fn get_person_families(&self, person_id: Uuid) -> Result<Vec<FamilySchema>> {
        use sea_orm::{JoinType, RelationTrait};

        let families = Family::find()
            .join(JoinType::InnerJoin, family::Relation::FamilyMembers.def())
            .filter(family_member::Column::PersonId.eq(person_id))
            .all(&self.db)
            .await?;
        Ok(families
            .into_iter()
            .map(|f| self.family_db_to_domain(f))
            .collect())
    }

    pub async fn get_family_heads(&self, family_id: Uuid) -> Result<Vec<FamilyMemberSchema>> {
        let heads = FamilyMember::find()
            .filter(family_member::Column::FamilyId.eq(family_id))
            .filter(family_member::Column::Role.eq("head"))
            .all(&self.db)
            .await?;
        Ok(heads
            .into_iter()
            .map(|m| self.member_db_to_domain(m))
            .collect())
    }

    pub async fn count_family_members(&self, family_id: Uuid) -> Result<u64> {
        let count = FamilyMember::find()
            .filter(family_member::Column::FamilyId.eq(family_id))
            .count(&self.db)
            .await?;
        Ok(count)
    }

    // Helper methods for conversions
    fn family_db_to_domain(&self, db_family: family::Model) -> FamilySchema {
        FamilySchema {
            id: db_family.id,
            family_name: db_family.family_name,
            description: db_family.description,
            founded_date: db_family.founded_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            origin: db_family.origin,
            motto: db_family.motto,
            coat_of_arms: db_family.coat_of_arms,
            privacy: db_family.privacy.parse().unwrap_or_default(),
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_family.created_at, Utc),
            updated_at: DateTime::<Utc>::from_naive_utc_and_offset(db_family.updated_at, Utc),
        }
    }

    fn family_domain_to_db_active(
        &self,
        domain_family: &FamilySchema,
        is_new: bool,
    ) -> family::ActiveModel {
        if is_new {
            family::ActiveModel {
                id: Set(domain_family.id),
                family_name: Set(domain_family.family_name.clone()),
                description: Set(domain_family.description.clone()),
                founded_date: Set(domain_family.founded_date.map(|dt| dt.naive_utc())),
                origin: Set(domain_family.origin.clone()),
                motto: Set(domain_family.motto.clone()),
                coat_of_arms: Set(domain_family.coat_of_arms.clone()),
                privacy: Set(domain_family.privacy.to_string()),
                created_at: Set(domain_family.created_at.naive_utc()),
                updated_at: Set(domain_family.updated_at.naive_utc()),
            }
        } else {
            family::ActiveModel {
                id: Set(domain_family.id),
                family_name: Set(domain_family.family_name.clone()),
                description: Set(domain_family.description.clone()),
                founded_date: Set(domain_family.founded_date.map(|dt| dt.naive_utc())),
                origin: Set(domain_family.origin.clone()),
                motto: Set(domain_family.motto.clone()),
                coat_of_arms: Set(domain_family.coat_of_arms.clone()),
                privacy: Set(domain_family.privacy.to_string()),
                updated_at: Set(Utc::now().naive_utc()),
                ..Default::default()
            }
        }
    }

    fn member_db_to_domain(&self, db_member: family_member::Model) -> FamilyMemberSchema {
        FamilyMemberSchema {
            id: db_member.id,
            family_id: db_member.family_id,
            person_id: db_member.person_id,
            role: db_member.role.parse().unwrap_or_default(),
            joined_date: db_member.joined_date.map(|dt| DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)),
            notes: db_member.notes,
            created_at: DateTime::<Utc>::from_naive_utc_and_offset(db_member.created_at, Utc),
        }
    }

    fn member_domain_to_db_active(
        &self,
        domain_member: &FamilyMemberSchema,
    ) -> family_member::ActiveModel {
        family_member::ActiveModel {
            id: Set(domain_member.id),
            family_id: Set(domain_member.family_id),
            person_id: Set(domain_member.person_id),
            role: Set(domain_member.role.to_string()),
            joined_date: Set(domain_member.joined_date.map(|dt| dt.naive_utc())),
            notes: Set(domain_member.notes.clone()),
            created_at: Set(domain_member.created_at.naive_utc()),
        }
    }
}
