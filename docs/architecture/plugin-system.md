# 插件系统 (Plugin System)

本系统通过三个核心接口实现逻辑解耦和扩展能力：`OutputPlugin`、`TemplateRenderer`、`DataSource`。三者均在 `packages/core/src/types.ts` 中定义。

---

## 1. 接口总览

| 接口 | 职责 | 调用方 | 实现方 | 位置 |
|------|------|--------|--------|------|
| `OutputPlugin` | 将项目数据生成为输出文件 | `Generator.generateAll()` | 各输出格式插件（HTML/PDF/GEDCOM 等） | `types.ts:150-160` |
| `TemplateRenderer` | 将模板数据渲染为字符串 | `HtmlOutputPlugin` | `@genealogy/renderer` | `types.ts:163-166` |
| `DataSource` | 抽象数据存取层 | `Project` 构造时注入 | `TomlDataSource`、未来 SQLite/API | `datasource.ts:15-24` |

---

## 2. OutputPlugin

### 2.1 接口定义（`types.ts:150-160`）

```typescript
export interface OutputPlugin {
  /** 唯一插件名称。示例："html"、"pdf"、"gedcom" */
  name: string;

  /** 简短描述，用于 CLI --list-plugins 等用途 */
  description: string;

  /**
   * 生成输出文件。
   *
   * @param data    - 模板数据（主数据源）。类型为 TemplateData，包含项目信息、
   *                  各世代人物列表、关系列表和统计数据。
   *                  插件可通过 options 接收额外自定义数据。
   * @param options - 插件配置。outputDir 为通用字段，
   *                  各插件可定义额外字段（见 §2.3）。
   * @returns       - 包含 files 数组，每个文件有 path 和 content。
   */
  generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }>;
}
```

### 2.2 参数详解

#### `data` 参数

`data` 的实际类型为 `TemplateData`（`types.ts:124-139`）。调用方 `Generator.generateAll()` 传入的是 `prepareTemplateData()` 的返回值：

```typescript
interface TemplateData {
  // ── 项目信息 ──
  project: {
    name: string;          // 项目名称（来自 genealogy.yaml）
    description: string;   // 项目描述
    version?: string;     // 版本号
  };

  // ── 世代分组（按世代排序） ──
  generations: GenerationGroup[];  // 每个世代含 number, name, persons[]

  // ── 全量平铺数据（已去重） ──
  allPersons: Person[];            // 全部人物
  allRelationships: Relationship[]; // 全部关系

  // ── 统计 ──
  totalPersons: number;
  totalGenerations: number;
  totalRelationships: number;
}
```

> **注意**：`data` 签名使用 `Record<string, unknown>` 而非 `TemplateData` 以便未来支持不同类型的数据输入（例如 JSON 数据源可能提供不同的结构）。**插件实现者应在 `generate()` 方法内对 `data` 做类型断言或 `zod` 校验。**

#### `options` 参数

`options` 至少包含以下字段。各插件可定义额外字段：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `outputDir` | `string` | 是 | 输出目录的绝对路径。由 CLI 的 `-o, --output` 参数决定 |
| `templateName` | `string` | 否 | 模板名称（当前仅 `HtmlOutputPlugin` 使用） |

### 2.3 现有实现：`HtmlOutputPlugin`

**文件**：`packages/core/src/output/html-plugin.ts`

```typescript
export class HtmlOutputPlugin implements OutputPlugin {
  name = "html";
  description = "Generate interactive HTML genealogy pages";

  constructor(renderer: TemplateRenderer, templateName = "default") { ... }

  async generate(
    data: TemplateData,                           // 实际接收 TemplateData
    options: { outputDir: string },               // 实际接收 { outputDir }
  ): Promise<{ files: OutputFile[] }>
```

执行流程：
1. 调用 `this.renderer.render(this.templateName, data)` 获得 HTML 字符串
2. 创建 `outputDir`（`mkdirSync` 递归创建）
3. 写入 `outputDir/index.html`
4. 复制静态资源：搜索 `templates/assets/` 目录（从多个可能路径），复制到 `outputDir/assets/`
5. 返回 `{ files: [{ path: outputPath, content: htmlContent }] }`

### 2.4 扩展指引：新增输出格式

1. 创建文件 `packages/core/src/output/<name>-plugin.ts`
2. 实现 `OutputPlugin` 接口
3. 在 `packages/core/src/index.ts` 中导出
4. 在 CLI 调用方（如 `packages/cli/src/commands/generate.tsx`）中注册

```typescript
// 示例：PDF 插件框架
export class PdfOutputPlugin implements OutputPlugin {
  name = "pdf";
  description = "Generate PDF genealogy documents";

  async generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }> {
    const templateData = data as TemplateData;  // 类型断言
    const outputDir = options.outputDir as string;
    // ... 实现 PDF 生成逻辑
    return { files: [{ path: "...", content: "..." }] };
  }
}
```

**当前 `data` 与 `options` 无编译期类型检查**。未来改进方向：为 `OutputPlugin` 增加泛型参数。

---

## 3. TemplateRenderer

### 3.1 接口定义（`types.ts:163-166`）

```typescript
export interface TemplateRenderer {
  /** 渲染指定模板。 */
  render(templateName: string, data: TemplateData): string;
}
```

### 3.2 参数详解

| 参数 | 类型 | 说明 |
|------|------|------|
| `templateName` | `string` | 模板名称。当前支持值：`"default"`（映射到 `modern`）、`"generation"`。通过 CLI `-t, --template` 传入 |
| `data` | `TemplateData` | 模板数据（同 §2.2 的 TemplateData 结构） |

**返回值**：`string` — 渲染后的完整 HTML 字符串。

### 3.3 现有实现：`reactRenderer`

**文件**：`packages/renderer/src/index.ts`

```typescript
export const reactRenderer: TemplateRenderer = {
  render(templateName: string, data: TemplateData): string {
    return templateName === "generation"
      ? renderGenerationTemplate(data)
      : renderModernTemplate(data);
  },
};
```

当前两个模板：
- **`modern`（默认）**：现代 D3.js 可视化家谱图。由 `renderModernTemplate()` 在 `modern.tsx` 实现。输出包含 `window.familyData` JSON 嵌入、D3.js 脚本、统计摘要。
- **`generation`**：世代列表视图。由 `renderGenerationTemplate()` 在 `generation.tsx` 实现。

### 3.4 扩展指引：新增模板

1. 在 `packages/renderer/src/` 下创建 `<name>.tsx`
2. 实现接收 `TemplateData` 返回 `string` 的渲染函数
3. 在 `renderer/src/index.ts` 中注册到 `reactRenderer` 的模板映射

---

## 4. DataSource

### 4.1 接口定义（`datasource.ts:15-24`）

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

### 4.2 参数详解

#### `GenerationMeta`（`types.ts:17-21`）

```typescript
interface GenerationMeta {
  generation_name: string;  // 世代显示名称（如"第一世"）
  character?: string;       // 该世代的辈分用字
  notes?: string;           // 附加说明
}
```

#### `GenerationData`（`types.ts:31-46`）

```typescript
interface GenerationData {
  number: number;           // 世代序号（如 1 对应 gen01）
  dirName: string;          // 目录名（如 "gen01_第一世"）
  generationName: string;   // 世代显示名
  character?: string;       // 辈分用字
  notes?: string;           // 附加说明
  persons: Person[];        // 该世代人物列表
  relationships: Relationship[]; // 该世代关系列表
}
```

### 4.3 现有实现：`TomlDataSource`

**文件**：`packages/core/src/datasource.ts`

| 方法 | 行为 |
|------|------|
| `listGenerations()` | 扫描 `projectPath` 下 `genNN_*` 目录，排序后逐个解析，返回 `GenerationMeta[]` |
| `loadGeneration(n)` | 查找 `genNN_*` 目录（按序号匹配），调用 `parseGenerationDirectory()` 解析 |
| `saveGeneration(n, gen)` | 定位世代目录，将 `persons` 和 `relationships` 序列化为 TOML 写入 `persons.toml` |

关键行为：
- `listGenerations()` 会**完全解析**每个 `persons.toml`（调用 `parseGenerationDirectory()`），不是轻量级扫描。这对大量世代时性能有影响。
- 目录匹配基于序号，不依赖目录名中的文字部分。

### 4.4 扩展指引：新增数据源

```typescript
// 示例：SQLite 数据源框架
export class SqliteDataSource implements DataSource {
  async listGenerations(): Promise<GenerationMeta[]> {
    // 读取 generations 表
  }
  async loadGeneration(genNumber: number): Promise<GenerationData> {
    // 从 persons 表和 relationships 表查询
  }
  async saveGeneration(genNumber: number, gen: GenerationData): Promise<void> {
    // 事务写入
  }
}
```

**在 Project 中替换数据源**：

```typescript
const project = new Project("/path/to/project", new SqliteDataSource("db.sqlite"));
```

如果未传入 `dataSource`，默认使用 `TomlDataSource`。

---

## 5. 调用链路

```
CLI (genealogy generate)
  └─ Project.load()
       ├─ parser.parseProject()      → ProjectData
       ├─ Validator.validateProject() → ValidationResult[]
       └─ RelationshipResolver.resolveAllRelationships() → ResolveResult
  └─ Generator(projectData)
       ├─ registerPlugin(new HtmlOutputPlugin(reactRenderer, template))
       ├─ registerPlugin(new PdfOutputPlugin())   // 未来
       └─ generateAll(outputDir)
            ├─ prepareTemplateData() → TemplateData
            └─ for each plugin:
                 └─ plugin.generate(templateData, { outputDir })
                      ├─ HtmlOutputPlugin:
                      │    ├─ renderer.render(templateName, data) → HTML string
                      │    ├─ mkdir + writeFile(outputDir/index.html)
                      │    └─ copyAssets(outputDir/assets/)
                      └─ (future plugin) ...
```

---

## 6. 当前约束与未来演进

### 当前约束

1. **`OutputPlugin.generate()` 无类型安全**：`data: Record<string, unknown>` 和 `options: Record<string, unknown>` 缺乏泛型约束。插件实现者需手动类型断言。
2. **`DataSource` 接口在两个文件中定义**：`types.ts` 和 `datasource.ts` 各自声明了 `DataSource` 接口，以 `datasource.ts` 为准。两者签名需保持一致。
3. **仅有一个 `OutputPlugin` 实现**（`HtmlOutputPlugin`），PDF/GEDCOM 等格式尚待实现。
4. **全量读取**：`DataSource.listGenerations()` 当前做完全解析而非轻量元信息扫描，对大型项目有性能影响。

### 未来演进

1. **泛型 OutputPlugin**：将 `generate` 签名改为 `generate<T = TemplateData, O = { outputDir: string }>(data: T, options: O)`，使插件可以获得编译期类型检查。
2. **插件注册表**：增加 `OutputPluginRegistry`，支持从文件自动发现和加载插件。
3. **增量 DataSource**：`loadGeneration()` 支持 mtime 缓存，跳过未修改文件。
4. **异步 DataSource**：已有 `Promise` 签名，为远程数据源（如 HTTP API）做好准备。
