# 维护台 (`packages/web`) 重建 + 图片管线修复 — 实施计划

> 状态：**规划定稿**，等待开工。
> 关联：`handoff/active.md`、`docs/architecture/plugin-system.md`、`docs/architecture/data-flow.md`、`prototypes/design.md`

---

## 0. 背景与目标

### 0.1 为何重建

旧 `packages/web` 的问题（已通过代码实测确认）：

1. **职责未分离**：预览 / 成品渲染 / 管理后台三者被塞进同一个 Hono 服务。
2. **读写绕过 core**：所有写操作直接 `readFileSync`/`writeFileSync` 硬改 TOML，绕过了 `core` 早已内置的 `TomlDataSource.saveGeneration()`。`core` 的解析 → 校验 → 序列化被架空了。旧 `api.ts` 有 5+ 处手写文件读写，且从未调用 `saveGeneration`。
3. **图片管线缺失**：`core` 的 `_copyAssets` 只拷模板静态资源，从不拷用户 `resources/` 图片到 `output/`，导致成品的头像/照片**必然裂图**。而 `resources/` 在 wiki 文档里是规范目录，实际上从未被一贯处理。
4. **静态资产源悬空**：`_copyAssets` 硬搜索 `templates/assets/`，但仓库根目录**不存在 `templates/`**（现状 `output/assets` 里的 d3/fontawesome 是历史残留）。

### 0.2 本次目标（一句话）

> 让 `core` 管数据与图片的读写、`renderer` 管成品渲染与其静态资产、重建的 `web` 只做「维护台薄壳」（UI + 调 core），预览 = renderer 成品。

### 0.3 不改的东西（边界）

- `core` 现有解析 / 校验 / 关系推导 / 渲染契约 **只增不改**。
- `renderer` 现有模板逻辑（`modern` / `generation`）不改，只**收拢静态资产**。
- `prototypes/*` 作为维护台 UI 参考，不改。
- 数据仍为**文件方案**（TOML + 图片文件），**不引入数据库**（本地优先 / VS Code 可编辑 / 百年可访问）。

---

## 1. 已锁定的决策

| # | 决策 |
|---|---|
| D1 | 预览布局：大屏左右（编辑｜预览）并排；小屏隐藏预览、跳新 tab 看成品。 |
| D2 | 数据源：文件方案，不引数据库。 |
| D3 | 图片归属：**项目级共享 `resources/`** + 按**内容哈希重命名**。 |
| D4 | 图片读写：**受 `saveGeneration` 收口**（走 core，维护台不做直接文件操作）。 |
| D5 | 项目定位：一次 serve 只服务**一个项目**（启动传入）；多项目 = 多起服务。 |
| D6 | 删除项目：直接删整个项目目录；不强制回滚；绕过维护台硬改文件者自担预期；解析报错可读性后置。 |
| D7 | 预览 = renderer 成品（`Generator` + `HtmlOutputPlugin` → `output/index.html`）。 |
| D8 | 导出走 `OutputPlugin`，先 HTML；图片一并随导出复制。 |
| D9 | 写操作一律收口到 core，删除等破坏性操作需确认。 |
| D10 | 端口：基准 3000(web) / 3001(WS)，被占用自增，启动日志打印实际端口 + serve 输出可点链接。 |
| D11 | 维护台图片交互**内嵌于 editor 表单**（上传/展示/移除/引用确认），暂不做独立「资源管理页」。 |
| D12 | 图片类型判定用「是图片即可」；大小暂不限制。 |
| D13 | 包名沿用 `packages/web`（`@genealogy/web`）。 |
| D14 | 维护台技术栈沿用 Hono + React/JSX SSR，读写经 `/api/*` 薄转发到 core。 |

---

## 2. core 新增能力（Q7 定稿：C1–C6 全做）

> 落点均**新增**，不改现有契约。开发时按「第一版必须 / 可后置」分级。

| # | 能力 | 落点 | 备注 |
|---|---|---|---|
| C1 | `addResource(file)`：哈希命名 + 落盘项目 `resources/`，图片类型判定，哈希冲突处理，返回相对路径 | 新 `resources.ts` 或并入 `TomlDataSource` | ✅ 必须 |
| C2 | `removeResource(filename)`：删除图片 | 同上 | ✅（配合 C6 引用检测） |
| C3 | `listResources()`：列出项目资源 | 同上 | ✅（editor 图选器用） |
| C4 | 导出拷贝用户 `resources/` → `output/resources/` | `HtmlOutputPlugin._copyUserAssets()` | ✅ 必须（修裂图） |
| C5 | `prepareTemplateData()` 内把 `photos` 源路径 → output 相对路径 | `generator.prepareTemplateData()` | ✅ 必须（renderer 契约不动） |
| C6 | 引用检测 + `validateResources()`：photos 指向存在校验、缺失清单、删除前引用统计 | 校验层新增 | ✅ |

### 2.1 图片生命周期（Editor UI 约束）

1. **上传**：编辑/新增族人表单「上传人像」→ core `addResource`（哈希落盘）→ 自动填 `photos`。
2. **展示**：已配置图片的族人 → 表单内即时展示缩略图。
3. **移除**：提供「移除图片」。
4. **引用检测 + 二次确认**：移除前检测该图被多少族人/表单引用；仍被引用 → 弹二次确认，明示引用数；仅当**零引用**才允许物理删文件（走 C2）。

---

## 3. 静态资产管线（Q6 定稿）

> **把公共静态资源收进 `renderer` 包**，作为其「自带 assets」被 core 拷贝；core 只做搬运，不再硬搜索不存在的 `templates/`。

- renderer 新增 `assets/`（d3、tailwind、fontawesome、自定义 js 等模板引用之物）。
- `HtmlOutputPlugin._copyAssets` 改为从 renderer 提供的资产路径拷贝。
- 图片引用用「output 相对路径」，经验证能正确出图。

---

## 4. packages/web 结构（重建，薄壳）

```
packages/web/
├── package.json            # 依赖 @genealogy/core, @genealogy/renderer, hono, react
├── tsconfig.json
└── src/
    ├── _entry.ts           # 直接跑：bun --jsx-import-source=hono/jsx src/_entry.ts <project> [port]
    ├── index.ts            # 导出 startServer() 给 cli serve 用
    ├── server.ts           # Hono app 装配 + 生命周期 + 端口自增
    ├── state.ts            # 项目状态（保持极简）
    ├── lib/
    │   └── util.ts         # escapeHtml 等（仅展示用）
    ├── assets/
    │   └── admin.css       # 基于 prototypes/design.md Token，不内联
    ├── components/
    │   ├── Layout.tsx      # 维护台 shell（侧栏：7 页 + 预览出口）
    │   └── Sidebar.tsx
    ├── pages/
    │   ├── DashboardPage.tsx     # 总览（统计 + 快捷入口 + 生成&预览）
    │   ├── EditorPage.tsx         # 编辑（表单+源码，含图片上传/展示/移除/引用确认）
    │   ├── ValidationPage.tsx     # 校验
    │   ├── GenerationMgrPage.tsx  # 世代管理
    │   ├── GenerateOutputPage.tsx # 生成/导出
    │   ├── PreviewPage.tsx        # 预览入口（iframe 成品 / 新tab 按钮）
    │   ├── SettingsPage.tsx       # 设置（项目信息/路径/删除）
    │   └── InitPage.tsx           # 初始化（建项目）
    └── routes/
        ├── pages.tsx       # SSR 页面路由
        └── api.ts          # 仅薄转发到 core，禁止维护台内直接读写文件/图片
```

**硬约束**：`api.ts` 不出现 `readFileSync`/`writeFileSync`/`cpSync` 直写源数据或图片；一切经 core（`saveGeneration` / `addResource` / `removeResource` / `createProject` / `deleteGeneration` 等）。

---

## 5. CLI 接线 + 端口（阶段 3）

- `serve.tsx`：拉起维护台 `startServer(projectPath, port)`。
- `cli/package.json`：恢复 `@genealogy/web` 依赖。
- 根 `package.json` `serve` script → `packages/web/src/_entry.ts`。
- `dev.tsx`：**保持现状**（纯静态预览 output/ + 内联 WS），不接维护台。
- 端口 3000/3001 基准，占用自增，启动日志 + 链接。
- 更新 E2E serve 测试。

---

## 6. 阶段实施顺序与验收

### 阶段 0：core 图片/资源子模块（无 UI）
- C1–C6 落地 + 单测。
- ✅ `bun test`（core 新测试绿）。

### 阶段 1：renderer 静态资产收拢
- renderer 自带 assets；`_copyAssets` 改源。
- ✅ 成品含自带 assets；图片能出图。

### 阶段 2：维护台 `packages/web`
- 页面 + editor 图片生命周期 UI + 薄壳 API + 响应式布局。
- ✅ 页面可逛；编辑保存经 core 落盘；图片上传/展示/移除/引用确认通；无手写文件。

### 阶段 3：CLI 接线 + 端口
- serve 恢复；端口自增；E2E 更新。
- ✅ `genealogy serve <project>` 起维护台，浏览/编辑/导出/预览闭环。

---

## 7. Backlog（后置，不阻塞）

- 解析报错可读性文案 + 修复文档（供绕过维护台的 AI 用户参考）。
- 历史残留资产生成物清理（`output/`、`test-workspace/` 等，另行处理）。
- 独立「资源管理页」（editor 内嵌已够时暂不做）。

---

## 8. 风险与注意

- **C5 路径翻译触及 renderer 契约**：谨慎，确保 renderer 拿到的 `photos` 就是可在 output 用的相对路径，避免二次破坏。
- **哈希命名**：同内容图片去重由哈希天然保证；要处理哈希冲突（极低概率）。
- **引用检测**：移除前必须跨全项目统计引用，防误删仍被使用的照片。
- 本计划文档落盘后，按阶段 0 → 3 开工；每个阶段独立验收后再进入下一阶段。
