use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建临时文件目录
pub async fn create_temp_directory(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("temp-临时文件");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let readme_content = format!(r#"# Temp: 临时文件目录

## 📁 目录作用
存放处理过程中产生的临时文件、缓存数据和中间结果。

## 🗂️ 临时文件分类

### 处理缓存
- **ocr-cache/** - OCR识别缓存结果
- **image-thumbnails/** - 图片缩略图缓存  
- **font-cache/** - 字体文件缓存

### 调试文件
- **debug-logs/** - 处理过程日志
- **error-reports/** - 错误报告

### 中间结果
- **partial-sql/** - 部分转换的SQL文件
- **backup-data/** - 备份数据

## 🧹 清理策略

### 手动清理命令
```bash
# 清理所有临时文件
genealogy cleanup --temp

# 清理特定类型
genealogy cleanup --cache
genealogy cleanup --logs  
```

## ⚠️ 注意事项
- 此目录内容可以随时删除
- **重要数据请不要放在此目录**
- 定期清理以节省磁盘空间

---
创建时间: {}
建议清理周期: 每周一次

**提示**: 良好的临时文件管理有助于提高处理效率。
"#, chrono::Utc::now().format("%Y-%m-%d %H:%M:%S"));

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}