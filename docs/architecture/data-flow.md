# 数据流详解

整个系统从原始 TOML 数据到最终 HTML 输出的数据流转分为四个阶段。

## 1. Input: 原始 TOML 数据

用户在项目目录中按世代组织数据：

```
my-project/
├── genealogy.yaml           ← 项目配置（name, description, version）
├── gen01_第一世/
│   └── persons.toml         ← [[persons]] + [[relationships]]
├── gen02_第二世/
│   └── persons.toml
└── ...
```

- `genealogy.yaml` 包含项目名称、描述、版本号
- 每个 `genNN_name/` 目录包含一个 `persons.toml` 文件
- `persons.toml` 分为三个区：`[meta]`（世代元信息）、`[[persons]]`（人物记录）、`[[relationships]]`（关系记录）

## 2. Parser Flow: TOML → 结构化数据

**入口**: `packages/core/src/parser.ts`

1. `parseProject(projectPath)` 扫描项目目录，读取 `genealogy.yaml`
2. 遍历 `genNN_*` 目录，对每个目录调用 `parseGenerationDirectory(dirPath)`
3. 内部流程：
   - 读 `persons.toml` → `smol-toml` 解析为原始字典
   - 用 Zod Schema（`PersonSchema`, `RelationshipSchema`）验证并转换为类型化数据
   - 输出 `GenerationData`（含 number, dirName, generationName, persons[], relationships[]）

```
TOML 文件 → smol-toml.parse() → 原始对象 → Zod.safeParse() → GenerationData[]
```

## 3. Validator Flow: 三层验证

**入口**: `packages/core/src/validator.ts`

数据经过三层递进验证，后一层只有在前一层无错误时才会执行：

| 层级 | 名称 | 校验内容 |
|---|---|---|
| **L1** | 项目结构 | genealogy.yaml 存在且可读、generation 目录符合 genNN_* 命名、persons.toml 存在 |
| **L2** | 数据完整性 | 必填字段（id, name）、年份逻辑（death_year >= birth_year）、ID 格式 |
| **L3** | ID 引用与孤儿检测 | 关系引用的 Person ID 必须存在、孤儿记录检测（gen01 豁免） |

> **L3 不等于"关系语义一致性"**。真正的语义级校验（收养链完整性、兄弟姐妹推导）由 Resolver 在验证之后完成。Validitor 的 L3 只做两层检查：(1) 所有关系字段引用的 ID 在 person 表中存在；(2) 非 gen01 的人物至少被一条关系引用。更深入的关系一致性（如收养链无环）当前由使用者保证（参见 [独立关系模型 — 注意事项](./independent-relationship-model.md#51-收养链需保证无环)）。

```
ProjectData → L1（文件结构）→ L2（字段完整性）→ L3（ID引用+孤儿检测）→ ValidationResult[]
```

关系推导引擎在验证通过后运行，不改变验证结果。


## 4. Resolver Flow: 关系推导

**入口**: `packages/core/src/relationship-resolver.ts`

将离散的 `Relationship` 对象编织成完整的家族关系网：

1. 读取所有 `[[relationships]]` 记录
2. 按类型分类（parent_child, spouse, adoption_out, adoption, sibling）
3. 自动推导隐含关系（通过共同父母推导兄弟姐妹关系）
4. 处理出嗣（adoption_out）：明确区分生父母与养父母
5. 输出 `ResolveResult`（含 enriched relationships 和 resolution warnings）

```
Relationship[] → 分类 → 推导(兄弟姐妹) → 出嗣解析 → ResolveResult
```

## 5. Generator Flow: 数据 → HTML

**入口**: `packages/core/src/generator.ts`

1. `Generator.prepareTemplateData()` 将 `ProjectData` 转换为 `TemplateData`
   - 跨代去重：所有人物和关系平铺并去重
   - 统计：总人数、总世代数、总关系数
2. `Generator.generateAll(outputDir)` 遍历注册的 OutputPlugin
3. `HtmlOutputPlugin`（`packages/core/src/output/html-plugin.ts`）：
   - 调用 TemplateRenderer 渲染 HTML
   - 复制静态资源（CSS/JS）到输出目录
   - 写入 `index.html`

```
TemplateData → HtmlOutputPlugin → TemplateRenderer.render() → HTML 文件 + 静态资源
```

```plantuml
@startuml
title 完整数据链路 — TOML → HTML

component "gen01_第一世/\npersons.toml" as gen1
component "gen02_第二世/\npersons.toml" as gen2
component "..." as genN

component "parser.ts\nsmol-toml + Zod" as PARSER #lightgreen
component "validator.ts\nL1 → L2 → L3" as VAL #lightyellow
component "relationship-\nresolver.ts\n图推导引擎" as RES #lightcyan
component "generator.ts\nHtmlOutputPlugin\nTemplateRenderer" as GEN #lightpink

database "genealogy.yaml\nproject.name\nproject.version" as YAML

component "output/\nindex.html\nassets/" as OUTPUT #lightgrey

gen1 --> PARSER
gen2 --> PARSER
genN --> PARSER
YAML --> PARSER

PARSER --> VAL
VAL --> RES
RES --> GEN
GEN --> OUTPUT

note right of PARSER : parseProject()\n遍历 genNN_* 目录
note right of VAL : 三层递进验证\nL1: 项目结构\nL2: 字段完整性\nL3: ID 引用+孤儿检测
note right of RES : 按类型分类\n推导兄弟姐妹\n解析出嗣链
note right of GEN : prepareTemplateData()\nHtmlOutputPlugin.render()\n复制静态资源

@enduml
```
## 7. 调用时序图

以下时序图展示 CLI 命令执行时各模块之间的调用顺序。

### 7.1 `genealogy generate` — 完整生成流程

```plantuml
@startuml
title genealogy generate — 完整生成流程

actor CLI as "CLI (cac)"
participant P as "parser.ts"
participant V as "validator.ts"
participant R as "relationship-\nresolver.ts"
participant G as "generator.ts"
participant T as "TemplateRenderer"
participant FS as "File System"

CLI -> P: parseProject(path)
activate P
P -> FS: read genealogy.yaml
P -> FS: scan genNN_* directories
P -> FS: read persons.toml (per gen)
P -> P: smol-toml parse + Zod validate
P --> CLI: GenerationData[]
deactivate P

CLI -> V: validate(projectData)
activate V
V -> V: L1: project structure check
V -> V: L2: field integrity check
V -> V: L3: ID reference & orphan check
V --> CLI: ValidationResult[]
deactivate V

CLI -> R: resolve(relationships)
activate R
R -> R: classify by type
R -> R: derive siblings
R -> R: resolve adoption chains
R --> CLI: ResolveResult
deactivate R

CLI -> G: generateAll(outputDir)
activate G
G -> G: prepareTemplateData()
G -> T: render(templateData)
activate T
T --> G: HTML string
deactivate T
G -> FS: copy assets
G -> FS: write index.html
deactivate G
@enduml
```

### 7.2 `genealogy validate` — 三层递进验证

```plantuml
@startuml
title genealogy validate — 三层递进验证

actor CLI as "CLI"
participant V as "validator.ts"
participant FS as "File System"

CLI -> V: validate(projectData)
activate V

V -> FS: check genealogy.yaml exists
V -> FS: verify genNN_* directory naming
V -> FS: confirm persons.toml in each gen
note right of V #lightgreen: L1 passes → continue

V -> V: check required fields (id, name)
V -> V: check death_year >= birth_year
V -> V: check ID format rule
note right of V #lightyellow: L2 passes → continue
V -> V: verify referenced IDs exist (L3)
V -> V: detect orphan records (gen01 exempt)
note right of V #lightpink: L3 (ID 引用+孤儿检测) passes → all clear

V --> CLI: ValidationResult (pass/fail per level)
deactivate V
@enduml
```
