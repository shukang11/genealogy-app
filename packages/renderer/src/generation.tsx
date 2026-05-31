/**
 * Generation-Focused Family Tree Template
 *
 * Renders a scrollable generation-based view with a detail side panel.
 * Matches the structure of genealogy/templates/html/generation.html.
 */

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
        <title>{`${project.name} - 世代族谱`}</title>

        {/* Dependencies */}
        <script src="https://cdn.tailwindcss.com"></script>
        <script src="https://d3js.org/d3.v7.min.js"></script>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css"
        />

        {/* Custom Styles */}
        <link rel="stylesheet" href="./assets/css/style.css" />
        <link rel="stylesheet" href="./assets/css/generation.css" />
      </head>

      <body className="bg-slate-50 relative h-screen w-screen overflow-hidden">
        {/* Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-10 p-4 pointer-events-none flex justify-between items-start">
          <div className="bg-white/90 backdrop-blur-sm p-4 rounded-xl shadow-lg pointer-events-auto border border-white/20 top-bar-bg">
            <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <i className="fas fa-layer-group text-emerald-600"></i>
              {project.name}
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
        <div
          id="detail-panel"
          className="absolute top-0 right-0 h-full w-96 bg-white/95 backdrop-blur-md shadow-2xl z-20 border-l border-gray-100 hidden-panel translate-x-full"
        >
          <div className="h-full flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-white/50">
              <h3 className="font-bold text-gray-700">详细信息</h3>
              <button
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center transition-colors"
                dangerouslySetInnerHTML={{
                  __html: 'onclick="closeDetails()"',
                }}
              >
                <i className="fas fa-times text-gray-500"></i>
              </button>
            </div>
            <div
              id="detail-panel-content"
              className="flex-1 overflow-y-auto p-6"
            >
              {/* Content injected via JS */}
            </div>
          </div>
        </div>

        {/* Data Injection */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.templateName = "generation";\n        window.familyData = ${familyDataJson};`,
          }}
        />

        {/* Application Script */}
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
