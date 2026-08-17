---
nav:
  title: 数据与处理流水线
  order: 25
---

# 数据与处理流水线

## 范围

本 topic 定义族谱编译器的**处理行为**：从 TOML 输入到成品的四阶段引擎流水线（解析 → 验证 → 关系推导 → 生成）的编排、各引擎步骤的职责与触发顺序。数据模型与 TOML 输入格式（Person / Relationship / ID / 字段约束契约）见 [data-model/](../data-model/00-index.md)；成品输出的形态与扩展见 [artifacts/](../artifacts/00-index.md)；产品定位见 [product/](../product/00-index.md)。

## 行为契约

### 流水线总览

原始 TOML 到最终输出的四阶段链路：

```
TOML → 解析（parser.ts）→ 验证（validator.ts）→ 关系推导（relationship-resolver.ts）→ 生成（generator.ts）→ 输出
```

数据模型与各字段的约束契约见 [data-model/](../data-model/00-index.md)；此处只描述四步如何被调度与各自的行为。

### 1. 解析（`packages/core/src/parser.ts`）

`parseProject(projectPath)` 扫描项目目录、读取 `genealogy.yaml`，遍历 `genNN_*` 目录并对每个目录调用 `parseGenerationDirectory(dirPath)`：

读 `persons.toml` → `smol-toml` 解析为原始字典 → Zod `safeParse`（`PersonSchema`、`RelationshipSchema`）验证并转换为类型化数据 → 输出 `GenerationData`（number、dirName、generationName、persons[]、relationships[]）。

### 2. 验证（`packages/core/src/validator.ts`）

三层递进验证，后一层只有在前一层无错误时才执行：

- **L1 项目结构**：genealogy.yaml 存在且可读、generation 目录符合 `genNN_*` 命名、persons.toml 存在。
- **L2 数据完整性**：必填字段（id、name）、年份逻辑（death_year > birth_year）、ID 格式。
- **L3 ID 引用与孤儿检测**：关系引用的 Person ID 必须存在；非 gen01 的人物至少被一条关系引用（孤儿检测，gen01 豁免）。

L3 不等于关系语义一致性；语义级校验（收养链完整性、兄弟姐妹推导）由 Resolver 在验证之后完成。

### 3. 关系推导（`packages/core/src/relationship-resolver.ts`）

把离散的 Relationship 编织成家族关系网——按类型分类 → 通过共同父母推导隐含的兄弟姐妹关系 → 解析出嗣（明确区分生父母与养父母）→ 输出 `ResolveResult`（enriched relationships 与 resolution warnings）。在验证通过后运行，不改变验证结果。

关系类型语义与出嗣/兼祧的表达见 [data-model/](../data-model/00-index.md)。

### 4. 生成（`packages/core/src/generator.ts`）

`prepareTemplateData()` 将 ProjectData 平铺去重并统计（总人数、世代数、关系数）得到 TemplateData；`generateAll(outputDir)` 遍历注册的 OutputPlugin 产出成品。生成与输出细节（渲染层、PDF、插件系统）见 [artifacts/](../artifacts/00-index.md)。

## Alternatives considered

**流程编排 vs 分散在各处理点**：把四阶段做成一个显式的串行流水线（解析→验证→推导→生成），每一阶段输出确定的数据结构、下一阶段消费之。相较把校验/推导散落在字段访问处，串行流水线让「在什么阶段检查什么」可预测，也便于在不改变模型契约前提下扩展引擎步骤。

## 失败与边界

- **收养链必须无环**：`adoption_out` 在生父与养父之间建立有向边，使用者必须保证收养链不成环；A→B→C→A 的环路会生成错误的父子/香火继承关系。当前关系推导引擎不做有向环检测（见 [P-005](../../../.agents/notes/rejected/2026-07-04-adoption-cycle-detection.md)）。
- **L3 不校验关系语义**：L3 只做两件事——关系字段引用的 ID 存在、非 gen01 孤儿检测；收养链完整性、兄弟姐妹推导等语义由 Resolver 保证，不由 validator 保证。
- **非 gen01 孤儿**：未被任何关系引用的人物在 L3 报孤儿警告。
- **步骤顺序**：验证必须在解析后、关系推导前；推导必须在验证通过后才运行；生成在推导后调度输出插件。
- **数据模型约束**：各字段的必填、日期逻辑、ID 补位等边界以 [data-model/](../data-model/00-index.md) 的契约为准，流水线步骤只执行不重定义。

## 相关链接

- [data-model/](../data-model/00-index.md) — 核心数据模型（Person/Relationship/ID）
- [artifacts/](../artifacts/00-index.md) — 成品输出与扩展
- [product/](../product/00-index.md) — 产品定位与技术栈
