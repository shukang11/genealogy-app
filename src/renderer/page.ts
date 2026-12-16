/**
 * 导出页骨架：融合版世代名录的唯一页壳（顶栏、世代跳转、名录容器、聚焦条、抽屉）。
 *
 * DOM 结构与 class / id 是 `assets/js/app.js` 与 `assets/css/generation.css` 的契约，
 * 改这里要同时确认脚本的选择器与样式。模板只此一套，不再按 modern / generation 分叉。
 */
import type { FamilyView, ViewGeneration } from "./family-view";

/** 页面共用的 HTML 转义。所有插进标记的文本都过这里。 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type PageOptions = {
  /** `<title>` 文本（模板已带后缀）。 */
  docTitle: string;
  /** 顶栏谱题。 */
  heading: string;
  view: FamilyView;
  /** `<main>` 内部的页面主体。 */
  content: string;
};

const BASE_STYLES = ["./assets/css/tokens.css", "./assets/css/detail-panel.css", "./assets/css/generation.css"];

/** 页面脚本：先抽屉、后名录交互。`app.js` 依赖 `PersonPanel` 已挂载。 */
const SCRIPTS = ["./assets/js/person-panel.js", "./assets/js/app.js"];

/** 谱题：`title` 优先，缺省回退项目名。 */
export const projectTitle = (view: FamilyView): string => view.project.title || view.project.name;

/** 世代标题：名字本身已是「第X世」就单独用，否则「第 X 世 · 名字」。 */
export function generationTitle(gen: ViewGeneration): string {
  const name = (gen.name ?? "").trim();
  if (!name) return `第${gen.number}世`;
  return /^第.+世$/.test(name) ? name : `第${gen.number}世 · ${name}`;
}

/** 缩放控件：− 比例（点击重置 100%）+ 总览。id 是 `assets/js/app.js` 的绑定点，改名要同步脚本。 */
export function renderZoomControls(): string {
  return `          <div id="zoom-controls" class="zoom-controls" role="group" aria-label="画布缩放">
            <button type="button" id="zoom-out" class="zoom-btn" aria-label="缩小" title="缩小">−</button>
            <button type="button" id="zoom-reset" class="zoom-reset" aria-label="当前缩放 100%，点击重置为 100%" title="当前缩放 100%，点击重置为 100%">100%</button>
            <button type="button" id="zoom-in" class="zoom-btn" aria-label="放大" title="放大">+</button>
            <button type="button" id="zoom-fit" class="zoom-fit" aria-label="总览：缩放到适合当前视口宽度" title="总览：缩放到适合当前视口宽度">总览</button>
          </div>`;
}

/** 页面脚标：朱砂方印做 favicon，内联 data-URI，避免浏览器去请求不存在的 favicon.ico（404）。 */
const FAVICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>` +
      `<rect width='32' height='32' rx='2' fill='#8b2500'/>` +
      `<rect x='2.5' y='2.5' width='27' height='27' fill='none' stroke='#f7efe3' stroke-width='1.4'/>` +
      `<text x='16' y='24' font-size='20' text-anchor='middle' fill='#f7efe3' ` +
      `font-family='Songti SC, Noto Serif SC, serif'>谱</text></svg>`,
  );

/** 顶栏：朱印 + 谱题 + 规模 + 搜索框 + 缩放 + 卡片密度切换。 */
export function renderTopBar(view: FamilyView, options: { heading: string }): string {
  return `      <header class="app-topbar">
        <div class="top-bar-title">
          <span class="brand-seal" aria-hidden="true">谱</span>
          <span class="brand-text">
            <h1 class="app-title">${escapeHtml(options.heading)}</h1>
            <p class="app-subtitle">
              共 ${view.totalPersons} 位族人 · ${view.totalGenerations} 个世代
            </p>
          </span>
        </div>

        <div class="top-bar-tools">
          <div class="search-wrap">
            <i class="fas fa-search search-icon"></i>
            <input
              type="search"
              id="search-input"
              placeholder="搜索姓名 / 字 / 配偶..."
              autocomplete="off"
              class="search-input"
            />
          </div>
${renderZoomControls()}
          <button
            type="button"
            id="density-toggle"
            class="density-toggle"
            aria-pressed="false"
            title="当前详览：点击切换为紧凑"
          >
            <i class="fas fa-table-cells-large density-toggle-icon" aria-hidden="true"></i>
            <span class="density-toggle-label">详览</span>
          </button>
        </div>
      </header>`;
}

/** 世代快速跳转：一世一枚按钮，点击滚到该世标题。 */
export function renderGenerationJump(view: FamilyView): string {
  const buttons = [...view.generations]
    .sort((a, b) => a.number - b.number)
    .map((gen) => {
      const name = (gen.name ?? "").trim();
      const extra = name && !/^第.+世$/.test(name) ? `<span class="gen-jump-name">${escapeHtml(name)}</span>` : "";
      const char = gen.char ? `<span class="gen-jump-char">字辈 ${escapeHtml(gen.char)}</span>` : "";
      return `        <button type="button" class="gen-jump" data-generation="${gen.number}">
          <span class="gen-jump-num">第${gen.number}世</span>${extra}${char}
          <span class="gen-jump-count">${gen.persons.length} 人</span>
        </button>`;
    })
    .join("\n");

  return `      <nav id="generation-jump" class="generation-jump" aria-label="世代快速跳转">
${buttons}
      </nav>`;
}

/** 聚焦摘要条：默认隐藏，`app.js` 聚焦时填文案并显示。 */
export function renderFocusBar(): string {
  return `      <div id="lineage-focus-bar" class="lineage-focus-bar" role="status" hidden>
        <span id="lineage-focus-summary" class="lineage-focus-summary"></span>
        <span class="lineage-focus-actions">
          <button id="lineage-focus-open" type="button" class="lineage-btn lineage-btn-primary">查看详情</button>
          <button id="lineage-focus-clear" type="button" class="lineage-btn">清除</button>
        </span>
      </div>`;
}

/** 人物抽屉外壳（`person-panel.js` 按这些 id 挂载）。移动端由 CSS 切成底部 Action Sheet。 */
const PANEL = `      <div id="panel-scrim" class="panel-scrim" aria-hidden="true"></div>
      <div id="detail-panel" class="detail-panel" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="panel-name">
        <div class="panel-handle" aria-hidden="true"></div>
        <div class="panel-header">
          <h3 id="panel-name">详细信息</h3>
          <button id="panel-close" type="button" aria-label="关闭" class="panel-close">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <div id="detail-panel-content" class="panel-body">
          <div id="detail-grid" class="detail-grid">
            <p class="detail-empty">点击节点查看详情</p>
          </div>
          <div id="relations-container"></div>
        </div>
      </div>`;

/** 渲染一整页 HTML。`window.familyData` 必须是 `assets/js/app.js` 认得的 JSON 形状。 */
export function renderPage(options: PageOptions): string {
  const styleTags = BASE_STYLES.map((href) => `    <link rel="stylesheet" href="${href}"/>`).join("\n");
  const scriptTags = SCRIPTS.map((src) => `    <script src="${src}"></script>`).join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8"/>
    <link rel="icon" href="${FAVICON}"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"/>
    <meta name="color-scheme" content="light"/>
    <title>${escapeHtml(options.docTitle)}</title>
    <link rel="stylesheet" href="./assets/vendor/fontawesome/css/all.min.css"/>
${styleTags}
  </head>
  <body>
    <main class="main" data-state="loading">
${options.content}
      <p id="error-message" class="error-message" role="alert"></p>
${PANEL}
    </main>
    <script>
      window.templateName = "fused";
      window.familyData = ${JSON.stringify(options.view).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029")};
    </script>
${scriptTags}
  </body>
</html>
`;
}
