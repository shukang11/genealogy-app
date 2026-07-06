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
| `adoption` | 普通过继 | `parent`, `child` |
| `sibling` | 兄弟姐妹 | `person1`, `person2`（通常由共同父母推导，也可显式定义） |

## 4. 优势

1.  **消除歧义**: 明确区分"生父"和"嗣父"。
2.  **无冗余**: 关系只定义一次，不再需在双方 `Person` 对象中分别维护 `children`/`parents` 字段。
3.  **复杂图谱支持**: 支持出嗣链条和兼祧（一个人同时继承两房香火）等复杂场景。

### 4.1 兼祧表达

兼祧在本模型中通过**两条 `adoption_out` 记录指向同一 `adoptive_child`** 实现。例如守荣同时承文起、文某两房香火：

```toml
[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"
adoptive_parent = "gen02_wenqi_001"
adoptive_child = "gen03_shourong_001"

[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"
adoptive_parent = "gen02_wenmo_001"
adoptive_child = "gen03_shourong_001"
```

关系推导引擎会将 `shourong` 同时挂在两条养父链下，两条血脉在渲染层均可追溯。当前实现不限制同一 `adoptive_child` 出现的 `adoption_out` 记录数。

## 5. 注意事项

### 5.1 收养链需保证无环

`adoption_out` 在生父和养父之间建立有向边。使用者必须确保收养链不形成环路：

```
# ❌ 环路：A 出嗣给 B → B 出嗣给 C → C 出嗣给 A
```

当前关系推导引擎**不做**有向环检测（参见 [pitfalls: P-005](../../handoff/ctx/pitfalls.md)）。环路会导致生成错误的关系链。

### 5.2 字段校验策略

Zod schema 采用两级校验：Base schema 层将 `child`（`parent_child`/`adoption` 类型）标为可选以容许 TOML 缺失该字段；Refine 层在运行时强制 `parent` 和 `child` 同时存在（参见 [数据模型规范](./database-schema.md#2-两级校验策略)）。
