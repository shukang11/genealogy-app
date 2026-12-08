# 族谱编译器规格

一个项目 = 一个 `family.toml`。数据本地，成品是能直接打开的静态 HTML（可选 PDF）。

本文件是产品规格的唯一真源：数据格式、校验、链路、成品契约、失败边界。
写作规则见 [`AGENTS.md`](./AGENTS.md)；决策记录在 [`.agents/notes/`](../.agents/notes/README.md)。

## 1. 产品与用户

**族谱编译器**：把按世代整理的数据编译成可交互的族谱成品，而不是又一个在线族谱软件。

| 角色 | 谁 | 做什么 | 工具 |
|---|---|---|---|
| 维护者 | 家族里 1–2 位懂技术的人 | 录入数据、跑命令、出成品 | 编辑器 + 命令行 + Git |
| 家族成员 | 10–100 位亲属 | 只读浏览、回忆 | 浏览器 / PDF 阅读器 / 手机 |

三条不可让的原则：**本地优先**（数据不离线，无云端依赖）、**回忆触发器**（成品承载故事，不只是名单）、**专业输出**（成品要经得起看）。

## 2. 数据格式

```
sample-project/
└── family.toml      ← 唯一数据文件（含项目信息）
```

一个人一行，一族一段：

```toml
name = "sample-project"           # 项目名，CLI 标识，缺省回退目录名
title = "样例族谱"      # 封面谱题；缺省回退 name
version = "0.1.0"           # 可选
template = "fused"          # 导出模板：融合版世代名录（旧值 modern / generation 只做兼容读取）

# ══ 第三世 · 守贵 守荣
[[g]]
n = 3                       # 世代号，从 1 起连续
name = "第三世"              # 可选；缺省显示「第N世」
char = "光"                 # 可选；该世字派用字
p = [                       # 人。一人一行
  { id = "3-shougui", name = "守贵", sex = "m", rank = "长子" },
  { id = "3-changshi", name = "常氏", sex = "f" },
  { id = "3-shourong", name = "守荣", sex = "m", rank = "次子", zi = "仲甫" },
]
m = [                       # 婚配：一行一户，第一位丈夫，其余按从右往左（元配、继配…）
  ["3-shougui", "3-changshi", "3-zhaoshi"],
]
c = { "3-shourong" = ["4-jiwen", "4-jiliang"] }   # 子女：父 → 子，次序即排行（右为长）
a = { "2-wenqi" = ["3-shourong"] }                # 出嗣：嗣父 → 嗣子（孩子同时在生父的 c 里）
o = { "14-lianzhen" = "毛门王守义" }             # 外嫁：女儿 → 外族丈夫，不立档
```

### Person 字段（9 个，全部有真实使用）

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 非空、全项目唯一、不复用。**不透明句柄**：`3-shougui` 只是便于人读，程序不得解析其结构 |
| `name` | 是 | 谱面写法：男丁用本名，配氏用「张氏」 |
| `sex` | 是 | `m` / `f` |
| `rank` | 否 | 谱面排行原话：长子、次子、长女。谱上没写就不填 |
| `zi` | 否 | 字 |
| `born` / `died` | 否 | 谱面原话（「明永乐年间」「光緒甲辰」）或年份，一个自由文本，不拆公历三件套 |
| `note` | 否 | 谱上原话里不属于其他字段的部分：住址、身份、乏嗣、女儿出适原文、存疑字 |
| `photo` | 否 | 相对项目根的照片路径 |

### 四张关系表

| 表 | 形态 | 语义 |
|---|---|---|
| `m` | `[[丈夫, 配氏…], …]` | 婚配。配氏次序即元配、继配、侧室。只有一人 = 成过婚但配氏未入册；不出现 = 未娶或未录 |
| `c` | `{ 父 = [子…] }` | 子女挂靠，写在**父辈那一代**。数组次序即排行 |
| `a` | `{ 嗣父 = [嗣子…] }` | 出嗣 / 兼祧。孩子同时出现在生父的 `c` 里，形成「生父 + 嗣父」三方齐；兼祧 = 两条 |
| `o` | `{ 女 = "外族丈夫" }` | 外嫁。外族一方只记名字与出处，不立档、后代不入谱 |

### 不做的

- 没有关系边表、没有单元实体、没有枚举（多配是次序，出嗣是 `a`，外嫁是 `o`）。
- 兄弟姐妹由「同一 `c` 条目」推导，不存。
- 已知缺失**不登记**：字段缺就是缺。谱上确实没有与「还没录」的区分，靠复核流程而不是靠标记。

## 3. 校验（5 条，全部可判）

| # | 规则 | 违反 |
|---|---|---|
| 1 | `id` 非空且全项目唯一；世代号从 1 起连续 | 红 |
| 2 | `m`/`c`/`a`/`o` 引用的 id 都存在 | 红 |
| 3 | `c`/`a` 的子是「父世 + 1」；`m` 的各方同一世 | 红 |
| 4 | 非第一世、非娶入的配氏、非外嫁的女儿，必须有父（出现在某个 `c` 或 `a` 里） | 红 |
| 5 | 一个人只能出现在一户婚配里，多配写同一行 | 红 |

没有「黄」级。缺字段不报：校验只管结构与引用，数据完整性靠复核。

## 4. 链路

```
family.toml ──parseFamily──▶ Family ──validateFamily──▶ 5 条结果
                                    └─templateDataFromFamily──▶ TemplateData ──▶ 成品
```

| 阶段 | 实现 | 行为 |
|---|---|---|
| 装载 | `core/src/family.ts`（`parseFamily` / `writeFamily`） | 形状不对就抛错，不猜 |
| 校验 | `core/src/family.ts`（`validateFamily`） | 5 条规则，返回 `{level, message, id}` |
| 适配 | `src/renderer/family-view.ts` | 把 `m`/`c`/`a`/`o` 翻成渲染层吃的 `spouse` / `parent_child` / `adoption_out`。**每个孩子只出一条亲子边**用于落位（生父优先，无生父用首位嗣父），每位嗣父另出一条出嗣边供页面画虚线 |
| 渲染 | `src/renderer/`（纯 TS 字符串模板） | 纯函数，不读盘 |
| 输出 | `src/core/output.ts` | `HtmlOutputPlugin` 拷贝资产；`PdfOutputPlugin` 起 Node 子进程打印 |

`Generator` / `Project` 仍在，负责把「装载 → 校验 → 渲染 → 写盘」串起来；写盘只发生在插件层。

## 5. 成品契约

| 成品 | 形态 |
|---|---|
| HTML 站点 | `output/index.html` + `output/assets/` + `output/resources/`，`file://` 直接可开，不依赖网络 |
| 交互页（唯一模板） | 融合版世代名录：**一世一行** —— 左列 sticky 世代标签（世号/世名/字辈/人数），右侧本世代全部夫妻合卡单行横排（同父房支仍是轻分组框），溢出交给画布横向滚动 + 世代跳转 + 搜索；卡片双态（详览 222px 四层：标题行 / 1 行生卒 / 全部配偶 / 带排行的全部子女；紧凑 140px 只留姓名·特殊标记·配偶名），顶部一键切换，单世主卡 > 8 默认紧凑；详览卡高由脚本按「内容最费的那张卡」统一写入 `--unit-detail-h`（基准 168px），同形态严格等高且子女栏不截断，备注只在右侧抽屉；画布缩放 40%–150%（工具栏 − / 比例 / + / 总览 + Ctrl(⌘) 滚轮，外层尺寸包装 `自然尺寸 × zoom`，连线锚点除以 zoom 回到未缩放自然坐标）；单击卡片按需画向上完整祖先链与向下直系子女（嗣父/嗣子虚线），紧凑态下聚焦自动展开本人 + 祖先链 + 直系子女、其余降暗；排行只出现在父卡子女栏，本人卡不重复；双击或点「详情」/配偶名开人物抽屉；数据内嵌 `window.familyData` |
| 旧模板名 | `modern` / `generation` 只做兼容：统一输出融合版，`generate -t` 给温和提示 |
| PDF | `output/genealogy.pdf`：A4 打印模板（样式内联、自包含）→ Playwright headless Chromium 打印。封面印谱题、`N 世 · M 人`、生成日期 |

导出站自带静态资产（仓库根 `assets/`：`tokens.css`、`generation.css`、抽屉样式与脚本、Font Awesome），生成期不读仓库其它目录；D3 已随独立世系图模式下线。

## 6. 界面与设计

- 视觉规格唯一真源：[`DESIGN.md`](../DESIGN.md)；token 唯一声明处：`prototypes/shared/tokens.css`。
- **维护台页面是实现，不是原型**：改界面直接改 `packages/web/src/pages/`，不要另开 HTML 原型。`prototypes/` 只留 `style-guide.html`（成品态参照）与 `_template.html`（新屏骨架）。
- 维护台（`packages/web`）：Hono + React SSR，本地端口 3000/3001，读写一律经 core。

### 新增族人（三步向导）

- 入口统一为 `/new`；旧 `/editor` 无 `id` 重定向到 `/new`，`/editor?id=` 只保留编辑资料。
- 第 1 步本人、第 2 步关系都只在浏览器内存维护草稿；关闭/刷新会丢失，页面明确写「确定前不会保存」。
- 第 3 步进入时 `POST /api/persons/draft` 带 `dryRun: true`，服务端在内存构建并返回人物/关系摘要、`errors`（阻断）与 `warnings`（软提醒）；点「确定并保存」再以 `dryRun: false` 调用同一端点，服务端只 `writeFamily` 一次。任何关系不合法则整批失败、文件字节不变。
- **缺父阻断**：主人物第 2 世以上、没有父/母时，`errors` 阻断，dry-run 红色面板列出原因并禁用确定；commit 返回 400 且不写盘。第 1 世豁免；已婚入女性（`sex=f` 且有配偶）豁免。只检查本次新增的人/关系，不因项目原有其它校验错误阻断。
- 关系：配偶/子女可选新建或已有；父母只能选已有；子女支持插入位置；出嫁只出现在「新建女儿」。第 2 步按 kind 自动过滤世代（parent=本人-1，spouse=本人，child=本人+1）；切到「已有」先列前 20 个候选，保留实时搜索。
- 配偶默认新建外姓，默认性别取主人物反向（男→女、女→男）；选已有配偶时 `GET /api/search` 加 `sex` 过滤，只显示异性。
- 成功后跳 `/person/:id?added=1`，人物页顶部提示「已添加。可继续添加配偶/子女」并给快捷弹窗按钮。
- 读页面（列表/详情/世系图/总览/新增页）用 `loadProject({ tolerateErrors: true })`，顶部红条显示错误数；`generate` 仍严格校验。

### 维护台活动日志（本地，append-only）

- **位置**：项目目录（含 `family.toml` 的目录）下 `data/logs/journal-YYYYMMDD.jsonl`，一行一个 JSON 事件。临时/测试项目同样落在其项目目录；运行日志不入库（`data/` 已在 `.gitignore`）。
- **会话**：cookie `gen_session`，请求头 `X-Gen-Session`；客户端缺失时由 `packages/web/src/assets/telemetry.js` 生成，服务端缺失时生成并回写响应头。
- **写入点**：`packages/web/src/routes/api.ts` 的加人、改人、删人、加关系、删关系成功与失败；UI 事件经 `POST /api/telemetry` 批量上报。
- **schema（v1）**：`v,id,ts,session,actor,type,action,route,target,before,after,payload,durationMs,ok,error,requestId`。`type` 为 `mutation|ui|validate|export`；`action` 含 `person.add|person.update|person.delete|relation.add|relation.remove|page.view|form.open|form.submit|form.cancel|search|filter|relation_flow_start|validation_run`。`before`/`after` 只放该人/该关系的字段，不写整份 `family.toml`。
- **隐私边界**：不记照片二进制、不记完整数据文件、不记任何密钥；遥测只收事件名、路由（去掉查询串）、目标 id/name、字段计数、时间戳与会话，不收搜索词等用户输入文本。
- **读取**：`GET /api/journal`（`session/type/action/date/limit/offset`）、`GET /api/journal/sessions`、`GET /api/journal/stats`；页面 `/activity` 展示总览、会话列表、时间线与按会话回放。
- **旁路**：日志写失败只 `console.warn` 后忽略，不改变业务响应状态。

## 7. 命令

| 命令 | 作用 |
|---|---|
| `genealogy init <dir>` | 建项目骨架 |
| `genealogy generation add -g <n> -n <name>` | 加一世 |
| `genealogy validate` | 跑 5 条校验 |
| `genealogy generate -o <dir> [--pdf]` | 出成品（融合版世代名录；`-t` 仅兼容旧值） |
| `genealogy serve` / `dev` | 起维护台 / 静态预览 |
| `genealogy stats` / `id` / `template` | 统计 / ID 工具 / 模板脚手架 |

## 8. 技术栈

Bun（运行时 + 包管理 + 测试）· TypeScript `strict` · cac（CLI 参数）· Ink（终端界面）· Zod（运行时校验）· smol-toml（数据格式）· Hono（本地服务器）· React/JSX + `react-dom/server`（模板）· chokidar（开发热重载）· Playwright（PDF）。

## 9. 失败与边界

- **父链缺失**（当前真实数据）：`sample-project` 有 96 人没有父（第十二至十六世，第十四世 78 人）。原因是转录时「N 子：名字列表」没落进数据；`validate` 报红，`generate` 被拦。这是数据问题，不是校验过严。
- **编辑器写回已接**：加人/改人/删人、加/删关系直接改根 `family.toml`（`family-edit.ts` 纯函数 + `writeFamily()`）。表单字段与 Person 的 9 个字段一一对应，`married_to` 落 `o` 表。整代 TOML 回写端点已删除——单文件下没有「一代一个文件」可覆盖。
- **旧布局仍可读**：目录里有 `genealogy.yaml` + `genNN_*` 而没有 `family.toml` 时，`parseProject` 走旧解析并适配；两边都在时 `family.toml` 优先。转换工具：`bun run packages/core/scripts/to-family.ts <dir> --write`。
- **出嗣链不检测环**：A→B→C→A 的收养环路会产出错误的继承关系；导出页的祖先上溯带 `visited` 防环，不会死循环，但数据本身仍应复核，见 [rejected/2026-07-04-adoption-cycle-detection](../.agents/notes/rejected/2026-07-04-adoption-cycle-detection.md)。
- **PDF 依赖 Node + Chromium**：`PdfOutputPlugin` 直接 `spawn("node", …)`；Bun 下 `chromium.launch()` 会挂起，所以走 Node 子进程。PATH 里没有 node 时 PDF 相关测试会红。
- **多谱同一项目、SQLite 缓存、源图打包导出**：不在范围。
