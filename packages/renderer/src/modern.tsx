/**
 * Modern Family Tree Template
 *
 * Renders an interactive D3.js-based family tree visualization.
 * Matches the structure of genealogy/templates/html/modern.html.
 */

/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import type { TemplateData } from "@genealogy/core";

// ─── Props ──────────────────────────────────────────────────────────────────

interface ModernTemplateProps {
  project: TemplateData["project"];
  familyData: TemplateData;
}

// ─── Component ──────────────────────────────────────────────────────────────

function ModernTemplate({ project, familyData }: ModernTemplateProps) {
  const familyDataJson = JSON.stringify(familyData);

  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{`${project.title || project.name} - 家谱可视化`}</title>

        {/* Dependencies (local vendor copies) */}
        <script src="./assets/vendor/tailwind.js"></script>
        <script src="./assets/vendor/d3.min.js"></script>
        <link rel="stylesheet" href="./assets/vendor/fontawesome/css/all.min.css" />

        {/* Custom Styles */}
        <link rel="stylesheet" href="./assets/css/style.css" />
      </head>

      <body className="bg-slate-50">
      <main className="main relative h-screen w-screen overflow-hidden" data-state="loading">
        {/* Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-10 p-4 pointer-events-none flex justify-between items-start">
          <div className="bg-white/90 backdrop-blur-sm p-4 rounded-xl shadow-lg pointer-events-auto border border-white/20 top-bar-bg">
            <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <i className="fas fa-sitemap text-blue-600"></i>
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
                className="pl-9 pr-4 py-2 bg-slate-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Chart Container */}
        <div id="tree-container" className="chart-container h-full w-full bg-slate-50"></div>

        {/* Controls */}
        <div className="absolute bottom-6 right-6 z-10 flex flex-col gap-2 pointer-events-auto">
          <button
            id="zoom-in"
            className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition-all"
          >
            <i className="fas fa-plus"></i>
          </button>
          <button
            id="zoom-out"
            className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition-all"
          >
            <i className="fas fa-minus"></i>
          </button>
          <button
            id="zoom-fit"
            className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition-all"
          >
            <i className="fas fa-expand"></i>
          </button>
        </div>

        {/* Detail Side Panel */}
        <div
          id="detail-panel"
          className="absolute top-0 right-0 h-full w-96 bg-white/95 backdrop-blur-md shadow-2xl z-20 border-l border-gray-100 hidden-panel translate-x-full"
        >
          <div className="h-full flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-white/50">
              <h3 id="panel-name" className="font-bold text-gray-700">详细信息</h3>
              <button
                id="panel-close"
                aria-label="关闭"
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center transition-colors"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div
              id="detail-panel-content"
              className="flex-1 overflow-y-auto p-6"
            >
              <div id="detail-grid">
                <div className="text-center text-gray-400 mt-20">
                  <i className="fas fa-mouse-pointer mb-2 text-2xl"></i>
                  <p>点击节点查看详情</p>
                </div>
              </div>
              <div id="relations-container"></div>
            </div>
          </div>
        </div>
      </main>

        {/* Data Injection */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.templateName = "modern";\n        window.familyData = ${familyDataJson};`,
          }}
        />

        {/* Application Script */}
        <script src="./assets/js/tree-metrics.js"></script>
        <script src="./assets/js/app.js"></script>
      </body>
    </html>
  );
}

// ─── Render Entry Point ─────────────────────────────────────────────────────

/**
 * Render the modern family tree template to a complete HTML string.
 *
 * Uses react-dom/server renderToStaticMarkup for zero-overhead
 * static HTML output (no React hydration attributes).
 */
export function renderModernTemplate(data: TemplateData): string {
  const html = renderToStaticMarkup(
    <ModernTemplate project={data.project} familyData={data} />,
  );
  return "<!DOCTYPE html>\n" + html;
}
