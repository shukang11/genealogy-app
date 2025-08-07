# 人物ID生成规则使用指南

## 概述

本文档说明如何在族谱应用中使用新的人物ID生成规则：`generation-代数-编号`

## ID格式说明

### 基本格式
```
generation-{代数:02d}-{编号:03d}
```

### 示例
- `generation-01-001` - 第1代第1人（始祖）
- `generation-02-001` - 第2代第1人（始祖长子）
- `generation-02-002` - 第2代第2人（始祖次子）
- `generation-03-015` - 第3代第15人

## 在Rust代码中使用

### 基本用法

```rust
use genealogy_core::PersonIdGenerator;
use uuid::Uuid;

// 为第3代生成下一个ID
let genealogy_id = Uuid::new_v4();
let next_id = PersonIdGenerator::generate_next_id(&db, genealogy_id, 3).await?;
println!("Generated ID: {}", next_id); // 输出: generation-03-001 (如果是第一个)

// 批量生成5个第2代的ID
let batch_ids = PersonIdGenerator::generate_batch_ids(&db, genealogy_id, 2, 5).await?;
// 返回: ["generation-02-001", "generation-02-002", ..., "generation-02-005"]
```

### ID验证

```rust
// 验证ID格式
if let Some((generation, number)) = PersonIdGenerator::validate_id_format("generation-01-001") {
    println!("Valid ID: generation {}, number {}", generation, number);
}

// 提取代数
let generation = PersonIdGenerator::extract_generation("generation-05-123"); // 返回 Some(5)

// 提取编号
let number = PersonIdGenerator::extract_number("generation-05-123"); // 返回 Some(123)
```

## 在SQL中使用

### 手动插入示例

```sql
-- 插入第1代（始祖）
INSERT INTO persons (
    id, genealogy_id, first_name, last_name, generation,
    gender, created_at, updated_at
) VALUES (
    'generation-01-001', 
    'your-genealogy-uuid',
    '文昇', '张', 1,
    'male', 
    datetime('now'), 
    datetime('now')
);

-- 插入第2代（多个子女）
INSERT INTO persons (
    id, genealogy_id, first_name, last_name, generation,
    birth_order, birth_order_text, gender, created_at, updated_at
) VALUES 
    ('generation-02-001', 'your-genealogy-uuid', '守荣', '张', 2, 1, '长子', 'male', datetime('now'), datetime('now')),
    ('generation-02-002', 'your-genealogy-uuid', '守富', '张', 2, 2, '次子', 'male', datetime('now'), datetime('now')),
    ('generation-02-003', 'your-genealogy-uuid', '守贵', '张', 2, 3, '三子', 'male', datetime('now'), datetime('now'));
```

### 查询当前代数最大编号

```sql
-- 查询第3代的最大编号
SELECT MAX(CAST(SUBSTR(id, -3) AS INTEGER)) as max_number 
FROM persons 
WHERE genealogy_id = 'your-genealogy-uuid' 
AND generation = 3
AND id LIKE 'generation-__-___';
```

### 按代数排序查询

```sql
-- 按代数和编号排序查询所有人员
SELECT id, first_name, last_name, generation 
FROM persons 
WHERE genealogy_id = 'your-genealogy-uuid'
ORDER BY generation, id;
```

## 优势分析

### 1. 可读性强
- 从ID立即知道是第几代第几人
- 便于调试和数据管理

### 2. 排序友好
- 字典序排序自动按代际顺序
- 同代内按编号顺序排列

### 3. 唯一性保证
- 族谱内绝对唯一
- 代数+编号组合确保不重复

### 4. 扩展性好
- 支持99代（01-99）
- 每代支持999人（001-999）
- 对于超大家族足够使用

## 迁移指南

如果您的现有数据使用UUID格式的ID，可以考虑以下迁移策略：

### 1. 渐进式迁移
- 新增人员使用新格式
- 现有数据保持不变
- 两种格式并存

### 2. 一次性迁移
```sql
-- 备份原始数据
CREATE TABLE persons_backup AS SELECT * FROM persons;

-- 更新ID（需要根据实际情况调整逻辑）
UPDATE persons SET id = 'generation-' || 
    printf('%02d', generation) || '-' || 
    printf('%03d', ROW_NUMBER() OVER (PARTITION BY genealogy_id, generation ORDER BY created_at))
WHERE genealogy_id = 'target-genealogy-uuid';
```

## 注意事项

1. **代数一致性**: 确保person记录的generation字段与ID中的代数一致
2. **并发安全**: 在高并发环境下，ID生成需要考虑锁机制
3. **数据完整性**: 更新ID时需要同步更新所有外键引用
4. **性能考虑**: 大批量操作时建议使用批量生成功能

## 相关文件

- 实现代码：`crates/genealogy-core/src/utils/id_generator.rs`
- 测试用例：包含在实现文件中
- 数据库模式：`crates/genealogy-database/src/migrations/V1__initial.sql`
