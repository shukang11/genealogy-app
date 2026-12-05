# DESIGN.md — 产品设计规范（样例 · 古典简约风）

> 服务对象：**人 + AI**。写界面 / 改界面时，AI 先读本文件再动手；本文件是界面设计决策的单一事实源。
> 相关资产：`prototypes/shared/tokens.css`（视觉变量，`--sa-*` 唯一声明处）、`prototypes/_template.html`（新屏骨架）、`prototypes/style-guide.html`（组件参照页）。
> 本项目有 UI（桌面端维护台 + 原型），本文件**保留**；仅纯服务 / CLI / 库项目可删除本文件（可选资产，`verify` 不要求它存在）。

**来源与维护**：本文件由 spec-anchor 设计系统元模板（0.6.3）定制而来，内容源自原型期沉淀的 `prototypes/design.md`（已并入本文件，原文件删除），原型专属约束见本文件末「原型创作约束」一节。改视觉规则时：先改本文件 → 同步 `prototypes/shared/tokens.css` → 再落页面/原型；**拒绝在页面里新造魔法值**。

---

## 第一章 设计原则（不可违背）

### 1.1 产品定位

桌面端族谱工具，包含族人数据维护台（维护者 Hammer User 使用）与谱牒导出产物（给家族成员 Nail User 查看）。数据输入用结构化的 TOML，界面负责呈现与回忆触发——不只是数据展示，更是触发家族回忆的媒介。

### 1.2 整体氛围

**古籍书册气质，数字工具体验。** 不复制古籍的斑驳与繁复，而是提取其「克制、温暖、有序」的视觉秩序，用于现代 Web 界面。关键词：`安静` `温润` `可读` `谦逊`。

### 1.3 四条铁律

1. **一屏一个主任务**；主操作按钮唯一且显眼。
2. **四态完备**：每个界面都要设计 **空 / 加载 / 错误 / 极端数据**，不要只画「正常态」。
3. **Token 驱动**：先判语义角色，再取 token 值；不临场调色、不临场选字号、不写中间值。
4. **克制动效**：能不动就不动；动画只交代「从哪来、到哪去」，不为华丽而动。

---

## 第二章 通用执行规则（产品无关，写界面时遵循）

- **状态表达**：状态变化不能只靠颜色，须搭配图标或文字（禁用、校验失败、行选中）。active 导航 = 底色 + 字重 600 + 朱红字（三通道）；校验失败 = 实心图标 + 文字说明；世代串接 active = 底色 + 描边 + 字重。只以颜色区分状态视为违规。
- **焦点与键盘**：所有可交互元素有可见焦点指示，统一为 2px `--sa-focus-ring` 环；禁止 `outline: none` 裸用而不给替代。Tab 顺序合理，主操作可回车触发。
- **文案**：按钮 = 动作 + 对象（「收录族人」而非「收录」）；报错 = 发生了什么 + 接下来怎么办；完成提示只报变化（「谱牒已导出」，不写「成功」）。
- **动效**：状态变化 ~150ms、弹出层 ~200ms、模态 ~300ms；统一 `ease-out`；**禁止** spring/overshoot、禁止缩放弹跳；`prefers-reduced-motion` 时降为 0ms 或仅 opacity 微淡入。
- **无障碍**：正文与背景对比度 ≥ 4.5:1（WCAG AA），图标 / 大号文字 ≥ 3:1；触控热区 ≥ `--sa-tap-target`（44px，移动端）；淡化色（`--sa-text-muted` / `--sa-icon`）只能用于装饰与次级非关键信息。
- **Token 纪律**：颜色、间距、圆角、字号、时长一律取自 `prototypes/shared/tokens.css` 的变量（`--sa-*`），不新造内联魔法数值；禁用中间值（如 20px、28px）。

---

## 第三章 视觉 Token（语义角色 → 具体值）

> 视觉变量一律在 `prototypes/shared/tokens.css` 的 `:root` 声明 —— 这是**唯一的声明处**：维护台经 `/assets/tokens.css` 消费同一份，`packages/web/src/assets/shared.css` 不再声明 token（守卫：`packages/web/__tests__/tokens.test.ts`）。下表是语义说明，不新造魔法值。

### 3.1 颜色

**主调 / 辅调**

| Token | 色值 | 语义 |
|-------|------|------|
| `--sa-bg` | `#f7f3ee` | 页面背景，仿宣纸米白 |
| `--sa-surface` | `#fffcf8` | 卡片/面板背景，略浅于底色以分层次 |
| `--sa-surface-hover` | `#efe8df` | 面板 hover 底（侧栏项、可点面板） |
| `--sa-border` | `#e6ddd0` | 边框/分割线，暖灰不抢眼 |
| `--sa-border-light` | `#f0e6d8` | 浅暖灰底：选中态底、图标底框、禁用底 |
| `--sa-border-mid` | `#d6c9bc` | 中灰：箭头、淡化线、**禁用文字**（`--sa-disabled-text`） |
| `--sa-border-dark` | `#cbb7a4` | hover 加深的边框 |
| `--sa-primary` | `#8b2500` | 强调色：数字、激活状态、印章效果，少量使用 |
| `--sa-primary-hover` | `#c63f17` | 淡朱：朱红元素的悬停 |
| `--sa-primary-contrast` | `#fffcf8` | 朱红底上的文字色 |
| `--sa-primary-active` | `#6e1d00` | 深朱：朱红元素的按下瞬间 |
| `--sa-text` | `#3c3740` | 主文字（暖黑而非纯黑） |
| `--sa-text-secondary` | `#6b5e55` | 辅助文字 |
| `--sa-text-muted` | `#a0938a` | 淡化文字（**仅装饰性使用**，见第六章） |
| `--sa-text-light` | `#b8a99c` | 淡化文字（时间戳/次要标注）；与 `--sa-icon` 同值、不同角色 |
| `--sa-icon` | `#b8a99c` | 淡化图标，不与人争（仅装饰，不承载关键信息） |
| `--sa-disabled-bg` | `#f0e6d8` | 禁用底 |
| `--sa-focus-ring` | `rgba(139,37,0,0.12)` | 焦点环（2px） |

**状态色（pass / warn / error）**——校验与状态信息一律用这三色，**禁止再写其他红绿金色值**：

| 状态 | 色值 | Token | 用途 |
|------|------|-------|------|
| 通过 | `#4a8c4a` | `--sa-success` | 徽标、校验通过 |
| 警告 | `#b89a30` | `--sa-warning` | 部分通过、需关注 |
| 错误 | `#b83a30` | `--sa-danger` | 错误、危险、失败（统一暖调红，旧 `#b91c1c` 已弃用） |

三态成组的浅底/边框/文字按 `*-soft` / `*-border` / `*-text` 后缀取（如 `--sa-danger-soft` `#fdf0ee`、`--sa-danger-border` `#dcc0bc`、`--sa-danger-text` `#8b5a50`），错误横幅组件见 4.3。

**数据分类色（图表专用）**——仅用于世系图/示意图/性别标识等**数据分类**，不得用于 UI 状态语义：

| Token | 色值 | 用途 |
|-------|------|------|
| `--sa-chart-male` / `--sa-chart-male-deep` | `#d0dae8` / `#a0b4cc` | 世系图 · 男 |
| `--sa-chart-female` / `--sa-chart-female-deep` | `#f0d8da` / `#d4a0a6` | 世系图 · 女 |
| `--sa-gender-male` / `--sa-gender-female` | `#3c6b8a` / `#b85a6a` | 性别标识（表格文字） |

> 装饰性插画（如 person-detail 的山丘背景）与打印页 `pdf-book.html` 允许独立配色，但不得冒充 UI 状态色。

**状态语义映射**——交互状态不靠临时调色，一律按固定映射取 token：

| 状态 | 背景类取 | 边框/文字类取 |
|------|---------|--------------|
| 默认 | `--sa-surface` 或透明 | `--sa-border` |
| hover | `--sa-surface-hover`（朱红元素取 `--sa-primary-hover`） | 边框取 `--sa-border-dark` |
| 按下 (active) | 朱红元素取 `--sa-primary-active`；普通元素加深一档 | 对应加深 |
| 禁用 | `--sa-disabled-bg` | 文字/图标取 `--sa-disabled-text`，交互失效 |
| 焦点 | 不改变背景 | 1px `--sa-primary` 边框 + 2px `--sa-focus-ring` 环 |

### 3.2 字体（角色化）

```css
font-family: var(--sa-font);  /* "Noto Serif SC", "Source Han Serif SC",
                                 "Songti SC", "SimSun", "STSong", Georgia, serif */
```

角色 Token（**先判角色，再取样式**）：

| 角色 | 场景 | 字体 | 字重 | 字号 | 行高 | 字距 |
|------|------|------|------|------|------|------|
| 页面标题 h1 | 各页主标题 | serif | 700 | 1.5rem | 1.4 | 0.02em |
| 区块标题 h2 | 卡片/区块标题 | serif | 700 | 1.15rem | 1.4 | 0.02em |
| 统计数字 | stat-number | serif | 700 | 1.75rem | 1.3 | 0（`tnum` 等宽） |
| 正文 copy | 正文、列表行 | serif | 400 | `--sa-text-base` 0.875rem，或 `--sa-text-body` 1rem | 1.75 | 0 |
| 辅助文字 | 说明、时间戳 | serif | 400 | `--sa-text-sm` 0.75rem | 1.6 | 0.01em |
| 极小标签 | 角标、徽标 | serif | 400 | `--sa-text-xs` 0.65rem | 1.5 | 0.05em |
| 按钮 button | `.sa-btn` | **sans**（`--sa-font-ui`） | 500 | 0.875rem | 1.4 | 0.01em |

- 主内容必须 serif；排版细节（侧栏小字标签、按钮）可用无衬线（`--sa-font-ui`）。
- 等宽（`--sa-font-mono`）只用于代码、路径、文件树这类需要字符对齐的内容，不给中文正文用。
- 标题行高取紧（1.4），正文行高取松（1.75）——松紧对比本身是层级的一部分。
- 标题字距略松（0.02em），有「印出来」的书卷气；正文不放字距。
- 不从网络加载字体。字栈回落到本机宋体（仓库不打包字库文件）；Font Awesome 字库在 `prototypes/shared/assets/vendor/fontawesome/`。兼容 `file://` 离线打开。

### 3.3 间距（有限档位制造节奏）

**阶梯 Token**：

| 间距 | rem | 典型用途 |
|------|-----|---------|
| `--sa-space-4xs` | 0.25rem | 极小间隙 |
| `--sa-space-2xs` | 0.4rem | generation 方块间距 |
| `--sa-space-xs` | 0.5rem | 图标与文字间距 |
| `--sa-space-sm` | 0.75rem | 侧栏导航项 padding |
| `--sa-space-md` | 1rem | 卡片间距、网格 gap |
| `--sa-space-lg` | 1.25rem | 卡片内 padding |
| `--sa-space-xl` | 2rem | 大区块间距 |
| `--sa-space-2xl` | 2.5rem | 主内容区 padding |

**节奏规则**（先判层级，再取值）：

| 层级 | 取值 | 用途 |
|------|------|------|
| **组内** | `4xs`–`xs`（4–8px） | 同一组件内部的元素：图标与文字、标签与输入框 |
| **组间** | `sm`–`md`（12–16px） | 按钮组、列表行、卡片网格 gap |
| **板块间** | `lg`–`xl`（20–32px） | 页面内卡片与卡片、分节之间（默认 2rem） |
| **页面留白** | `xl`–`2xl`（32–40px） | 主内容区 padding（`.sa-main`） |

判定顺序：先问「这是组内、组间还是板块间」，再选该层级的值；拿不准时选小一号。组内宁紧勿松，板块间宁松勿紧——节奏的一致性比精确值更重要。

### 3.4 圆角 / 投影 / 动效时长

- **圆角**：微圆角，非大弧——`--sa-radius-sm` 4px（世代串接条）、`--sa-radius` 6px（卡片/按钮/输入框默认）、`--sa-radius-lg` 10px（浮层/模态）。
- **投影**：页面内元素 **无 box-shadow**，只有边框线，hover 时加深边框色（`--sa-border-dark`）。**浮层例外**：模态框、灯箱、上传浮层等悬浮层允许投影，但用暖黑 `rgba(60, 55, 64, 0.14–0.4)`，**禁止纯黑 `rgba(0,0,0,…)`**。
- **动效时长**：状态变化 150ms / 弹出层 200ms / 模态与整屏 300ms；曲线统一 `ease-out`。出现/消失用 `opacity` ± 6–8px 微位移，不用 `scale`/`blur`。
- **动效纪律**：先做无动效版本确认交互正确，再决定是否加；每屏动效不超过必需品。

---

## 第四章 组件与状态映射

### 4.1 组件状态总表

> 每个可交互组件按此表实现四态 + 焦点。与 3.1 状态语义一致。

| 组件 | 默认 | hover | 按下 (active) | 禁用 | 焦点 |
|------|------|-------|--------------|------|------|
| 主按钮 `--primary` | 朱红底 | 淡朱 | 深朱 | 灰底灰字 | 焦点环 |
| 次按钮 `.sa-btn` | 面板白底+边框 | 浅暖灰底+深灰边 | 略深一档 | 灰底灰字 | 焦点环 |
| Ghost `.sa-btn--ghost` | 透明 | 浅暖灰底 | 朱红字 | 灰字 | 焦点环 |
| 导航项 `.sa-nav-item` | 透明 | `--sa-surface-hover` | 底色+朱红字+字重 600 | 不适用 | 焦点环 |
| 卡片 `.sa-card` | surface+边框 | 边框加深 | 不适用 | 不适用 | 不适用 |
| 输入框 `.sa-field` | surface+边框 | 边框加深 | 不适用（用 focus） | 灰底 | 朱红边框+焦点环 |
| 链接/图标 | 辅助文字色 | 主文字色 | 主文字色 | 淡化 | 焦点环 |

### 4.2 徽标与报错横幅

- 状态徽标直接用 `prototypes/shared/tokens.css` 的 `.sa-badge` + 变体：`.sa-badge--success` / `--warning` / `--danger`（xs 字号、600 字重、token 浅底浅边）。
- 报错横幅用 `.sa-error-banner`：图标 + 标题（发生了什么）+ 说明（怎么办），文案遵守第五章规则：

```html
<div class="sa-error-banner">
  <i class="fa-solid fa-circle-exclamation"></i>
  <div>
    <h4>第 3 代条目「张××」缺生辰，无法编入谱书</h4>
    <p>请在编辑页补全后重新校验。</p>
  </div>
</div>
```

### 4.3 典型组件

- **卡片**：用 `.sa-card`（底 `--sa-surface`、边 `1px solid var(--sa-border)`、圆角 `--sa-radius`、内边距 `--sa-space-lg`）。无 box-shadow（浮层例外见 3.4）。数据卡片（stat-card）：数字用 `--sa-primary` + `font-feature-settings: "tnum"`。
- **侧栏导航**：宽 220px，`--sa-surface` 底 + 右侧 `--sa-border` 边线。导航项 `padding: 0.5rem 0.75rem`，icon 用 FA Regular 淡化色（`--sa-icon`）；active = `--sa-border-light` 底 + `--sa-primary` 色 + 字重 600。
- **世代串接条**：`.gen-block` 内边距 `--sa-space-4xs` `--sa-space-sm`、`--sa-surface` 底、`--sa-radius-sm`、字号 `--sa-text-sm`；`.gen-block.active` = `--sa-border-light` 底 + `--sa-border-mid` 边 + 字重 600；箭头用 `--sa-border-mid`。
- **活动列表**：每行一条，左侧 6px 圆点，右侧时间戳；分割线 `border-bottom: 1px solid var(--sa-border-light)`。

### 4.4 图标规则

- Font Awesome 6 Free，本地加载：`shared/assets/vendor/fontawesome/css/all.min.css`（维护台为 `/assets/vendor/fontawesome/css/all.min.css`）。离线可用，兼容 `file://`。
- 侧栏与操作卡片的装饰图标用 `fa-regular`（空心），统一淡化色（`--sa-icon`）；操作卡片图标置于 `--sa-border-light` 浅底框中。
- **避免用 solid 实心图标**（太跳），除非是状态指示（校验通过/失败等），或免费 regular 子集没有该字形。
- 侧栏字形（与维护台侧栏同一套；无空心字形的保留 solid）：总览 `fa-regular fa-compass`、世代管理 `fa-regular fa-object-group`、族人 `fa-regular fa-address-book`、世系图 `fa-solid fa-sitemap`、校验 `fa-regular fa-circle-check`、生成输出 `fa-regular fa-file-lines`、设置 `fa-solid fa-gear`、关于 `fa-regular fa-circle-question`、品牌 `fa-regular fa-pen-to-square`。
- 图标尺寸：侧栏 `--sa-text-sm`（0.75rem），操作卡片 `--sa-text-body`（1rem）。

---

## 第五章 文案

### 5.1 语言风格

- 项目名称：**样例**（或接续原名，取决于用户）。
- 界面文字：文言适度，但不过度——正文用现代汉语，标题/品牌文字可略文雅。
- 示例：`续修于丙午年` 而非 `2026 Edition`，`收录族人` 而非 `Total Persons`；侧栏副标题统一为 `续修于丙午年`。

### 5.2 功能文案（结构化规则）

> 语言风格管「雅」，本节管「清楚」。优先级是**清楚 > 文雅**；错误信息宁可现代直白，不可为文雅牺牲信息量。

1. **按钮 = 动作 + 对象**：✓ `收录族人` `导出谱牒` `删除某氏成员`；✗ `删除` `确定` `提交`。
2. **报错 = 先发生了什么 + 再怎么办**：模板 `<对象> <问题>（<原因>）。请<下一步>。` ✓ `打包文件超出大小限制（当前 12MB / 上限 10MB）。请压缩图片或调整上限后重试。` ✗ `操作失败，请稍后重试。`
3. **成功提示 = 只说发生的变化**：✓ `谱牒已导出` `族人已收录`；✗ `导出成功` `添加成功`。

---

## 第六章 无障碍（三条硬规则）

1. **对比度**：正文 ≥ 4.5:1（WCAG AA），图标/大号文字 ≥ 3:1。淡化色（`--sa-text-muted` `#a0938a`、`--sa-icon` `#b8a99c`）只能用于装饰与次级非关键信息；凡承载信息的文字（时间戳、标签、注释）须实测达标，不足则升一档（如用 `--sa-text-secondary`）。
2. **状态双通道**：状态变化不能只靠颜色传达。active 导航 = 底色 + 字重 600 + 朱红字；校验失败 = 实心图标 + 文字说明；世代串接 active = 底色 + 描边 + 字重。只以颜色区分的状态视为违规。
3. **焦点可见**：所有可交互元素（按钮、链接、导航项、表单控件）必须有可见焦点指示，统一为 2px `--sa-focus-ring` 环；禁止 `outline: none` 裸用而不给替代。

---

## 第七章 主题映射

- **浅色主题（当前唯一）**：所有页面 `<head>` 必须包含 `<meta name="color-scheme" content="light" />`，且 `prototypes/shared/tokens.css` 的 `:root` 声明 `color-scheme: light`。用途：阻止浏览器「自动深色模式」（Auto Dark）把宣纸浅底整页反相（表现：背景变深灰、文字反白、页面模糊）。
- **暗色主题路线图（「烛光夜读」）**：不新增命名，所有 token 保持语义命名（`--sa-bg` 而非「宣纸白」），切换主题只换值、不换语义。**当前阶段不实现暗色**，但写代码时禁止把色值当常量散落各处。
- **color-scheme 切换**：若未来实现暗色主题，改为按主题切换该声明。

---

## 第八章 响应式

| 断点 | 行为 |
|------|------|
| ≤720px | 侧栏隐藏，顶部显示汉堡菜单按钮（`☰`）和项目名称；点击展开侧栏浮层 |
| 三列网格 | 统计和操作卡片网格塌缩为单列 |

- **豁免**：`pdf-book.html`（书册打印预览，用 `@media print`）与 `init.html`（全屏引导页，480px 断点）不要求 `mobile-header` 结构。
- 窄屏导航示意图与 `class="mobile-header"` 结构约定见本文件「原型创作约束」。

---

## 原型创作约束

> 本节原为 `prototypes/_design.md`，已并入本文件：设计约束只有一个家。完整视觉规范仍是本文件的对应章节；本节只保留原型页面的创作约束。

### 资源与骨架

- 视觉变量：**`prototypes/shared/tokens.css`**（`--sa-*` 变量与 `.sa-*` 类）。页面按相对路径引用（`shared/tokens.css`，子目录页面用 `../shared/tokens.css`）；禁止 `/shared/`、`/content/prototypes/` 这类绝对路径 —— `file://` 裸开（双击）会失败。
- 页面骨架：**`prototypes/_template.html`**（复制后改标题与正文）。
- 组件参照：**`prototypes/style-guide.html`**（token、按钮、卡片、图表等成品态样式的唯一参照页）。
- 维护台的页面是**实现**，不是原型：改界面直接改 `packages/web/src/pages/`，不要再开第二份 HTML 原型。
- 共享静态资源集中在 **`prototypes/shared/`**（脚本、字体、图标、图片）；不引入 bundler 与 npm，不依赖 CDN（离线裸开会静默变形）。
- 至少两页需要同一段行为才抽到 `shared/`；只有一页用就写在该页 `<script>`。

### 魔法值与版本号（判据）

- **什么算魔法值**：页面 `<style>` 或内联 `style=` 里出现的颜色、字号、间距、圆角、时长字面量（如 `margin-top:1.25rem`、`#fff`、`999px`、`0.4s`）——取 `--sa-*` 变量或已有 `.sa-*` 类。豁免与本文件一致：`pdf-book.html` 的打印版式、装饰性插画配色。
- **存量与增量分层**：13 屏里已有存量魔法值，**尚未逐屏清洗**；新增或改动的屏必须达标，存量按「改动时顺手清」处理。
- **版本号是示意值**：原型页里的 `v0.1.0` 一类只表示界面长什么样，**不是**版本来源 —— 工具版本的单源是 root `package.json`，维护台从 `@genealogy/core` 的 `TOOL_VERSION` 读。

### 通用原则

- 一屏一个主任务；主操作按钮唯一且显眼。
- 每个界面都要设计四种状态：**空 / 加载 / 错误 / 极端数据**，不要只画「正常态」。
- 文案用产品语言（第五章），不用占位乱码；金额、时间、单位遵循产品约定。
- 颜色、间距、圆角、字号、时长一律取自 `shared/tokens.css` 的变量（`--sa-*`）与类（`.sa-*`），不新造内联魔法数值；禁止中间值（如 20px、28px）。
- 可访问性：正文对比度 ≥ 4.5:1；可点击元素有清晰焦点态 + 足够热区；表单控件配 `label`。

### 桌面 Web（本项目为桌面端产品）

- 侧栏（220px）+ 主内容区的基础布局；主内容区限制最大宽度（约 960px）以保证可读性。
- 键盘可达：Tab 顺序合理，主操作可回车触发。
- 悬停态与点击态区分（四态见 4.1 组件状态总表）；密集列表提供分隔与对齐。
- 无 `box-shadow`，用边框线区分层次；hover 时可加深边框色（浮层例外见 3.4）。

### 移动端适配

- ≤720px 时侧栏隐藏，顶部显示汉堡菜单按钮（`☰`）和项目名称；点击展开侧栏浮层。
- 三列网格 → 单列坍缩。
- 每个页面在底部预留 `class="mobile-header"` 的结构标记，原型阶段用 CSS `display` 控制即可，不需要实现交互逻辑：

```html
<header class="mobile-header" style="display:none;">
  <button id="menu-toggle" aria-label="展开导航">☰</button>
  <span>样例</span>
</header>
<aside class="sidebar-overlay" style="display:none;"><!-- 与桌面端侧栏一致的内容 --></aside>
```

- **豁免**：`pdf-book.html`（书册打印预览，用 `@media print`）与 `init.html`（全屏引导页，480px 断点）不要求 `mobile-header` 结构。

### Screen 思考模板（动手前先回答）

复制到你的规格或改动说明里逐条回答：

- **目标**：这个屏帮用户完成什么？成功的样子是什么？
- **用户 / 入口**：谁来、从哪来、带着什么上下文？
- **主要状态**：空 / 加载 / 错误 / 极端数据分别长什么样？
- **关键交互**：主操作是什么？有哪些次操作与危险操作？
- **对应规格**：本屏实现哪一节规格？（在 `_template.html` 顶部按注释声明）
- **超出范围**：本屏明确*不*做什么？