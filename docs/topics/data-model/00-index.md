---
nav:
  title: 核心数据模型
  order: 20
---

# 核心数据模型

## 范围

本 topic 定义族谱数据的**核心模型契约**：磁盘上的项目结构与 TOML 输入格式、Person / Union / ChildLink 的字段与约束、ID 规则、缺口分层与校验分级。这是被解析、校验、关系推导、渲染、Web 预览与插件**多方消费的稳定契约**。

模型按谱系学的原子来组织：**一对配偶及其子女**（婚配单元），而不是人—人关系边。多配、出嗣、兼祧、外族婚配都由这一形状直接表达，不靠补丁字段。

如何处理这些数据（解析 → 验证 → 推导 → 生成）见 [pipeline/](../pipeline/00-index.md)；成品形态见 [artifacts/](../artifacts/00-index.md)；产品定位见 [product/](../product/00-index.md)。

## 行为契约

### 磁盘布局与 TOML 输入格式

项目根目录由一个配置文件与按世代组织的目录构成：

```
my-project/
├── genealogy.yaml           ← 项目配置（name, title, description, version）
├── gen01_始祖/
│   └── persons.toml         ← [meta] + [[persons]] + [[unions]] + [[child_links]]
├── gen02_第二世/
│   └── persons.toml
├── resources/               ← 人物照片（可选）
└── output/                  ← 生成物（不入库）
```

- `genealogy.yaml`：项目配置，含项目名（`name`）、可选封面谱题（`title`）、描述（`description`）、版本（`version`）。
- 每个 `genNN_name/` 目录包含一个 `persons.toml`；NN 为世代编号，`name` 部分只作目录标识，不是世代显示名。
- **关系归属**：`[[unions]]` 与 `[[child_links]]` 写在**父辈那一代的文件**里。单元只跨一个世代（`child_links.child` 指向下一代），因此每个世代文件 = 本代的人 + 本代的婚配单元 + 指向下一代子女的挂靠。
- 解析时按目录顺序汇总为一个按世代分组的数据结构；跨文件引用一律用 `id` 字符串。

`[meta]` 字段：

| 字段 | 必填 | 说明 |
|---|---|---|
| generation | 否 | 世代编号。省略时取目录前缀 `genNN`；写了必须与目录一致，不一致报错 |
| generation_name | 否 | 世代显示名。可填完整称谓（"始祖"）或序数（"第二世"）；省略时默认 `第N世` |
| character | 否 | 该世字派用字（如「广」「联」「世」），仅作展示与录入提示 |

> 展示规则：显示名已含「第…世」时不再重复前缀；其余按「第N世 · 显示名」拼写。规则统一由 `generationLabel()` 提供，PDF 与 Web 共用。

### Person（`[[persons]]`）

只描述人本身，**不含任何关系字段**；关系一律由 `[[unions]]` 与 `[[child_links]]` 表达。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| id | string | 是 | 全项目唯一、非空；不复用 |
| name | string | 是 | 姓名，非空。配氏按谱面写「张氏」；本名另填 `given_name` |
| gender | "male" / "female" | 是 | 配氏与女儿同样必须给出 |
| courtesy_name | string | 否 | 字（表字） |
| given_name | string | 否 | 配氏的本名（谱面「名左：张氏，桂芝」中的「桂芝」） |
| origin | string | 否 | 出身：配氏为「某村某人之女/姐/妹」；本族人为迁出地 |
| residence | string | 否 | 居住地（「住北京香山」） |
| birth_order | number | 否 | 排行序号（谱面「长子」「次子」） |
| birth_order_text | string | 否 | 排行文字，如"长子""次女" |
| sort_order | number | 否 | 世内显示序。由导入时生成一次，此后**不由程序重排** |
| birth_year / birth_month / birth_day | number | 否 | 公历；1–9999 / 1–12 / 1–31 |
| birth_text | string | 否 | 偏历或原文，如"光緒甲辰"；显示优先级高于数字字段 |
| death_year / death_month / death_day | number | 否 | 同 birth；`death_year` 必须大于 `birth_year` |
| death_text | string | 否 | 同 birth_text |
| uncertain | string[] | 否 | 存疑与候选字，原话照录（如"第二字也可能是震"） |
| gaps | string[] | 否 | **已知缺失登记**，枚举见下 |
| status | string[] | 否 | `only_name` / `no_heirs` / `unmarried` / `external` / `adopted_out_ext` / `adopted_in_ext` |
| photos | string[] | 否 | 人物照片路径，相对项目根；第一张作头像 |
| story | string | 否 | 谱上原话，且不属于任何已建模字段的句子 |

`gaps` 枚举：`parent` / `spouse` / `children` / `dates` / `given_name` / `origin` / `residence` / `courtesy_name`。含义是「谱上确实没有这一项」，不是「还没录」。

日期兼容：所有日期字段可选；显示优先级 `*_text` > 数字字段 > 无。

### Union（`[[unions]]`）

一对配偶的婚配单元。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| id | string | 是 | 全项目唯一，建议 `u_0001` 形式 |
| husband | string | 否 | 男方 person id；与 `external_husband` 二选一 |
| wife | string | 否 | 女方 person id；与 `external_wife` 二选一 |
| external_husband | string | 否 | 外族男方，只记名字与出处，不立档 |
| external_wife | string | 否 | 外族女方，同上 |
| order | number | 否 | 元配 1、继配 2、侧室 3…；同一人身上不得重复 |
| kind | string | 否 | `marriage`（默认）/ `concubinage` / `married_out` / `unknown` |

- 两方不能是同一人；至少一方存在（本族一方），否则该单元无意义。
- `married_out` 表达女儿外嫁：本族女儿作 `wife`，外族丈夫进 `external_husband`；该单元不产生 `child_links`（外族后代不入谱）。

### ChildLink（`[[child_links]]`）

子女挂在婚配单元上，这是父子/母子的**唯一**表达。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| union | string | 是 | 指向存在的 union |
| child | string | 是 | 指向存在的 person；世代必须为单元世代 + 1 |
| kind | string | 是 | `biological` / `adoptive` / `step` |

- 一个孩子**至多 1 条 `biological`**；`adoptive` 不限（兼祧 = 同一孩子两条及以上 `adoptive`）。
- 出嗣 = 生父母的 `biological` 挂靠 + 嗣父母的 `adoptive` 挂靠，同时存在即三方齐。
- 兄弟姐妹由「同一单元的孩子」推导，不显式存 `sibling`。

### ID 规则

- ID 是**不透明句柄**：只要求全项目唯一、非空、不复用；语义不参与解析。
- 现有 `gen12_0007` / `u_0042` 命名是为人工阅读方便，程序不得依赖其结构。
- 遗留 `geneal_01_zhangsan_001` 形式仍可读；消费方不得对其后缀应用补位规则。

### 已知缺失与校验分级

| 层 | 内容 | 缺失时 |
|---|---|---|
| 结构级 | `id`、`name`、`gender`、引用有效、`child_links` 两端类型、世代一致 | **红**：阻断 |
| 语义级 | 父链、配氏、生卒、本名、出身、居住、字 | **黄**：出清单，不阻断；须在 `gaps` 登记 |
| — | 非根缺父 **且未** 登记 `gaps: parent` | **红**：视为漏填 |

## 失败与边界

- **旧输入格式**：`[[relationships]]` 已移除，解析到非空该区块即报错并提示改写为 `[[unions]]` + `[[child_links]]`。关系是派生视图，不是输入。
- **第 1 世**：无父是正常的，不进红点；其余世代缺父且未登记 `parent` 即红。
- **单元**：两方同一人报错；`order` 重复报错；同一对配偶重复建单元报错；两方都外族或不存在的引用报错。
- **挂靠**：一个孩子两条 `biological` 报错；`child` 世代不等于单元世代 + 1 报错；`kind` 非枚举值报错。
- **登记自洽**：`gaps` 含 `dates` 却填了 `birth_text`/`birth_year`，或含 `spouse` 却存在该人的 union，均报错（登记与实际矛盾）。
- **日期**：有 day 无 month 报错；`death_year` 不大于 `birth_year` 报错。
- **外族单元**：`external_*` 与对应的 person 字段不得同时存在；外族单元带 `child_links` 报错。
- **图片**：`photos` 指向的文件不存在时报警告；空数组合法。

## 相关链接

- [pipeline/](../pipeline/00-index.md) — 解析/校验/推导/生成 的执行行为
- [artifacts/](../artifacts/00-index.md) — 成品输出与扩展
- [product/](../product/00-index.md) — 产品定位与技术栈
- 决策：[婚配单元数据模型](../../../.agents/notes/proposed/2026-12-04-family-union-data-model.md)
