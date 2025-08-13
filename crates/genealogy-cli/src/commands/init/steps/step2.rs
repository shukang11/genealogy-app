use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 2: 内容提取转换目录
pub async fn create_step2_extraction(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-2-内容提取转换");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = [
        "OCR识别结果",
        "人工整理文本",
        "structured-sql",
    ];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 2: 内容提取转换

## 📝 目录作用
将原始图片和文档中的信息提取为可编辑的文本形式。

## 🔄 处理流程

### OCR识别结果/ (AI辅助)
- 使用OCR工具识别文档中的文字
- 现代印刷体识别准确率高
- 手写字需要人工校对

### 人工整理文本/ (人工处理)
- 以OCR结果为基础进行校对
- 按标准格式整理人物信息

### structured-sql/ (结构化数据)
- 将整理后的文本信息转换为SQL插入语句
- 便于后续导入数据库

## 📄 标准文本格式

```
第X世 姓名
字：字号
生：出生时间
卒：去世时间  
配偶：配偶姓名
子女：子女列表
简介：生平简介
```

## 🎯 重要字段
- **世代**: 第几世（数字）
- **姓名**: 正式姓名
- **生卒时间**: 尽可能精确
- **配偶**: 配偶信息
- **子女**: 完整的子女列表

## ➡️ 下一步
文本整理完成后，进入 `structured-sql/` 进行SQL数据库处理。

---
**提示**: 这个阶段需要仔细校对，确保信息准确无误。
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}