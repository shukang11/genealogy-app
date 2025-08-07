use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 3: 结构化数据处理目录
pub async fn create_step3_structured(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-3-结构化数据处理");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = ["SQL数据生成", "关系网络构建"];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 3: 结构化数据处理

## 🎯 目录作用
将整理好的文本信息转换为标准化的数据库格式，建立完整的关系网络。

## 🔄 处理流程

### SQL数据生成/ (AI辅助)
- 从规范化文本自动生成SQL INSERT语句
- 智能识别人物关系并建立关联
- 自动处理时间格式转换

### 关系网络构建/ (程序处理)
- 构建家族关系图
- 检测关系网络完整性
- 生成关系统计报告

## 🗄️ 数据库表结构

### persons (人员信息表)
```sql
CREATE TABLE persons (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,
    name TEXT NOT NULL,
    gender TEXT,
    generation INTEGER,
    birth_date TEXT,
    death_date TEXT,
    biography TEXT,
    is_living BOOLEAN DEFAULT true,
    created_at TEXT,
    updated_at TEXT
);
```

### relationships (关系表)
```sql
CREATE TABLE relationships (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,
    person_id TEXT NOT NULL,
    related_person_id TEXT NOT NULL,
    relationship_type TEXT NOT NULL,
    created_at TEXT,
    FOREIGN KEY (person_id) REFERENCES persons(id),
    FOREIGN KEY (related_person_id) REFERENCES persons(id)
);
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

### ID生成逻辑
```sql
-- 示例：为第3代生成新ID
-- 1. 查询当前第3代最大编号
SELECT MAX(CAST(SUBSTR(id, -3) AS INTEGER)) as max_num 
FROM persons 
WHERE genealogy_id = 'your-genealogy-id' 
AND generation = 3;

-- 2. 生成新ID：generation-03-{max_num+1}
-- 如果max_num为NULL，则从001开始
```

### 批量生成示例
```sql
-- 第一代（始祖）
INSERT INTO persons (id, genealogy_id, first_name, last_name, generation, ...)
VALUES ('generation-01-001', 'genealogy-uuid', '文昇', '张', 1, ...);

-- 第二代
INSERT INTO persons (id, genealogy_id, first_name, last_name, generation, ...)
VALUES 
  ('generation-02-001', 'genealogy-uuid', '守荣', '张', 2, ...),
  ('generation-02-002', 'genealogy-uuid', '守富', '张', 2, ...);
```

## 🎯 关系类型定义
- **father** - 父亲
- **mother** - 母亲  
- **son** - 儿子
- **daughter** - 女儿
- **spouse** - 配偶

## ➡️ 下一步
数据处理完成后，进入 `step-4-配置和模板设置/` 进行配置文件设置。

---
**提示**: 这个阶段生成的SQL文件将直接导入数据库，请确保数据准确性。
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}
