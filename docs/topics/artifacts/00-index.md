---
nav:
  title: 成品输出与扩展
  order: 40
---

# 成品输出与扩展

## 范围

本 topic 覆盖成品输出的完整链路：生成流程、渲染层、Web 预览层、PDF 导出与插件系统。数据模型见 [data-model/](../data-model/00-index.md)，处理行为（解析、校验、关系推导）见 [pipeline/](../pipeline/00-index.md)，产品与技术见 [product/](../product/00-index.md)。

## 行为契约

### 生成流程

`packages/core/src/generator/` 是生成层：通过依赖注入接收 `TemplateRenderer` 接口，把模板数据渲染为静态 HTML，并将静态资源（CSS/JS）复制到输出目录。核心逻辑不依赖任何具体渲染实现。

调度链路（`Generator.generateAll()`）：

```
prepareTemplateData() → TemplateData
for each plugin: plugin.generate(templateData, { outputDir })
```

所有输出插件（HTML / PDF）由 `generateAll()` 统一调度，各自接收同一份 `TemplateData` 与 `{ outputDir }`。

### 渲染层

`packages/renderer/src/` 实现 `TemplateRenderer` 接口：用 React/JSX 组件配合 `react-dom/server`（`renderToStaticMarkup`）把 `TemplateData` 渲染为 HTML 字符串，与核心逻辑解耦。渲染产物覆盖页面布局、搜索交互与可视化组件。

当前模板：

| 模板名 | 内容 |
|---|---|
| `modern`（默认） | 现代 D3.js 交互式家谱图；`window.familyData` JSON 嵌入、D3 脚本、统计摘要 |
| `generation` | 世代列表视图 |

`templateName` 支持 `"default"`（映射到 `modern`）与 `"generation"`，经 CLI `-t, --template` 传入。

**世系图的摆放不变量：一个人一个节点。** 关系是事实（一个人可同时有生父与多个嗣父），摆放边只有一条：由 `union-derive` 派生，每个孩子一条 `parent_child`（生父优先，无生父时用第一条继养）。出嗣与兼祧用 `adoption_out` 表达，在节点/人物页上打标（「出嗣 X」「兼祧 A、B」），**不得靠重复画节点表达**。只有继养、无生父母记录的人落位到嗣父。若将来需要「按房支看继承」，那是独立视图（房支图），不得改动世系图的这一不变量。

### Web 预览层

`packages/web/src/` 提供本地预览服务器：

- HTTP 端口 3000（`genealogy serve`）服务静态生成的 HTML 与资源文件；
- WebSocket 端口 3001（`ws-server.ts`）提供实时通信。

### PDF 导出

PDF 不是直接写二进制，而是由无头浏览器（Playwright headless Chromium）打印一份自包含的 HTML 打印模板得到：

```
pdf.tsx ──renderToStaticMarkup──▶ HTML 字符串 ──headless Chromium──▶ genealogy.pdf (A4)
```

数据流：

```
TemplateData ──render("pdf")──▶ pdf.tsx 打印模板 ──▶ HTML 字符串
        ──▶ PdfOutputPlugin（Node 子进程 pdf-worker.mjs，HTML 走 stdin）──▶ outputDir/genealogy.pdf
```

- 打印模板（`packages/renderer/src/pdf.tsx`）完全自包含：样式内联在 `<style>` 中，不依赖 app.js / D3 / Tailwind。
- 打印在 Node 子进程（`packages/core/src/output/pdf-worker.mjs`）执行：`chromium.launch()` 在 Bun 下挂起、在 Node 下正常，故 `spawn "node"`，HTML 从 stdin 传入。
- 产物 `genealogy.pdf` 写入输出目录，与 `index.html` 同目录。
- 触发方式：CLI `genealogy generate --pdf`，或 Web 端「同时生成 PDF」复选框；两条链路相同。
- `PdfOutputPlugin`（`packages/core/src/output/pdf-plugin.ts`）实现 `OutputPlugin` 接口，与 `HtmlOutputPlugin` 并列，由 `Generator.generateAll()` 统一调度。
- `resources/` 随导出拷贝到 `output/resources/`，打印模板以相对路径引用即可嵌入照片（当前名录未含照片列）。

书册结构（当前实现）：

- **封面**：`brand`（「族谱」）+ 谱题（`project.title`，缺省回退 `project.name`）+ 描述 `project.description`；统计 `N 世 · M 人`（`totalGenerations` / `totalPersons`）+ 生成日期（`生成于 YYYY 年 M 月`）；整页垂直居中，`page-break-after: always`。书页不印页脚，谱题与工程版本号都不出现在页底。
- **族人名录**：标题「族人名录」，按世代分组，组标题用 `generationLabel()` 生成（显示名已含「第…世」时不再重复，如“始祖”→“第1世 · 始祖”、“第二世”→直接“第二世”）。每人一块，抬头为排行、姓名、字、生卒；世代内按 `sort_order` → `birth_order` → `birth_year` → `id` 排序。配偶取本人所在的 `unions`（按 `order` 排：第一条「配」，其后「又配」/「侧室」），只写对方姓名与生卒。子女取以该单元为 `union` 的 `child_links`，只列排行与姓名，附在父母块下，履历留到子女自己的世次；外嫁单元（`kind = married_out`）的 `external_husband` 写成「适」。`child_links.kind = adoptive` 时在生父母块写「出嗣 {嗣父名}」、在嗣父母块写「嗣」；同一孩子两条及以上 `adoptive` 时嗣父母块加「兼祧」。没有单元也不在别人单元里的人只印抬头。分页以人块为单位（`page-break-inside: avoid` 在人块上，世代可以跨页）。外姓配偶没有人物记录时不编造「配某氏」，只用 `external_*` 的名字。

样式基线：

- `@page { size: A4; margin: 18mm }`。
- 字体 `Noto Serif SC` / `Source Han Serif SC` / `Songti SC` / `SimSun`；正文 11pt、行高 1.7。
- 主色 `#8b2500`（世次标题 / 分隔线）、正文 `#2b2b2b`。人块左侧 3px 灰线，黑白打印仍可辨。
- 打印优先：产物按黑白打印设计，信息靠排版（缩进 / 字重 / 分隔线）承载，颜色仅作辅助；配偶、适、出嗣等以字面标注区分，不靠颜色。

### 插件系统

三个核心接口定义于 `packages/core/src/types.ts`（其中 `DataSource` 在 `datasource.ts` 另有声明，以 `datasource.ts` 为准）：

| 接口 | 职责 | 调用方 | 实现方 |
|---|---|---|---|
| `OutputPlugin` | 将项目数据生成为输出文件 | `Generator.generateAll()` | 各输出格式插件（HTML / PDF 等） |
| `TemplateRenderer` | 将模板数据渲染为字符串 | `HtmlOutputPlugin` | `@genealogy/renderer` |
| `DataSource` | 抽象数据存取层 | `Project` 构造时注入 | `TomlDataSource` 等 |

**`OutputPlugin`**（`types.ts:150-160`）：

```typescript
export interface OutputPlugin {
  /** 唯一插件名称。示例："html"、"pdf"、"gedcom" */
  name: string;

  /** 简短描述，用于 CLI --list-plugins 等用途 */
  description: string;

  /**
   * 生成输出文件。
   *
   * @param data    - 模板数据（主数据源）。实际类型为 TemplateData，包含
   *                  项目信息、各世代人物列表、关系列表和统计数据。
   * @param options - 插件配置。outputDir 为通用字段，各插件可定义额外字段。
   * @returns       - 包含 files 数组，每个文件有 path 和 content。
   */
  generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }>;
}
```

`data` 的实际类型为 `TemplateData`（`types.ts:124-139`），即 `Generator.prepareTemplateData()` 的返回值；签名用 `Record<string, unknown>` 以支持未来不同类型的数据输入，插件实现者在 `generate()` 内做类型断言或校验。

```typescript
interface TemplateData {
  project: {
    name: string;          // 项目名称（来自 genealogy.yaml）
    description: string;   // 项目描述
    version?: string;      // 版本号
  };
  generations: GenerationGroup[];    // 世代分组（按世代排序）
  allPersons: Person[];              // 全部人物（已去重）
  allRelationships: Relationship[];  // 全部关系
  totalPersons: number;
  totalGenerations: number;
  totalRelationships: number;
}
```

`options` 字段：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `outputDir` | `string` | 是 | 输出目录的绝对路径，由 CLI `-o, --output` 决定 |
| `templateName` | `string` | 否 | 模板名称（仅 `HtmlOutputPlugin` 使用） |

**`TemplateRenderer`**（`types.ts:163-166`）：

```typescript
export interface TemplateRenderer {
  /** 渲染指定模板。 */
  render(templateName: string, data: TemplateData): string;
}
```

现有实现 `reactRenderer`（`packages/renderer/src/index.ts`）：按 `templateName` 分发到 `renderModernTemplate()`（`modern.tsx`）或 `renderGenerationTemplate()`（`generation.tsx`）。

**`DataSource`**（`datasource.ts:15-24`）：

```typescript
export interface DataSource {
  /** 列出项目中所有世代。*/
  listGenerations(): Promise<GenerationMeta[]>;
  /** 按序号加载单个世代。*/
  loadGeneration(genNumber: number): Promise<GenerationData>;
  /** 保存/替换一个世代的数据。*/
  saveGeneration(genNumber: number, gen: GenerationData): Promise<void>;
}
```

`Project` 构造时注入数据源，未传入时默认使用 `TomlDataSource`。数据模型契约见 [data-model/](../data-model/00-index.md)，处理行为（解析、目录匹配、性能约束）见 [pipeline/](../pipeline/00-index.md)。

**扩展指引**：

- 新增输出格式：在 `packages/core/src/output/<name>-plugin.ts` 实现 `OutputPlugin` → 在 `packages/core/src/index.ts` 导出 → 在 CLI 调用方（`packages/cli/src/commands/generate.tsx`）注册。
- 新增模板：在 `packages/renderer/src/` 创建 `<name>.tsx`，实现接收 `TemplateData` 返回 `string` 的渲染函数，并在 `packages/renderer/src/index.ts` 注册到模板映射。
- 新增数据源：实现 `DataSource` 三方法，构造 `Project` 时注入。

现有 `HtmlOutputPlugin`（`packages/core/src/output/html-plugin.ts`）执行流程：

1. `renderer.render(templateName, data)` → HTML 字符串；
2. 递归创建 `outputDir`；
3. 写入 `outputDir/index.html`；
4. `_copyAssets`：从 `packages/renderer/assets/`（renderer 自带资产，d3/tailwind/fontawesome/app.js/style.css）复制到 `outputDir/assets/`；资产根不存在时静默跳过；
5. `_copyUserAssets`：项目 `resources/` 目录（用户图片）复制到 `outputDir/resources/`；仅当传入 `projectPath` 且目录存在时执行；
6. 返回 `{ files: [{ path: outputPath, content: htmlContent }] }`。

## Alternatives considered

- **直接写 PDF 二进制 vs 无头浏览器打印自包含 HTML**：选择后者。打印模板自包含且可扩展章节（分页、页码、目录），复用「数据 → HTML 渲染」链路。
- **Bun 直接执行 Playwright vs Node 子进程**：`chromium.launch()` 在 Bun 下挂起、在 Node 下正常；打印放在 Node 子进程（`pdf-worker.mjs`），HTML 从 stdin 传入。
- **core 直接依赖 JSX 渲染 vs `TemplateRenderer` 依赖注入**：以接口打破 core↔JSX 硬依赖，渲染层可独立替换；Monorepo 拆分为 `@genealogy/{core,renderer,web,cli}` 四包。
- **交互式世系图纳入 PDF 书册 vs 分离**：世系图从书册结构中移除；交互式世系图属 HTML 成品范畴，与 PDF 书册分离。
- **数据导出（JSON / CSV / GEDCOM）vs 不做**：不做；成品仅 HTML 与 PDF。

## 失败与边界

- **PDF 依赖 `node`**：`node` 可执行文件须在 PATH 中；缺失时 PDF 生成报错退出。
- **Chromium 二进制**：需先经 `bunx playwright install chromium` 安装；官方 CDN 不通时设置 `PLAYWRIGHT_DOWNLOAD_HOST=https://npmmirror.com/mirrors/playwright/`。
- **Bun 挂起**：`chromium.launch()` 在 Bun 下挂起，打印必须走 Node 子进程。
- **打印模板必须自包含**：不依赖 app.js / D3 / Tailwind，样式内联于 `<style>`。
- **无编译期类型检查**：`OutputPlugin.generate()` 的 `data` / `options` 为 `Record<string, unknown>`，插件内自行断言。
- **`DataSource` 双处声明**：`types.ts` 与 `datasource.ts` 各声明一份，以 `datasource.ts` 为准，签名须保持一致。
- **书册范围**：当前书册仅含封面与族人名录两章；个人页、序言 / 统计章节未实现。
- **PDF 配置**：`--pdf` 为布尔开关，无主题 / 布局 / 章节配置模型。
- **无数据导出**：不做 JSON / CSV / GEDCOM 导出。
- **黑白打印设计**：信息不靠颜色区分（配偶、适、出嗣等以字面标注）。
- **HTML 成品**：单页交互模板（`modern` / `generation` 双模板）。

## 相关链接

- [data-model/](../data-model/00-index.md) — 核心数据模型
- [pipeline/](../pipeline/00-index.md) — 数据与处理流水线
- [product/](../product/00-index.md) — 产品定位与技术栈
- [pdf-book.html](../../../prototypes/pdf-book.html) — PDF 书册版式原型
