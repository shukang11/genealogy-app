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

读 `persons.toml` → `smol-toml` 解析为原始字典 → Zod `safeParse`（`PersonSchema`、`UnionSchema`、`ChildLinkSchema`）验证并转换为类型化数据 → 输出 `GenerationData`（number、dirName、generationName、persons[]、unions[]、childLinks[]）。

### 2. 验证（`packages/core/src/validator.ts`）

三层递进验证，后一层只有在前一层无错误时才执行：

- **L1 项目结构**：genealogy.yaml 存在且可读、generation 目录符合 `genNN_*` 命名、persons.toml 存在。
- **L2 数据完整性**：必填字段（id、name、gender）、年份逻辑（death_year > birth_year）、ID 唯一、`gaps`/`status` 枚举。
- **L3 引用与孤儿检测**：`unions` 与 `child_links` 引用的 Person / Union ID 必须存在；非 gen01 的人物至少被一条 union 或 child_link 引用（孤儿检测，gen01 豁免）；非根缺父且未登记 `gaps: parent` 计为错误。

L3 不等于关系语义一致性；单元基数（一个孩子至多一条 `biological`）、世代一致（孩子世代 = 单元世代 + 1）、兼祧规模等语义由 Validator 的语义层完成，与结构层分级报告（红/黄）。

### 3. 关系推导（`packages/core/src/relationship-resolver.ts`）

把离散的婚配单元与子女挂靠编织成家族关系网——按 union 分组 → 同一单元的孩子互为兄弟姐妹 → 解读 `child_links.kind`（`biological` 生、`adoptive` 嗣；同一孩子多条 `adoptive` 即兼祧）→ 输出 `ResolveResult`（enriched 视图与 warnings）。在验证通过后运行，不改变验证结果。

单元语义与出嗣/兼祧的表达见 [data-model/](../data-model/00-index.md)。

### 4. 生成（`packages/core/src/generator.ts`）

`prepareTemplateData()` 将 ProjectData 平铺去重并统计（总人数、世代数、关系数）得到 TemplateData；`generateAll(outputDir)` 遍历注册的 OutputPlugin 产出成品。生成与输出细节（渲染层、PDF、插件系统）见 [artifacts/](../artifacts/00-index.md)。

## Alternatives considered

**流程编排 vs 分散在各处理点**：把四阶段做成一个显式的串行流水线（解析→验证→推导→生成），每一阶段输出确定的数据结构、下一阶段消费之。相较把校验/推导散落在字段访问处，串行流水线让「在什么阶段检查什么」可预测，也便于在不改变模型契约前提下扩展引擎步骤。

## 失败与边界

- **出嗣链必须无环**：`biological` 挂靠指向生父母单元，`adoptive` 指向嗣父母单元；A→B→C→A 的收养环路会生成错误的父子/香火继承关系。当前推导引擎不做有向环检测（见 [P-005](../../../.agents/notes/rejected/2026-07-04-adoption-cycle-detection.md)）。
- **L3 不校验单元语义**：L3 只做引用存在与孤儿两件事；单元基数、世代一致、兼祧规模由 Validator 语义层保证，推导引擎不重复判。
- **非 gen01 孤儿**：未被任何关系引用的人物在 L3 报孤儿警告。
- **步骤顺序**：验证必须在解析后、关系推导前；推导必须在验证通过后才运行；生成在推导后调度输出插件。
- **数据模型约束**：各字段的必填、日期逻辑、ID 补位等边界以 [data-model/](../data-model/00-index.md) 的契约为准，流水线步骤只执行不重定义。

## 相关链接

- [data-model/](../data-model/00-index.md) — 核心数据模型（Person/Relationship/ID）
- [artifacts/](../artifacts/00-index.md) — 成品输出与扩展
- [product/](../product/00-index.md) — 产品定位与技术栈
