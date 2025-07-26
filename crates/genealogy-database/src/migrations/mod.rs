use refinery::embed_migrations;
use std::path::Path;

embed_migrations!("src/migrations");

/// Run database migrations on a SQLite database file
pub async fn run_migrations(database_path: &Path) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    // Create rusqlite connection for refinery
    let mut conn = rusqlite::Connection::open(database_path)?;
    
    // Run migrations using refinery
    migrations::runner()
        .run(&mut conn)
        .map_err(|e| Box::new(e) as Box<dyn std::error::Error + Send + Sync>)?;
    
    tracing::info!("Database migrations completed: {}", database_path.display());
    Ok(())
}

/// Initialize a new project database with all tables
pub async fn initialize_project_database(database_path: &Path) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    // Ensure parent directory exists
    if let Some(parent) = database_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    
    // Run migrations to create all tables
    run_migrations(database_path).await?;
    
    tracing::info!("Project database initialized: {}", database_path.display());
    Ok(())
}