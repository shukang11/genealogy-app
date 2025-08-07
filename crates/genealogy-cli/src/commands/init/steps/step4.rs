use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 4: 配置和模板设置目录
pub async fn create_step4_config(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-4-配置和模板设置");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = [
        "模板选择"
    ];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 4: 配置和模板设置

## ⚙️ 目录作用
选择合适的族谱模板，系统将自动处理其他配置。

## 🎨 模板选择

### 模板选择/
提供3种经典模板：
- **传统模板**: 经典黑白排版，适合打印装订
- **现代模板**: 彩色版式，适合电子阅读
- **简约模板**: 极简风格，信息密度高

## 📝 配置文件（自动生成）

选择模板后，系统会自动生成：
- `template.yaml` - 模板配置
- `export.yaml` - 导出设置  

**大多数用户无需手动修改这些文件**

## 🎯 默认设置
- 字体：宋体（确保兼容性）
- 格式：PDF + 离线HTML包
- 隐私：在世人员信息自动保护

## ➡️ 下一步
模板选择完成后，进入 `step-5-最终交付生成/` 生成族谱。

---
**提示**: 如需个性化设置，可以手动编辑配置文件，但建议首先使用默认模板。
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}