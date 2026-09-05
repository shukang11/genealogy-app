/**
 * PDF Print Template — cover + roster, read-only publishable document.
 *
 * Pure static HTML (no app.js/d3/tailwind): a self-contained printable
 * document consumed by PdfOutputPlugin (headless Chromium → PDF). All
 * styling lives in an inline <style> so the PDF is fully standalone.
 */

/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import type { TemplateData } from "@genealogy/core";
import { generationLabel } from "@genealogy/core";

// ─── Props ──────────────────────────────────────────────────────────────────

interface PdfTemplateProps {
  project: TemplateData["project"];
  familyData: TemplateData;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Format a life span: "birth - death" (missing halves tolerated). */
function formatLife(p: { birth_year?: number; death_year?: number }): string {
  if (!p.birth_year && !p.death_year) return "";
  let s = "";
  if (p.birth_year) s += String(p.birth_year);
  s += " - ";
  if (p.death_year) s += String(p.death_year);
  else if (p.birth_year) s += "今";
  return s;
}

/** Stable order within a generation: birth_order, else birth_year, else id. */
function byOrder(
  a: { birth_order?: number; birth_year?: number; id: string },
  b: { birth_order?: number; birth_year?: number; id: string },
): number {
  const oa = a.birth_order ?? a.birth_year ?? 9999;
  const ob = b.birth_order ?? b.birth_year ?? 9999;
  if (oa !== ob) return oa - ob;
  return a.id.localeCompare(b.id);
}

// ─── Component ──────────────────────────────────────────────────────────────

function PdfTemplate({ project, familyData }: PdfTemplateProps) {
  const generations = (familyData.generations ?? [])
    .slice()
    .sort((a, b) => a.number - b.number);

  // 封面谱题：project.title（可选）优先，缺省回退项目名
  const coverTitle = project.title || project.name;
  // 出版时间（生成时刻）；简单生成不引入干支，保持可读
  const now = new Date();
  const generatedText = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;

  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="UTF-8" />
        <title>{`${coverTitle} - 族谱`}</title>
        <style>{`
          @page { size: A4; margin: 18mm; }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", serif;
            color: #2b2b2b;
            font-size: 11pt;
            line-height: 1.7;
          }
          /* ── Cover ── */
          .cover {
            height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            page-break-after: always;
          }
          .cover .brand { font-size: 10pt; letter-spacing: 0.2em; color: #8b2500; }
          .cover h1 { font-size: 40pt; font-weight: 700; color: #2b2b2b; margin: 24px 0 8px; }
          .cover .desc { font-size: 12pt; color: #666; max-width: 60%; }
          .cover .meta { margin-top: 40px; font-size: 12pt; color: #444; }
          .cover .version { margin-top: 8px; font-size: 9pt; color: #999; }
          /* ── Page footer (every page, subtle) ── */
          .page-footer {
            position: fixed;
            bottom: 6mm;
            left: 18mm;
            right: 18mm;
            display: flex;
            justify-content: space-between;
            font-size: 8pt;
            color: #aaa;
          }
          /* ── Roster ── */
          .roster-title {
            font-size: 18pt;
            font-weight: 700;
            text-align: center;
            margin-bottom: 20px;
          }
          .gen-section { margin-bottom: 28px; page-break-inside: avoid; }
          .gen-section h2 {
            font-size: 13pt;
            color: #8b2500;
            border-bottom: 2px solid #8b2500;
            padding-bottom: 4px;
            margin-bottom: 10px;
          }
          table { width: 100%; border-collapse: collapse; }
          th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid #e2ddd4; font-size: 10.5pt; vertical-align: top; }
          th { color: #6b5e55; font-weight: 600; font-size: 9.5pt; }
          td.name { font-weight: 600; white-space: nowrap; }
          .empty { color: #999; font-size: 10pt; }
        `}</style>
      </head>
      <body>
        {/* ── Cover ── */}
        <section className="cover">
          <div className="brand">族谱</div>
          <h1>{coverTitle}</h1>
          {project.description ? <p className="desc">{project.description}</p> : null}
          <p className="meta">
            {familyData.totalGenerations} 世 · {familyData.totalPersons} 人
          </p>
          <p className="version">生成于 {generatedText}</p>
        </section>

        {/* ── Roster ── */}
        <section>
          <h1 className="roster-title">族人名录</h1>
          {generations.length === 0 ? (
            <p className="empty">暂无族人数据。</p>
          ) : (
            generations.map((gen) => (
              <div className="gen-section" key={gen.number}>
                <h2>{generationLabel(gen.number, gen.name)}</h2>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: "10%" }}>排行</th>
                      <th style={{ width: "22%" }}>姓名</th>
                      <th style={{ width: "18%" }}>字</th>
                      <th>生卒</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(gen.persons ?? []).slice().sort(byOrder).map((p) => (
                      <tr key={p.id}>
                        <td>{p.birth_order_text ?? ""}</td>
                        <td className="name">{p.name ?? ""}</td>
                        <td>{p.courtesy_name ?? ""}</td>
                        <td>{formatLife(p)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </section>
        {/* ── Page footer: 谱题 + 版本号（工程版本不进封面） ── */}
        <div className="page-footer">
          <span>{coverTitle}</span>
          {project.version ? <span>版本 {project.version}</span> : null}
        </div>
      </body>
    </html>
  );
}

// ─── Render Entry Point ─────────────────────────────────────────────────────

/**
 * Render the PDF print template to a complete HTML string.
 */
export function renderPdfTemplate(data: TemplateData): string {
  const html = renderToStaticMarkup(
    <PdfTemplate project={data.project} familyData={data} />,
  );
  return "<!DOCTYPE html>\n" + html;
}
