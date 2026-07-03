# 数据模型规范 (Data Schema)

基于 Zod schema 定义，见 `packages/core/src/models.ts`。

## 1. Person Model

定义在 `persons.toml` 中的 `[[persons]]` 块。

```toml
[[persons]]
id = "gen01_zhangsan_001"     # 必填: 唯一标识符（新格式 genNN_name_suffix）
name = "张三"                  # 必填
gender = "male"               # 可选: "male" 或 "female"，省略为 undefined
birth_year = 1900             # 可选: 1-9999
death_year = 1980             # 可选: 必须 >= birth_year
story = "..."                 # 可选: 生平故事
photos = ["path/to/img"]      # 可选: 照片路径数组
courtesy_name = "..."         # 可选: 字（表字）
birth_order = 1               # 可选: 排行序号
birth_order_text = "长子"      # 可选: 排行文字描述
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | 是 | 格式：`gen{generation}_{name}_{suffix}`（新）或 `geneal_{generation}_{name}_{suffix}`（旧） |
| name | string | 是 | 人物姓名 |
| gender | "male" / "female" | 否 | 性别，接受 "male" 或 "female"；省略为 undefined |
| birth_year | number | 否 | 出生年份，1-9999 |
| death_year | number | 否 | 去世年份，必须 >= birth_year |
| story | string | 否 | 生平故事文本 |
| photos | string[] | 否 | 关联照片路径 |
| courtesy_name | string | 否 | 字（表字/号） |
| birth_order | number | 否 | 出生排行序号 |
| birth_order_text | string | 否 | 排行文字（如"长子""次女"） |

### ID 格式

支持两种 ID 格式（`IDManager.parseId()` 自动识别）：

| 格式 | 示例 | 正则 |
|---|---|---|
| 新格式 | `gen01_zhangsan_001` | `gen{generation}_{name}_{suffix}`（验证侧 suffix 要求至少 3 位数字） |
| 旧格式 | `geneal_01_zhangsan_001` | `geneal_{generation}_{name}_{suffix}` |
|
## 2. Relationship Model

定义在 `persons.toml` 中的 `[[relationships]]` 块。

采用独立关系模型（见 [独立关系模型](./independent-relationship-model.md)），关系以独立实体存储，不嵌套在 Person 中。

### 关系类型

| 类型 | 必填字段 | 说明 |
|---|---|---|
| `parent_child` | parent, child | 基础亲子关系 |
| `spouse` | person1, person2 | 配偶关系（两人不能相同） |
| `adoption_out` | biological_parent, adoptive_parent, adoptive_child | 出嗣：明确区分生父母与养父母 |
| `adoption` | parent, child | 普通过继 |
| `sibling` | person1, person2 | 显式声明兄弟姐妹关系（两人不能相同） |

所有关系类型均可选 `notes` 字段。

> **注意**: `parent_child` 和 `adoption` 的 `child` 字段在 Base schema 中为可选，但通过 refine 阶段强制为逻辑上的非空字段。

```toml
[[relationships]]
type = "parent_child"
parent = "gen02_wensheng_001"
child = "gen03_shourong_001"
notes = "亲子关系"

[[relationships]]
type = "adoption_out"
biological_parent = "gen02_wensheng_001"
adoptive_parent = "gen02_wenqi_001"
adoptive_child = "gen03_shourong_001"
notes = "守荣从文昇出嗣给文起"
```

## 3. Generation Meta 模型

定义在 `persons.toml` 文件开头的 `[meta]` 区块。

```toml
[meta]
generation = 1              # 必填: 世代编号，须与目录名 genNN_* 中的 NN 一致
name = "第一世"              # 可选: 世代中文名称，用于显示
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| generation | number | 是 | 世代编号，正整数，与目录 `genNN_*` 前缀严格一致 |
| name | string | 否 | 世代显示名称，如"第一世""始祖" |
