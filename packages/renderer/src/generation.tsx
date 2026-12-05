/**
 * Generation-Focused Family Tree Template
 *
 * Renders a scrollable generation-based view with a detail side panel.
 * Matches the structure of genealogy/templates/html/generation.html.
 */

/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import type { TemplateData } from "@genealogy/core";

// ─── Props ──────────────────────────────────────────────────────────────────

interface GenerationTemplateProps {
  project: TemplateData["project"];
  familyData: TemplateData;
}

// ─── Component ──────────────────────────────────────────────────────────────

function GenerationTemplate({ project, familyData }: GenerationTemplateProps) {
  const familyDataJson = JSON.stringify(familyData);

  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light" />
        <title>{`${project.title || project.name} - 世代族谱`}</title>

        {/* Dependencies (local vendor copies) */}
        <script src="./assets/vendor/tailwind.js"></script>
        <script src="./assets/vendor/d3.min.js"></script>
        <link rel="stylesheet" href="./assets/vendor/fontawesome/css/all.min.css" />

        {/* Custom Styles */}
        <link rel="stylesheet" href="./assets/css/tokens.css" />
        <link rel="stylesheet" href="./assets/css/detail-panel.css" />
        <link rel="stylesheet" href="./assets/css/style.css" />
        <link rel="stylesheet" href="./assets/css/generation.css" />
      </head>

      <body className="bg-slate-50">
      <main className="main relative h-screen w-screen overflow-hidden" data-state="loading">
        {/* Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-10 p-4 pointer-events-none flex justify-between items-start">
          <div className="bg-white/90 backdrop-blur-sm p-4 rounded-xl shadow-lg pointer-events-auto border border-white/20 top-bar-bg">
            <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <i className="fas fa-layer-group text-emerald-600"></i>
              {project.title || project.name}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              共 {familyData.totalPersons} 位族人 •{" "}
              {familyData.totalGenerations} 个世代
            </p>
          </div>

          <div className="bg-white/90 backdrop-blur-sm p-2 rounded-xl shadow-lg pointer-events-auto flex items-center gap-2 border border-white/20 top-bar-bg">
            <div className="relative">
              <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
              <input
                type="text"
                id="search-input"
                placeholder="搜索族人..."
                className="pl-9 pr-4 py-2 bg-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 w-64 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Main Container (Scrollable) */}
        <div
          id="gen-main-container"
          className="h-full w-full overflow-auto bg-slate-50 pt-24 pb-20 px-4 md:px-10"
        >
          {/* Content injected via JS */}
        </div>

        {/* Detail Side Panel */}
        <div id="detail-panel" className="detail-panel">
          <div className="panel-header">
            <h3 id="panel-name">详细信息</h3>
            <button id="panel-close" type="button" aria-label="关闭" className="panel-close">
              <i className="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
          <div id="detail-panel-content" className="panel-body">
            <div id="detail-grid" className="detail-grid">
              <p className="detail-empty">点击节点查看详情</p>
            </div>
            <div id="relations-container"></div>
          </div>
        </div>
      </main>

        {/* Data Injection */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.templateName = "generation";\n        window.familyData = ${familyDataJson};`,
          }}
        />

        {/* Application Script */}
        <script src="./assets/js/person-panel.js"></script>
        <script src="./assets/js/app.js"></script>
      </body>
    </html>
  );
}

// ─── Render Entry Point ─────────────────────────────────────────────────────

/**
 * Render the generation-focused template to a complete HTML string.
 *
 * Uses react-dom/server renderToStaticMarkup for zero-overhead
 * static HTML output (no React hydration attributes).
 */
export function renderGenerationTemplate(data: TemplateData): string {
  const html = renderToStaticMarkup(
    <GenerationTemplate project={data.project} familyData={data} />,
  );
  return "<!DOCTYPE html>\n" + html;
}
