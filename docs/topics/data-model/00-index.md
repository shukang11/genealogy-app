---
nav:
  title: 核心数据模型
  order: 20
---

# 核心数据模型

## 范围

本 topic 定义族谱数据的**核心模型契约**：磁盘上的项目结构与 TOML 输入格式、Person / Relationship 的字段与约束、ID 格式、独立关系模型与关系类型语义。这是被解析、校验、关系推导、渲染、Web 预览与插件**多方消费的稳定契约**。

如何处理这些数据（解析 → 验证 → 关系推导 → 生成 的执行行为）见 [pipeline/](../pipeline/00-index.md)；成品输出的形态见 [artifacts/](../artifacts/00-index.md)；产品定位见 [product/](../product/00-index.md)。

## 行为契约

### 磁盘布局与 TOML 输入格式

项目根目录由一个配置文件与按世代组织的目录构成：

```
my-project/
├── genealogy.yaml           ← 项目配置（name, description, version）
├── gen01_张氏/
│   └── persons.toml         ← [meta] + [[persons]] + [[relationships]]
├── gen02_张氏/
│   └── persons.toml
└── ...
```

- `genealogy.yaml`：项目配置，含项目名（`name`）、可选封面谱题（`title`）、描述（`description`）、版本（`version`）。`name` 是工程/目录标识；`title` 是封面与页面标题所用的谱名（如「张氏族谱」），缺省回退 `name`。
- 每个 `genNN_name/` 目录包含一个 `persons.toml`；NN 为世代编号，须与 `[meta]` 中的 `generation` 一致；`name` 部分为目录的简要标识（项目创建时取项目名，如 `gen01_张氏`），**不是**世代显示名。
- `persons.toml` 分三个区：`[meta]`（世代元信息）、`[[persons]]`（人物记录）、`[[relationships]]`（关系记录）。

**世代初始化**：项目创建时自动生成第 1 世（gen01）目录与模板文件，其世代显示名固定为「始祖」（不取项目名）；添加第一代族人直接写入 gen01，无需先创建世代。第 1 世是始祖世代，不可通过世代管理页面删除；其族人无祖先连接属正常，校验中豁免孤儿记录警告。

`[meta]` 字段：

| 字段 | 必填 | 说明 |
|---|---|---|
| generation | 是 | 世代编号，正整数，与目录 `genNN_*` 前缀严格一致 |
| generation_name | 否 | 世代显示名。可填完整称谓（如"始祖""始迁祖"）或世代序数（如"第二世"）；省略时默认 `第N世` |

> 展示规则：显示名已含「第…世」（如"第二世"）时不再重复前缀；其余（如"始祖"）按「第N世 · 显示名」拼写。规则统一由 `generationLabel()`（`packages/core/src/generation-label.ts`）提供，PDF 与 Web 端共用。

### Person（`[[persons]]`）

纯个人信息，不含任何关系字段；关系一律由 `[[relationships]]` 表达。Zod schema 定义在 `packages/core/src/models.ts`（`PersonSchema`）。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| id | string | 是 | 见 ID 格式 |
| name | string | 是 | 姓名，非空 |
| gender | "male" / "female" | 否 | 省略为 undefined |
| birth_year | number | 否 | 1–9999 |
| birth_month | number | 否 | 1–12；有 birth_day 时必填 |
| birth_day | number | 否 | 1–31；无 birth_month 时报错 |
| birth_text | string | 否 | 偏历/非公历日期文本，如"咸丰五年八月初三" |
| death_year | number | 否 | 1–9999；必须大于 birth_year（等于也报错） |
| death_month | number | 否 | 1–12；有 death_day 时必填 |
| death_day | number | 否 | 1–31；无 death_month 时报错 |
| death_text | string | 否 | 如"民国十五年十一月廿一" |
| story | string | 否 | 生平故事文本 |
| photos | string[] | 否 | 关联照片路径 |
| courtesy_name | string | 否 | 字（表字/号） |
| birth_order | number | 否 | 出生排行序号 |
| birth_order_text | string | 否 | 排行文字，如"长子""次女" |
| married_to | string | 否 | 出嫁去向（适），自由文本，如"适赵氏""苏州赵氏"；编辑表单「出嫁信息」（性别为女时显示）、详情页「出嫁」字段 |

**日期兼容**：所有日期字段可选，历史数据精度不均均可表达（仅年份 / 年月日 / 偏历文本），已有 TOML 数据无需改动。显示优先级：`birth_text` > `birth_year + birth_month + birth_day` > `birth_year`（死亡日期同理）。

### Relationship（`[[relationships]]`）

关系是独立实体，不嵌套在 Person 中。所有类型均可选 `notes` 字段。Zod schema 定义在 `packages/core/src/models.ts`（`RelationshipSchema`）。

| 类型 | 字段 | 约束 |
|---|---|---|
| parent_child | parent, child | 基础亲子关系；两者必须同时存在 |
| spouse | person1, person2 | 配偶；两人不能相同 |
| adoption | parent, child | 普通过继；两者必须同时存在 |
| adoption_out | biological_parent, adoptive_parent, adoptive_child | 出嗣：明确区分生父与嗣父；三者必须齐全 |
| sibling | person1, person2 | 兄弟姐妹（通常由共同父母推导，也可显式声明）；两者必须都存在且不能相同 |

**两级校验**：Base schema 将 `parent_child`/`adoption` 的 `child` 与 `adoption_out` 的 `adoptive_child` 标为可选，容许 TOML 缺失该字段；`RelationshipSchema.superRefine()` 在运行时强制业务语义，缺失时给出"亲子关系必须指定 parent 和 child"等明确错误，而非 Zod 默认的 undefined 类型错误。

### 独立关系模型与三方关系

关系从 Person 属性完全剥离为独立 `[[relationships]]` 实体：

- **消除歧义**：明确区分生父与嗣父。
- **无冗余**：关系只定义一次，不在双方 Person 中分别维护 children/parents 字段。
- **复杂图谱**：支持出嗣链与兼祧（一人同时承两房香火）。

**兼祧**通过两条 `adoption_out` 记录指向同一 `adoptive_child` 表达；关系推导引擎将此人同时挂在两条养父链下，两条血脉均可追溯。当前实现不限制同一 `adoptive_child` 出现的 `adoption_out` 记录数。

**出嫁与配偶、出嗣的边界**：女儿出嫁只记去向，用 `married_to` 自由文本备注（不建女婿 Person、不建关系）；娶亲/配偶若为本族成员、需建 Person 时才用 `spouse` 关系；出嗣走 `adoption_out` 关系。三者语义分离。

### ID 格式

`IDManager.parseId()` 自动识别两种格式：

| 格式 | 示例 | 规则 |
|---|---|---|
| 新格式 | `gen01_zhangsan_001` | `gen{generation}_{name}_{suffix}`，suffix 至少 3 位数字；生成时数值后缀自动补 3 位（如 `1` → `001`） |
| 旧格式 | `geneal_01_zhangsan_001` | `geneal_{generation}_{name}_{suffix}`，兼容遗留数据；后缀可为任意字符串 |

- 新数据一律产生新格式；旧格式仅用于读取遗留数据，不作为新数据的生成目标。
- 旧格式后缀不保证为数值，消费方不得对其应用补位规则。

## 失败与边界

- **第 1 世**：不可删除；孤儿记录豁免（无祖先连接是正常的）。
- **spouse / sibling**：两个人物不能相同。
- **parent_child / adoption**：parent 与 child 必须同时存在，缺失时报"必须指定 parent 和 child"。
- **adoption_out**：biological_parent、adoptive_parent、adoptive_child 三者必须齐全。
- **日期**：有 day 无 month 报错；death_year 必须大于 birth_year（等于也报错）。
- **偏历/文本日期**：以 birth_text / death_text 为准显示，对应数字字段可缺失。
- **ID 补位**：新格式补位规则仅适用于数值后缀，补至 3 位；不适用于旧格式。旧格式后缀可为任意字符串，解析遗留数据时不得假定其为数值或满足补位规则。

## 相关链接

- [pipeline/](../pipeline/00-index.md) — 解析/校验/关系推导/生成 的执行行为
- [artifacts/](../artifacts/00-index.md) — 成品输出与扩展
- [product/](../product/00-index.md) — 产品定位与技术栈
