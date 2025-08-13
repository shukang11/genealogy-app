use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 3: 导出配置生成目录
pub async fn create_step3_export(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-3-导出配置生成");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = ["数据导出", "媒体资源", "基础配置"];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 3: 导出配置生成

## 🎯 目录作用
从数据库导出便于产品生成的数据配置文件和媒体资源。

## � 目录结构

### 数据导出/ (核心数据)
- 从SQLite数据库导出为YAML/TOML格式
- 便于Step 4的HTML/PDF生成器读取
- 支持人工查看和微调

### 媒体资源/ (附件文件)
- 照片、文档扫描件等媒体文件
- 按类型和用途整理
- 与数据文件关联引用

### 基础配置/ (元信息)
- 导出时间、范围等元信息
- 需要时再添加其他配置项

## 🗄️ 导出的数据文件

### persons.yaml (人员数据)
```yaml
persons:
  - id: "generation-01-001"
    name: "张文昇"
    courtesy_name: "奎山"
    generation: 1
    birth_year_text: "清道光年间"
    spouse: "李氏"
    children_count: 3
    
  - id: "generation-02-001"
    name: "张守荣"
    generation: 2
    parent_id: "generation-01-001"
    birth_order: 1
    birth_order_text: "长子"
```

### relationships.yaml (关系数据)
```yaml
relationships:
  - type: "parent_child"
    parent: "generation-01-001"
    child: "generation-02-001"
    
  - type: "spouse"
    husband: "generation-01-001"
    wife: "李氏"
```

### families.yaml (家庭数据)
```yaml
families:
  - id: "family-001"
    husband: "generation-01-001"
    wife: "李氏"
    children:
      - "generation-02-001"
      - "generation-02-002"
```

### generation-schema.yaml (世代信息)
```yaml
generations:
  - number: 1
    character: "文"
    name: "第一世"
    members_count: 1
    
  - number: 2
    character: "守"
    name: "第二世"
    members_count: 3
```

## 🆔 人物ID命名规则

### ID格式: `generation-代数-编号`
**示例**:
- `generation-01-001` - 第一代第一人（始祖）
- `generation-02-001` - 第二代第一人
- `generation-02-002` - 第二代第二人
- `generation-03-005` - 第三代第五人

### 规则说明
- **generation**: 固定前缀，标识这是代际编号
- **代数**: 两位数字，从01开始（01=始祖，02=二世，03=三世...）
- **编号**: 三位数字，同代内的序列号（001, 002, 003...）

### 优势
- ✅ **可读性强**: 一目了然知道是第几代第几人
- ✅ **唯一性**: 代数+编号组合确保全族谱唯一
- ✅ **排序友好**: 字典序排序即为代际排序
- ✅ **扩展性**: 支持大家族（999代 x 999人/代）

## 💡 设计原则

- **专注数据**: 导出纯净的数据，不预设复杂配置
- **保持简单**: 需要什么配置再逐步添加
- **便于阅读**: YAML格式易于人工查看和修改
- **产品就绪**: 为Step 4的产品生成做好数据准备

## ➡️ 下一步
数据导出完成后，进入 `step-4-族谱产品生成/` 生成最终产品。

---
**提示**: 这个阶段的数据文件可以人工调整，支持个性化需求。
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}
