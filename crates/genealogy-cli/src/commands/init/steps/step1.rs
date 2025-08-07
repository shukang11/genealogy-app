use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 1: 原始输入收集目录
pub async fn create_step1_inputs(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-1-原始输入收集");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    // 创建简化的子目录结构
    let sub_dirs = [
        "文档扫描件",
        "人物照片", 
        "家族合影",
        "其他资料"
    ];

    for sub_dir in &sub_dirs {
        let sub_path = dir_path.join(sub_dir);
        std::fs::create_dir_all(&sub_path)?;
        
        // 在每个子目录创建简单的说明文件
        let readme_path = sub_path.join("README.md");
        let content = get_subdirectory_content(sub_dir);
        std::fs::write(&readme_path, content)?;
    }

    // 创建主README
    let readme_content = r#"# Step 1: 原始输入收集

## 📂 目录作用
这是族谱数字化的起点，用于收集和整理所有原始材料。

## 📁 子目录说明

### 文档扫描件/
存放族谱、家谱、世系图等文档的扫描件
- 支持格式：JPG, PNG, PDF
- 建议分辨率：300 DPI或更高
- 命名建议：按页码或内容编号

### 人物照片/
存放个人肖像照片
- 命名格式：姓名-世代.jpg（如：张文升-05世.jpg）
- 照片清晰度要求较高，便于后续关联

### 家族合影/  
存放家庭合影、聚会照片等群体照片
- 命名建议：年份-场合.jpg
- 请准备照片人物说明清单

### 其他资料/
存放证书、信件、手稿等其他历史资料

## ➡️ 下一步
资料收集完成后，进入 `step-2-内容提取转换/` 进行文本内容的提取。

---
**提示**: 原始资料是珍贵的家族历史，请妥善保存原件。
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}

fn get_subdirectory_content(sub_dir: &str) -> String {
    match sub_dir {
        "文档扫描件" => {
            "# 文档扫描件\n\n## 存放内容\n- 族谱原件扫描\n- 家谱手稿\n- 世系图表\n\n## 文件要求\n- 格式：PDF（多页）或JPG（单页）\n- 分辨率：300 DPI或更高\n- 确保文字清晰可读\n".to_string()
        },
        "人物照片" => {
            "# 人物照片\n\n## 存放内容\n- 个人肖像照片\n- 证件照片\n\n## 命名规范\n格式：姓名-世代.jpg\n示例：张文升-05世.jpg\n\n## 要求\n- 人物清晰可辨\n- JPG格式\n".to_string()
        },
        "家族合影" => {
            "# 家族合影\n\n## 存放内容\n- 家庭合影\n- 聚会照片\n\n## 命名规范\n格式：年份-场合.jpg\n示例：1955年-春节全家福.jpg\n\n## 附加信息\n请为合影准备人物说明文件\n".to_string()
        },
        "其他资料" => {
            "# 其他资料\n\n## 存放内容\n- 证书文件\n- 信件手稿\n- 其他历史资料\n\n## 命名建议\n- 证书：人名-证书类型-年份.jpg\n- 信件：年份-写信人-收信人.jpg\n".to_string()
        },
        _ => format!("# {}\n\n请在此目录存放相关文件。", sub_dir)
    }
}