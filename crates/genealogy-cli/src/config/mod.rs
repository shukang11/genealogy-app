use serde::{Deserialize, Serialize};
use std::path::Path;
use anyhow::Result;

/// 项目配置结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectConfig {
    pub project: ProjectInfo,
    pub processing: ProcessingConfig,
    pub genealogy: GenealogyMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectInfo {
    pub name: String,
    pub description: String,
    pub version: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingConfig {
    pub text_conversion: TextConversionConfig,
    pub sql_generation: SqlGenerationConfig,
    pub export: ExportConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextConversionConfig {
    pub encoding: String,
    pub generation_pattern: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SqlGenerationConfig {
    pub database_type: String,
    pub table_prefix: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportConfig {
    pub html: HtmlExportConfig,
    pub pdf: PdfExportConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HtmlExportConfig {
    pub template: String,
    pub include_search: bool,
    pub include_media: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PdfExportConfig {
    pub template: String,
    pub page_size: String,
    pub orientation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenealogyMetadata {
    pub title: String,
    pub subtitle: String,
    pub editor: String,
    pub compilation_date: String,
    pub source_notes: String,
}

impl ProjectConfig {
    pub fn load_from_file<P: AsRef<Path>>(path: P) -> Result<Self> {
        let content = std::fs::read_to_string(path)?;
        let config: ProjectConfig = serde_yaml::from_str(&content)?;
        Ok(config)
    }
    
    pub fn save_to_file<P: AsRef<Path>>(&self, path: P) -> Result<()> {
        let content = serde_yaml::to_string(self)?;
        std::fs::write(path, content)?;
        Ok(())
    }
}