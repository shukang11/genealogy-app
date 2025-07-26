use sea_orm::{DatabaseConnection, DbErr};

/// Database manager for genealogy application
pub struct GenealogyDatabase {
    connection: DatabaseConnection,
}

impl GenealogyDatabase {
    /// Create a new database connection using the optimized connection function
    pub async fn new(database_url: &str) -> std::result::Result<Self, DbErr> {
        let connection = crate::get_db_conn(database_url.to_string()).await?;
        Ok(Self { connection })
    }

    /// Get database connection
    pub fn connection(&self) -> &DatabaseConnection {
        &self.connection
    }

    /// Run migrations
    pub async fn migrate(&self) -> Result<(), Box<dyn std::error::Error>> {
        // This will be implemented when we move migration logic
        Ok(())
    }
}
