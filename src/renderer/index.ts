/**
 * Renderer — 纯 TS 字符串模板：模板名 + `Family` → 完整 HTML。
 *
 * 只有一套交互模板：**融合版世代名录**（一世一行的夫妻合卡带 + 按需血脉连线 + 详览 / 紧凑双态）。
 * `pdf` 走自包含的打印模板。旧的独立 `modern`（D3 世系图）模式已下线，外部仍传
 * 旧模板名时统一回落到融合版，CLI 只做温和提示。
 */
import type { Family, PdfRenderOptions, TemplateRenderer } from "../core";
import { buildFamilyView } from "./family-view";
import { projectTitle, renderFocusBar, renderGenerationJump, renderPage, renderTopBar } from "./page";
import { renderPdfTemplate } from "./pdf";

export type { PdfRenderOptions } from "./pdf";

/** 渲染融合版世代名录页面。 */
export function renderGenerationTemplate(family: Family): string {
  const view = buildFamilyView(family);
  const heading = projectTitle(view);
  const content = `${renderTopBar(view, { heading })}
${renderGenerationJump(view)}
      <div id="gen-main-container" class="gen-main" data-density="detail"></div>
${renderFocusBar()}`;

  return renderPage({ docTitle: `${heading} - 世代名录`, heading, view, content });
}

/** 语义化别名：导出页只有这一种交互模板。 */
export const renderFusedTemplate = renderGenerationTemplate;

/** 按模板名分派：`pdf` 走打印模板，其余（含旧 `modern`）统一走融合版。 */
export const templateRenderer: TemplateRenderer = {
  render(templateName: string, family: Family, options?: Partial<PdfRenderOptions>): string {
    if (templateName === "pdf") return renderPdfTemplate(family, options);
    return renderGenerationTemplate(family);
  },
};

export { renderPdfTemplate };
