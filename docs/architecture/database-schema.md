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
birth_month = 8               # 可选: 1-12
birth_day = 15                # 可选: 1-31
death_year = 1980             # 可选: 必须 >= birth_year
death_month = 11              # 可选: 1-12
death_day = 24                # 可选: 1-31
birth_text = "光绪二十六年八月初三" # 可选: 偏历文本，优先级最高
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
| birth_month | number | 否 | 出生月份，1-12；有 birth_day 时必须存在 |
| birth_day | number | 否 | 出生日期，1-31；有 birth_month 时可选 |
| birth_text | string | 否 | 出生日期文本（如"咸丰五年八月初三"），适用于偏历/非公历场景 |
| death_year | number | 否 | 去世年份，必须 >= birth_year |
| death_month | number | 否 | 去世月份，1-12；有 death_day 时必须存在 |
| death_day | number | 否 | 去世日期，1-31；有 death_month 时可选 |
| death_text | string | 否 | 去世日期文本（如"民国十五年十一月廿一"），适用于偏历/非公历场景 |
| story | string | 否 | 生平故事文本 |
| photos | string[] | 否 | 关联照片路径 |
| courtesy_name | string | 否 | 字（表字/号） |
| birth_order | number | 否 | 出生排行序号 |
| birth_order_text | string | 否 | 排行文字（如"长子""次女"） |
|
### 日期字段兼容策略

历史数据常有精度不均的问题：早期祖先仅有年份，近代人物有完整年月日，甚至偏历日期。

| 场景 | 存储方案 | 示例 |
| --- | --- | --- |
| 只有年份 | `birth_year` 即可 | `birth_year = 1368` |
| 年月日 | `birth_year` + `birth_month` + `birth_day` | `birth_year = 1855, birth_month = 8, birth_day = 3` |
| 偏历或特殊文本 | 补充 `birth_text` | `birth_text = "咸丰五年八月初三"` |
| 月份已知日不详 | `birth_year` + `birth_month` | `birth_year = 1855, birth_month = 8` |

所有日期字段均为可选，**向后兼容** — 已有 TOML 数据无需改动。

显示优先级：`birth_text` > `birth_year + birth_month + birth_day` > `birth_year`（death 同理）。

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

### 2.1 两级校验策略

关系模型采用 Zod 两级校验以提高 TOML 容错性：

| 层级 | 位置 | `child` 字段 | 作用 |
| :--- | :--- | :--- | :--- |
| **Base schema** | `ParentChildBase` / `AdoptionBase` | `optional()` | 容许 TOML 缺少该字段，避免解析时直接报错 |
| **Refine** | `RelationshipSchema.superRefine()` | 强制非空 | 运行时下确保业务逻辑完整性 |

这种策略保证了：TOML 缺失 `child` 时获得清晰的错误提示（"亲子关系必须指定 parent 和 child"），而非 Zod 默认的 `undefined` 类型错误。所有 5 种关系类型均遵循此策略——Base schema 仅做字段存在检查，Refine 层做业务语义校验。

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
