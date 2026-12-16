# DESIGN.md — 典籍主题 v1（纸 · 墨 · 朱 · 赭）

> 服务对象：**人 + AI**。改界面、改 PDF 版式之前先读本文件；这里只管「长什么样」，
> 数据格式 / 校验 / 生成链路见 [`docs/SPEC.md`](./docs/SPEC.md)。
>
> **正本资产**
> - `assets/css/tokens.css` —— `--sa-*` 唯一声明处（颜色、字栈、间距、圆角、层级）。
> - `assets/css/generation.css` —— HTML 屏显（世代名录）。
> - `assets/css/detail-panel.css` —— 人物详情（桌面抽屉 / 手机 Action Sheet）。
> - `assets/js/app.js` + `src/renderer/person-panel.ts` —— 交互与抽屉脚本（真源在 `.ts`，`bun build` 出 `assets/js/person-panel.js`）。
> - `src/renderer/pdf.ts` —— PDF 书册（内联 `tokens.css`，另加 `--pdf-*` pt 刻度）。

---

## 第一章 三层结构与四条铁律

典籍主题 v1 只有三层，改动只在对应的那一层动手：

| 层 | 位置 | 管什么 |
| :--- | :--- | :--- |
| **① 共享语义底座** | `assets/css/tokens.css` | 纸 / 墨 / 朱 / 赭色板、宋体与无衬线字栈、间距与圆角刻度、层级。HTML 与 PDF **消费同一份**。 |
| **② HTML 屏显** | `generation.css` / `detail-panel.css` / `page.ts` | 书眉、世代轨、夫妻合卡、抽屉与 Action Sheet、聚焦连线。 |
| **③ PDF 书册** | `src/renderer/pdf.ts` | A4/B5 装订版心、封面、世次目录、世次眉栏、房支单栏通栏、页眉页码。 |

**四条铁律**

1. **一屏一任务**：名录页只有一件事——读人。搜索、缩放、密度是同一任务的工具，不是第二个任务。
2. **Token 驱动**：先判语义角色（纸 / 墨 / 朱 / 赭 / 辅助文字），再取 `--sa-*`。不临场调色、不写中间值、不在 `src/` 里声明颜色。
3. **回忆触发器**：版式服务于「一眼看见这一房、这一支、这一代」，不是字段清单。
4. **纸面优先**：任何屏显效果先问「印出来还成立吗」；只靠 hover / 动画才说得清的层次，在书册里等于没有。

---

## 第二章 共享语义底座（`assets/css/tokens.css`）

**色板**（按角色取，不按色相取名）：

| 角色 | Token | 值 | 用法 |
| :--- | :--- | :--- | :--- |
| 宣纸底 | `--sa-bg` | `#f7f3ee` | 页面底；PDF 印刷时覆写为纸白 `#ffffff` |
| 面板白 | `--sa-surface` | `#fffcf8` | 书眉、卡片、抽屉 |
| 细边 | `--sa-border` / `--sa-border-light` / `--sa-border-mid` / `--sa-border-dark` | `#e6ddd0` → `#cbb7a4` | 卡片边、分隔线、徽章淡框 |
| 正文墨 | `--sa-text` | `#3c3740` | 屏显正文 |
| 浓墨 | `--sa-ink` / `--sa-ink-soft` | `#2b2620` / `#4a4038` | 谱题、姓名、封面书框、祖先连线 |
| 辅助 | `--sa-text-secondary` / `--sa-text-muted` / `--sa-text-light` | `#6b5e55` / `#a0938a` / `#b8a99c` | 生卒、字辈、时间戳；`muted` / `light` 只承载装饰与非关键信息 |
| 朱砂 | `--sa-primary` / `--sa-primary-hover` / `--sa-primary-active` | `#8b2500` / `#c63f17` / `#6e1d00` | 印、世次眉栏、嗣徽章、激活态 |
| 印面字 | `--sa-seal-ink` | `#f7efe3` | 朱底白文 |
| 赭石 | `--sa-ochre` / `--sa-ochre-soft` | `#8a5a2b` / `#d9bfa4` | 房支眉题、「适」徽章、后代连线、女性卡顶线 |
| 纸面晕染 | `--sa-wash-warm` / `--sa-wash-ink` / `--sa-wash-ochre` | 3–5% 透明 | 卡片淡底 / 聚焦祖先 / 聚焦后代 |
| 细墨线 | `--sa-hairline` / `--sa-hairline-soft` | 16% / 8% 墨 | 书眉双线、眉栏上线、卡片分割 |
| 状态 | `--sa-success` `#4a8c4a`、`--sa-warning` `#b89a30`、`--sa-danger` `#b83a30` | — | 校验 / 报错**只用这三色**，不得另造红绿金 |

**字栈**：主内容一律 `--sa-font`（宋体族：Noto Serif SC → Source Han Serif SC → Songti SC → SimSun → STSong → Georgia）。界面上真正「行 UI 职责」的小字（搜索框、缩放数字）可用 `--sa-font-ui`。等宽只给代码与路径用。**不联网取字体**，回落本机宋体，保证 `file://` 与离线 PDF 一致。

**标点与徽章语言**（两端同一套写法，改一端必须改另一端）：

| 场景 | 写法 |
| :--- | :--- |
| 世次 | `第 N 世 · 世名`（世名本身已是「第X世」就不重复；PDF 用中文数字，屏显跳转按钮用阿拉伯数字） |
| 字辈 | `字辈 光`（细暖框，赭石字） |
| 排行 | `长子` / `次子` / `长女`（小字标于姓名前，本人卡与父子行同源） |
| 配偶 | `配 王氏` / `又配 李氏` |
| 入继 | 徽章 `嗣`（朱砂细框）；兼祧写 `嗣，兼祧` |
| 出嗣 | 生父名下徽章 `出嗣 X`（赭石细框，带去向） |
| 外嫁 | 徽章 `适 X`（赭石细框 + 淡赭底） |
| 生卒 | `1900 — 1970`；只有生年只写生年（不补「今」）；谱上原话（`明永乐年间`）优先于年份 |
| 引称 | 书名号 `《谱题》`；篇目、字辈、凡例条目用直角括号 `「」` |

**换肤接口**：主题切换只换 `:root` 里的值，不改语义名、不改组件规则。新增视觉值先加 token，再消费；`assets/css/` 下除 `tokens.css` 外**不得声明** `--sa-*`（守卫：`tests/renderer/assets.test.ts`）。

**印刷覆写层**：PDF 只在 `body` 上覆写两件事——纸面纯白（`--sa-bg` / `--sa-surface` → `#ffffff`）与 pt 字号刻度（`--pdf-body` `10pt`、`--pdf-small` `8.5pt`、`--pdf-micro` `7.5pt`、`--pdf-name` `11.5pt`、`--pdf-gen` `12.5pt`）。`--pdf-*` 是**纸面本地刻度，不是主题 token**；颜色一律仍取 `--sa-*`。

---

## 第三章 HTML 屏显规范

### 3.1 书眉（`.app-topbar`）

- 通栏宣纸条，底 `--sa-surface`，下沿 `1px --sa-hairline`，再叠一条 `::after` 更淡的 `--sa-hairline-soft`（机缝双线，不加高度）。
- 左：**朱砂白文方印**「谱」`2.1rem` 见方 + 宋体谱题 `--sa-text-xl` / 700 / `0.08em` + 副题「共 N 位族人 · M 个世代」（`--sa-text-xs`，辅助色）。
- 右：搜索框、缩放条（`−` 比例 `+` 总览，0.4–1.5 步进 0.1，⌘/Ctrl + 滚轮）、密度切换（详览 / 紧凑）。
- 层级：书眉 `--sa-z-topbar` **高于**抽屉 `--sa-z-drawer`——抽屉打开时工具仍可点。

### 3.2 世代名录（`.gen-main`）

- 纵向滚世代，横向滚同一世的卡片带；世代轨 `.gen-rail` 宽 `9.5rem`，`position: sticky; left: 0` 钉在左列（背景不透明，卡片从下面滑过）。
- 世代轨内容：`第 N 世`（朱砂 700）+ 世名 + 字辈细框 + `N 人`。
- 世代跳转 `.generation-jump`：一世一枚按钮（`第 N 世` + 世名 + 字辈 + 人数），当前世高亮 = 朱框 + 淡暖底 + 朱字（三通道）。
- 空 / 加载 / 错误三态：`正在展卷……` / `谱中尚无族人` / 底部错误横幅（图标 + 发生了什么 + 怎么办）。

### 3.3 夫妻合卡与房支

- 一世之内按父系分房（`.sibling-group`），眉题 `某某 房` + 房内条目数；**无父者（始祖、失考）不设眉题，排在该世之首**。
- 卡片是**夫妻合卡**：娶入配氏（有同世丈夫的女性）不单独占格，收进丈夫卡的配偶栏。
- 卡片形态：详览 `222px` 宽、高度按内容自然撑开（地板 `76px`）；紧凑 `140 × 68px`，只留姓名 / 徽章 / 配偶名 / 「系」钮。
- 卡片四层：① 标题行（排行小标、宋体姓名、字、徽章、右上角「系」钮）② 生卒（1 行，超长截断）③ 配偶栏（`--sa-bg` 底 + 上细线，每位配偶可点）④ 子女栏（虚线分隔，`排行 + 名` + `嗣` 小标）。
- 视觉纪律：**无 box-shadow、无上浮位移**；层级靠细边与淡底；性别只用顶边色差（男 `--sa-border-dark` / 女 `--sa-ochre-soft`），不用男蓝女粉。

### 3.4 详情：桌面抽屉 / 手机 Action Sheet

- **桌面**：右侧抽屉 `min(22rem, 100%)`，顶边贴书眉底（`top: var(--sa-topbar-h)`，高度由 `app.js` 量回），滑入 `260ms cubic-bezier(.22, 1, .36, 1)`。
- **手机（≤820px）**：底部 Action Sheet，最大 `78dvh`，顶部 `--sa-radius-sheet` 圆角 + 拖拽指示条，正文独立滚动，底部让开 `env(safe-area-inset-bottom)`，一层暖墨遮罩 `--sa-scrim`，点遮罩即关。
- 开合只动 `transform` / `opacity` / `box-shadow`，`visibility` 负责关死后不可见；`prefers-reduced-motion` 时全降为 0ms。
- 正文：宋体、`--sa-text-lg` 姓名、生卒、照片、亲属行（可点跳转）、备注长文。

### 3.5 交互分工（不要叠同一个手势）

- **单击卡片 = 打开详情**（抽屉 / Sheet）。
- **右上角「系」钮 = 血缘聚焦 / 取消聚焦**：向上溯生父 + 嗣父，向下递归整支后代（含嗣子），画 `--sa-ink-soft`（祖先）与 `--sa-ochre`（后代）细线，出嗣边为虚线；非聚焦卡降为 34% 不透明。
- 聚焦态同时给底部摘要条（`查看详情` / `清除`），抽屉打开时摘要条让位。

### 3.6 断点

| 断点 | 行为 |
| :--- | :--- |
| `≤820px`（与 `app.js` 的 `MOBILE_MAX_WIDTH` 对齐） | 卡片单列竖排、书眉折成两行、搜索框撑满、世代跳转单行横滑、抽屉变底部 Sheet、热区 ≥ `--sa-tap-target` 44px |
| `≥1600px` | 名录画布收口到 `--sa-measure-max`，卡片带不贴着屏幕边缘无限拉长 |

---

## 第四章 PDF 书册规范（`src/renderer/pdf.ts`）

自包含单文件 HTML：`tokens.css` 原文内联进 `<style>`，本地字体由 `PdfOutputPlugin` 转为 `data:` URI 后传入；headless Chromium 打印（`preferCSSPageSize` / `printBackground` / `outline` / `tagged`）。PDF 定位为**纯文字黑白打印友好谱册**（不含照片、封面图与长生平，照片与长生平交由 HTML 交互页呈现），支持 `family.toml` 的 `[pdf]` 配置与 CLI 覆盖（`CLI > family.pdf > 默认值`）。

### 4.1 版心与页眉页码

- 纸张：`A4`（`210mm × 297mm`，`margin: 18mm 16mm 18mm 20mm`，封面高 `256mm`）或 `B5`（`176mm × 250mm`，`margin: 15mm 13mm 15mm 17mm`，封面高 `215mm`）；左/内边距留装订余量。
- 页眉：`@top-left` 暖淡墨 `《谱题》`（`--sa-ochre`）；`@top-right` 名录页写 `族人名录`，卷首页经命名页 `@page front` 写 `世次目录`（`--sa-text-muted`）。
- 页脚：`@bottom-center` `第 X 页 · 共 Y 页`（`counter(page)` / `counter(pages)`）。
- `@page :first` 显式关掉三个 margin box——封面不占眉脚（少关一个就会漏出来）。
- `.front { page: front; }` 把卷首绑定到命名页；`@page front { @top-right { content: "世次目录"; } }` 修掉第 2 页误显「族人名录」。
- Chromium 158 实测支持 `@page` margin box；改版后**必须出图确认**页码真的在纸上。

### 4.2 封面

- 固定纸面高度随纸张变化（A4 `256mm` / B5 `215mm`），**不用 `100vh`**——溢出会多出一张空白页。
- **双线书框**：外框 `1.6pt --sa-ink-soft`，内框 `0.5pt --sa-border-dark`，两层之间 2.6mm 留白，内框里再留 16mm 版心空白。
- 内容自上而下：白底细框方印（默认「谱」，可由 `[pdf] seal` 覆盖；13mm，无实色填充、打印友好）→ 副题（默认 `族谱`，可由 `subtitle` 覆盖，0.6em 字距）→ 宋体谱题 34pt / 0.16em → `N 世 · M 人` → 短双线 → `续修于 YYYY 年 M 月`。
- 封面后 `break-after: page`。

### 4.3 卷首：世次目录 + 凡例

- 卷首独立成页（`page: front; break-after: page`），正文名录 `break-before: page`。
- 世次目录一世一行三列（`1fr 6.5em 4.5em`）：世次（中文数字 `第一世 · 始祖`）· 字辈细框（未定者淡色 `字辈 未定`）· `N 人`；行间细墨线。**整行链接到 `#gen-N`**。
- 凡例 6 条，只写读谱必须知道的事：分栏与房支次序、姓名与字与生卒的位置、配氏随夫与子女只列名、`嗣 / 出嗣 / 适` 的含义、不详从略、**两种人数口径**（世次眉栏含配氏，房支眉题只计立条者）。
- 牌记（`colophon`）：卷末右对齐小字；留空默认 `续修于 YYYY 年 M 月`。

### 4.4 世次眉栏

- 通栏**双细线**：上 `0.7pt --sa-hairline`（暖墨），下 `1pt --sa-primary`（朱砂）。每个 `.gen-section` 带 `id="gen-N"`。
- 左：宋体朱砂 `第 N 世 · 世名`（12.5pt / 0.1em）；中：字辈细框（赭石 7.5pt）；右：该世人数（`--sa-text-secondary`，等宽数字）。
- `break-after: avoid` —— 眉栏绝不留页底孤行；房支 ≤2 的世整栏 `break-inside: avoid`，宁可整栏下移，也不留「眉栏 + 半世」跨页。

### 4.5 房支、条目版式与随夫

- 归组与屏显同源：娶入配氏不立条（随夫）；其余按父系分房，无父组不设眉题置首，其余按父辈在 `family.toml` 里的次序；房内按排行（`birth_order` → 生年 → `id`）。
- 房支眉题：`某某 房`（赭石 8.5pt / 0.12em）+ 房内人数，下压一条 `--sa-hairline-soft`；`break-after: avoid` 与首条同页；父亲在立条人物中时链接到 `#person-{fatherId}`。
- 房内版式：固定单栏通栏（`1fr`），每名立条族人占满 100% 版心宽度（卡片内文字区 `max-width: 144mm` 舒适行宽）；房内卡片 `gap: 3.5pt`，房与房之间 `margin-top: 10pt`。
- 分页控制：小房支（`room.persons.length <= 3`）加 `.room--keep { break-inside: avoid }` 整房保持；大房支允许分页，但 `.room-head` 保持 `break-after: avoid`，单张 `.person` 保持 `break-inside: avoid`，严禁条目腰斩。
- 人物条目：纯白底 + 细框 `0.5pt --sa-border` + `1pt --sa-border-dark` 顶线 + 2px 圆角，**不铺任何背景填充色**（卡片、徽章、封面方印均为透明白底细框）；每个立条条目带 `id="person-{id}"`。**不渲染照片与 `note` 长生平**。
- **配色主题（`[pdf] theme` / `--theme`）**：默认 `classic`（保留朱砂/赭石线条与文字点缀，卡片、徽章、封面方印均为无填充色白底细框）；可选 `print`（纯黑白灰阶打印友好版，无彩色油墨）。
- 条内层级：排行（7.5pt 辅助色）→ 宋体姓名（11.5pt / 700）→ 字 → 徽章（`嗣` / `出嗣 X` / `适 X` 均为白底细框）→ 生卒（右端，等宽数字）→ 配偶行（`配 / 又配`）→ 子女行（`子女` + 排行名 + `出嗣 / 嗣 / 适` 括注）。

### 4.6 PDF 内部跳转与纸面刻度

- 跳转链接统一 `.pdf-link { color: inherit; text-decoration: none; border-bottom: none; }`（零颜色变化、零下划线、零点线）。
- 链接四类：子女姓名（立条者，男女均含）→ `#person-{childId}`；房支眉题 → `#person-{fatherId}`；出嗣小标（`出嗣 某某`）→ `#person-{adoptiveFatherId}`；卷首目录行 → `#gen-N`。未立条者保持纯文本，不输出失效锚点。
- 字体：`[pdf] font` / `font_bold`（或 CLI `--font`）经 `data:` URI 注入 `@font-face`（家族 `GenealogyPdfCustom`，普通 400 / 粗体 700），`body` 字栈为 `"GenealogyPdfCustom", var(--sa-font)`。

| 用途 | 值 |
| :--- | :--- |
| 字号档位 `standard` | `--pdf-body` `10pt` / `--pdf-small` `8.5pt` / `--pdf-micro` `7.5pt` / `--pdf-name` `11.5pt` / `--pdf-gen` `12.5pt` |
| 长辈大字 `large` | `11.5pt` / `9.5pt` / `8.5pt` / `13pt` / `14pt` |
| 卷题 / 谱题 | `16–17pt` / `34pt` |
| 卡片内边距 / 栏距 | `3.5pt 5pt 4pt` / 房内 `3.5pt`、房间 `10pt` |

---

## 第五章 核心组件 HTML ↔ PDF 对照

| 组件 | HTML 屏显 | PDF 书册 |
| :--- | :--- | :--- |
| 谱印 | `2.1rem` 朱底白文「谱」+ inset 纸白边 | `13mm` 同款印法，置于封面中轴 |
| 谱题 | 书眉内 `1.5rem` 宋体 | 封面 `34pt`，另在 `@top-left` 以 `《谱题》` 复现 |
| 世次标题 | 世代轨（sticky 左列）+ 跳转按钮 | 通栏双细线眉栏，右端人数 |
| 世次人数 | 跳转按钮内 `N 人`（谱上总人数） | 眉栏右端 `N 人`（同上口径） |
| 房支眉题 | `某某 房` + 条目数（组框 + 浅底） | `某某 房` + 条目数（赭石小字 + 细墨下划线） |
| 人物条目 | 夫妻合卡：四层、可点、详览 / 紧凑双态 | 细墨框条目：排行 / 姓名 / 字 / 徽章 / 生卒 / 配偶 / 子女 |
| 配氏 | 配偶栏，每位可点开详情 | `配 王氏`、`又配 李氏` 同条紧随 |
| 子女 | 子女栏，`排行 + 名` + `嗣` 小标 | 子女行，`排行 + 名` + `（出嗣 X）/（嗣）/（适 X）` |
| 生卒 | `1900 — 1970`；只有生年只写生年（不补「今」） | `1900 — 1970`；只有生年只写生年（同一口径，不补「今」） |
| 出嗣 / 入继 | 徽章 `嗣`（去向在 `title`） | 生父房 `出嗣 X`；嗣父房 `嗣`（兼祧 `嗣 · 兼祧`） |
| 外嫁 | 徽章 `适 X` | 徽章 `适 X` |
| 分页 | 纵向滚世代，画布横滚 | A4 版心：封面 / 卷首 / 名录各起新页，条目与眉栏不拆 |
| 交互 | 单击开详情、「系」聚焦、缩放、搜索 | 无 UI 交互，只有页眉页码与 PDF 内部跳转链接 |

---

## 第六章 通用纪律

- **四态完备**：空 / 加载 / 错误 / 极端数据（一世几十人、名字超长、生卒全缺）都要有样子。
- **状态双通道**：状态不能只靠颜色——通配「底色 + 字重 + 朱字」或「图标 + 文字」。
- **焦点可见**：所有可交互元素 2px `--sa-focus-ring` 焦点环；禁止 `outline: none` 裸用而不给替代。
- **对比度**：正文 ≥ 4.5:1；`--sa-text-muted` / `--sa-text-light` 只承载装饰与非关键信息，承载信息最低用 `--sa-text-secondary`。
- **动效**：状态 150ms / 弹出 200ms / 抽屉 260ms / Sheet 与整屏 300ms，统一 `ease-out` 或 `cubic-bezier(.22,1,.36,1)`；禁止 spring / 缩放弹跳；`prefers-reduced-motion` 降为 0ms。
- **文案**：按钮 = 动作 + 对象（`收录族人`）；报错 = 发生了什么 + 怎么办；成功只说变化（`谱牒已导出`）。文言适度，清楚优先。
- **禁魔法值**：颜色、间距、圆角、字号一律取 token 或已有刻度；PDF 的 pt 刻度只能来自 `--pdf-*`。

---

## 第七章 变更流程与守卫

| 要改什么 | 改哪里 | 顺带确认 |
| :--- | :--- | :--- |
| 颜色 / 字栈 / 间距 / 圆角 | 只改 `assets/css/tokens.css` | HTML 与 PDF 同时生效；`tests/renderer/assets.test.ts` |
| 屏显版式 | `assets/css/generation.css`、`detail-panel.css`、`src/renderer/page.ts` | 820px 与 1600px 两档实测 |
| 抽屉脚本 | `src/renderer/person-panel.ts` → `bun build` 出 `assets/js/person-panel.js` | 逐字节比对测试（`person-panel.test.ts`） |
| 书册版式 / 字号 | `src/renderer/pdf.ts`（`STYLES` 与 `--pdf-*`） | `tests/renderer/pdf.test.ts`；**出图看页码与分页** |
| 数据字段 / 校验 / 链路 | 不在这里 | 见 `docs/SPEC.md` |

**出图验收**：`bun test` + `bunx tsc --noEmit` 全绿之后，用 `fixtures/sample-project` 打印一版 PDF，逐页看四件事——页码是否真的渲染、眉栏有没有落在页底、条目有没有被腰斩、封面有没有多出空白页。
