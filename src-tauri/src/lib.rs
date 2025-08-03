mod commands;

use commands::*;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

/// Print startup configuration information
fn print_startup_config(app_handle: &tauri::AppHandle) -> std::result::Result<(), Box<dyn std::error::Error>> {
    use tauri::Manager;
    
    // 初始化 tracing-subscriber
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info"))
        )
        .try_init()
        .ok(); // 忽略重复初始化错误
    
    println!("\n=== 族谱应用启动配置 ===");
    
    // 获取应用数据目录
    let app_data_dir = app_handle.path().app_data_dir()?;
    println!("📁 数据目录: {}", app_data_dir.display());
    
    // 数据库目录
    let db_dir = app_data_dir.join("databases");
    println!("🗄️  数据库目录: {}", db_dir.display());
    
    // 工作区目录 (项目根目录)
    let current_dir = std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));
    let project_root = current_dir.parent().unwrap_or(&current_dir);
    println!("🔧 工作区目录: {}", project_root.display());
    
    // 应用配置
    let config_dir = app_handle.path().app_config_dir().unwrap_or_else(|_| app_data_dir.clone());
    println!("⚙️  配置目录: {}", config_dir.display());
    
    // 缓存目录
    let cache_dir = app_handle.path().app_cache_dir().unwrap_or_else(|_| app_data_dir.join("cache"));
    println!("💾 缓存目录: {}", cache_dir.display());
    
    // 创建必要的目录
    std::fs::create_dir_all(&db_dir)?;
    std::fs::create_dir_all(&config_dir)?;
    std::fs::create_dir_all(&cache_dir)?;
    
    println!("✅ 族谱应用启动完成");
    println!("=========================\n");
    
    // 使用tracing记录启动信息
    tracing::info!("Genealogy app started successfully");
    tracing::info!("Data directory: {}", app_data_dir.display());
    tracing::info!("Database directory: {}", db_dir.display());
    
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            if let Err(e) = print_startup_config(app.handle()) {
                eprintln!("Failed to initialize startup config: {}", e);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            get_app_data_dir,
            // Project management commands
            create_project,
            find_all_projects,
            get_projects,
            get_project,
            update_project,
            delete_project,
            // Genealogy management commands
            create_genealogy,
            get_genealogies,
            clone_genealogy,
            // Person management commands
            create_person,
            get_persons,
            get_person,
            update_person,
            delete_person,
            // Relationship management commands
            create_relationship,
            get_relationships,
            get_person_relationships,
            update_relationship,
            delete_relationship,
            // Event management commands
            create_event,
            get_events,
            get_event,
            get_person_events,
            get_events_by_type,
            update_event,
            delete_event,
            // Family management commands
            create_family,
            get_families,
            get_family,
            update_family,
            delete_family,
            add_family_member,
            remove_family_member,
            get_family_members,
            get_person_families,
            // Media management commands
            create_media,
            get_media,
            get_media_by_id,
            get_person_media,
            get_media_by_type,
            update_media,
            delete_media,
            // Search commands
            global_search,
            search_persons,
            search_families,
            search_events,
            get_search_suggestions,
            search_by_location,
            search_by_date_range,
            advanced_person_search,
            // Family Tree commands
            build_family_tree,
            find_shortest_path,
            find_common_ancestors,
            // Statistics commands
            get_overview_stats,
            get_family_stats,
            get_media_stats,
            get_event_type_stats,
            get_birth_trends,
            get_age_distribution,
            get_location_stats,
            get_growth_trends,
            // Export/Import commands
            export_html,
            export_pdf,
            export_gedcom,
            import_gedcom
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
