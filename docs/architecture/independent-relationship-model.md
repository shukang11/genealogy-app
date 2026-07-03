# 独立关系模型 (Independent Relationship Model)

> 选自原 `CLAUDE.md` 第二阶段架构重构成果

## 1. 核心理念

为了准确表达中国族谱中复杂的社会法律关系（如出嗣、兼祧、过继等），我们将关系数据从 `Person` 对象中完全剥离，转而使用独立的 `Relationship` 对象进行管理。

## 2. 数据结构

在 `persons.toml` 中，关系定义在独立的 `[[relationships]]` 区块中，而不是作为 `persons` 的属性。

### TOML 示例

```toml
# 纯个人信息
[[persons]]
id = "gen02_wensheng_001"
name = "文昇"
gender = "male"

[[persons]]
id = "gen02_wenqi_001"
name = "文起"
gender = "male"

[[persons]]
id = "gen03_shourong_001"
name = "守荣"
gender = "male"

# 独立关系定义：出嗣 (Adoption Out)
[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"  # 生父
adoptive_parent = "gen02_wenqi_001"     # 养父/嗣父
adoptive_child = "gen03_shourong_001"   # 出嗣子女
notes = "守荣从文昇出嗣给文起"
```

## 3. 支持的关系类型

| 类型 | 说明 | 字段要求 |
| :--- | :--- | :--- |
| `spouse` | 配偶关系 | `person1`, `person2` |
| `parent_child` | 基础亲子 | `parent`, `child` |
| `adoption_out` | 出嗣 | `biological_parent`, `adoptive_parent`, `adoptive_child` |
| `adoption` | 普通过继 | `adoptive_parent`, `adoptive_child`（Base schema 校验时简化为 `parent`, `child`） |
| `sibling` | 兄弟姐妹 | `person1`, `person2` (通常由共同父母推导，也可显式定义) |

## 4. 优势

1.  **消除歧义**: 明确区分“生父”和“嗣父”。
2.  **无冗余**: 关系只定义一次，不再需在双方 `Person` 对象中分别维护 `children`/`parents` 字段。
3.  **复杂图谱支持**: 能够天然支持“兼祧”（一个人同时继承两房香火）等复杂场景。
