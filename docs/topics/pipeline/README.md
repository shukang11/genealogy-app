# 数据与流水线

本 topic 定义项目数据的目录结构、数据模型（Person / Relationship / 世代元信息）与从 TOML 到成品的四阶段处理流水线。产品与技术见 [product/](../product/README.md)，成品输出与扩展见 [artifacts/](../artifacts/README.md)。

## Problem

### 项目结构

项目根目录由一个配置文件与按世代组织的目录构成：

```
my-project/
├── genealogy.yaml           ← 项目配置（name, description, version）
├── gen01_第一世/
│   └── persons.toml         ← [meta] + [[persons]] + [[relationships]]
├── gen02_第二世/
│   └── persons.toml
└── ...
```

- `genealogy.yaml`：项目配置，含项目名称、描述、版本。
- 每个 `genNN_name/` 目录包含一个 `persons.toml`；NN 为世代编号，须与 `[meta]` 中的 `generation` 一致。
- `persons.toml` 分三个区：`[meta]`（世代元信息）、`[[persons]]`（人物记录）、`[[relationships]]`（关系记录）。

**世代初始化**：项目创建时自动生成第 1 世（gen01）目录与模板文件；添加第一代族人直接写入 gen01，无需先创建世代。第 1 世是始祖世代，不可通过世代管理页面删除；其族人无祖先连接属正常，校验中豁免孤儿记录警告。

`[meta]` 字段：

| 字段 | 必填 | 说明 |
|---|---|---|
| generation | 是 | 世代编号，正整数，与目录 `genNN_*` 前缀严格一致 |
| name | 否 | 世代显示名称，如"第一世""始祖" |

### 数据模型

Zod schema 定义在 `packages/core/src/models.ts`（`PersonSchema`、`RelationshipSchema`）。

#### Person（`[[persons]]`）

纯个人信息，不含任何关系字段；关系一律由 `[[relationships]]` 表达。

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
| married_to | string | 否 | 规划中：出嫁去向（适），自由文本，如"赵氏""苏州赵氏"；渲染为「适 ×氏」 |

**日期兼容**：所有日期字段可选，历史数据精度不均均可表达（仅年份 / 年月日 / 偏历文本），已有 TOML 数据无需改动。显示优先级：`birth_text` > `birth_year + birth_month + birth_day` > `birth_year`（死亡日期同理）。

**ID 格式**（`IDManager.parseId()` 自动识别两种）：

| 格式 | 示例 | 规则 |
|---|---|---|
| 新格式 | `gen01_zhangsan_001` | `gen{generation}_{name}_{suffix}`，suffix 至少 3 位数字；生成时数值后缀自动补 3 位（如 `1` → `001`） |
| 旧格式 | `geneal_01_zhangsan_001` | `geneal_{generation}_{name}_{suffix}`，兼容遗留数据；后缀可为任意字符串 |

- 新数据一律产生新格式；旧格式仅用于读取遗留数据，不作为新数据的生成目标。
- 旧格式后缀不保证为数值，消费方不得对其应用补位规则。

**出嫁与配偶、出嗣的边界**：女儿出嫁只记去向，用 `married_to` 自由文本备注（不建女婿 Person、不建关系）；娶亲/配偶若为本族成员、需建 Person 时才用 `spouse` 关系；出嗣走 `adoption_out` 关系。三者语义分离。

#### Relationship（`[[relationships]]`）

关系是独立实体，不嵌套在 Person 中。所有类型均可选 `notes` 字段。

| 类型 | 字段 | 约束 |
|---|---|---|
| parent_child | parent, child | 基础亲子关系；两者必须同时存在 |
| spouse | person1, person2 | 配偶；两人不能相同 |
| adoption | parent, child | 普通过继；两者必须同时存在 |
| adoption_out | biological_parent, adoptive_parent, adoptive_child | 出嗣：明确区分生父与嗣父；三者必须齐全 |
| sibling | person1, person2 | 兄弟姐妹（通常由共同父母推导，也可显式声明）；两者必须都存在且不能相同 |

**两级校验**：Base schema 将 `parent_child`/`adoption` 的 `child` 与 `adoption_out` 的 `adoptive_child` 标为可选，容许 TOML 缺失该字段；`RelationshipSchema.superRefine()` 在运行时强制业务语义，缺失时给出"亲子关系必须指定 parent 和 child"等明确错误，而非 Zod 默认的 undefined 类型错误。

#### 独立关系模型与三方关系

关系从 Person 属性完全剥离为独立 `[[relationships]]` 实体：

- **消除歧义**：明确区分生父与嗣父。
- **无冗余**：关系只定义一次，不在双方 Person 中分别维护 children/parents 字段。
- **复杂图谱**：支持出嗣链与兼祧（一人同时承两房香火）。

**兼祧**通过两条 `adoption_out` 记录指向同一 `adoptive_child` 表达；关系推导引擎将此人同时挂在两条养父链下，两条血脉均可追溯。当前实现不限制同一 `adoptive_child` 出现的 `adoption_out` 记录数。

### 数据流水线

原始 TOML 到最终输出的四阶段链路：

```
TOML → 解析（parser.ts）→ 验证（validator.ts）→ 关系推导（relationship-resolver.ts）→ 生成（generator.ts）→ 输出
```

1. **解析**（`packages/core/src/parser.ts`）：`parseProject(projectPath)` 扫描项目目录、读取 `genealogy.yaml`，遍历 `genNN_*` 目录并对每个目录调用 `parseGenerationDirectory(dirPath)`：读 `persons.toml` → `smol-toml` 解析为原始字典 → Zod `safeParse`（`PersonSchema`、`RelationshipSchema`）验证并转换为类型化数据 → 输出 `GenerationData`（number、dirName、generationName、persons[]、relationships[]）。
2. **验证**（`packages/core/src/validator.ts`）：三层递进验证，后一层只有在前一层无错误时才执行：
   - **L1 项目结构**：genealogy.yaml 存在且可读、generation 目录符合 `genNN_*` 命名、persons.toml 存在。
   - **L2 数据完整性**：必填字段（id、name）、年份逻辑（death_year > birth_year）、ID 格式。
   - **L3 ID 引用与孤儿检测**：关系引用的 Person ID 必须存在；非 gen01 的人物至少被一条关系引用（孤儿检测，gen01 豁免）。

   L3 不等于关系语义一致性；语义级校验（收养链完整性、兄弟姐妹推导）由 Resolver 在验证之后完成。
3. **关系推导**（`packages/core/src/relationship-resolver.ts`）：把离散的 Relationship 编织成家族关系网——按类型分类 → 通过共同父母推导隐含的兄弟姐妹关系 → 解析出嗣（明确区分生父母与养父母）→ 输出 `ResolveResult`（enriched relationships 与 resolution warnings）。在验证通过后运行，不改变验证结果。
4. **生成**（`packages/core/src/generator.ts`）：`prepareTemplateData()` 将 ProjectData 平铺去重并统计（总人数、世代数、关系数）得到 TemplateData；`generateAll(outputDir)` 遍历注册的 OutputPlugin 产出成品。生成与输出细节见 [../artifacts/README.md](../artifacts/README.md)。

## Alternatives considered

**关系存储方式**：曾考虑把关系作为 Person 的属性（双方各自维护 children/parents 字段）——同一关系需在双方重复维护造成冗余，且无法区分生父与嗣父、无法表达出嗣/兼祧等三方关系。改为独立 `[[relationships]]` 实体后三者皆解，故采用。

**ID 格式**：曾考虑强制迁移到新格式 `genNN_name_suffix`。为保证已有 TOML 数据兼容，保留旧格式 `geneal_NN_name_suffix`，由 `IDManager.parseId()` 自动识别，不强制迁移。

**校验策略**：曾考虑单一 schema 严格校验；因 TOML 常缺字段且默认报错信息不友好，采用 Base（字段存在检查）+ Refine（业务语义）两级策略。

## 失败与边界

- **收养链必须无环**：`adoption_out` 在生父与养父之间建立有向边，使用者必须保证收养链不成环；A→B→C→A 的环路会生成错误的父子/香火继承关系。当前关系推导引擎不做有向环检测（见 [P-005](../../../.agents/notes/rejected/2026-07-04-adoption-cycle-detection.md)）。
- **L3 不校验关系语义**：L3 只做两件事——关系字段引用的 ID 存在、非 gen01 孤儿检测；收养链完整性、兄弟姐妹推导等语义由 Resolver 保证，不由 validator 保证。
- **第 1 世**：不可删除；孤儿记录豁免（无祖先连接是正常的）。
- **非 gen01 孤儿**：未被任何关系引用的人物在 L3 报孤儿警告。
- **spouse / sibling**：两个人物不能相同。
- **parent_child / adoption**：parent 与 child 必须同时存在，缺失时报"必须指定 parent 和 child"。
- **adoption_out**：biological_parent、adoptive_parent、adoptive_child 三者必须齐全。
- **日期**：有 day 无 month 报错；death_year 必须大于 birth_year（等于也报错）。
- **偏历/文本日期**：以 birth_text / death_text 为准显示，对应数字字段可缺失。
- **ID 补位**：新格式补位规则仅适用于数值后缀，补至 3 位；不适用于旧格式。旧格式后缀可为任意字符串，解析遗留数据时不得假定其为数值或满足补位规则。
