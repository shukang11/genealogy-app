/**
 * Genealogy Renderer — JSX template rendering for genealogy projects.
 *
 * Implements the TemplateRenderer interface from @genealogy/core
 * to render HTML templates using React DOM server-side rendering.
 */

import type { TemplateRenderer, TemplateData } from "@genealogy/core";
import { renderModernTemplate } from "./modern";
import { renderGenerationTemplate } from "./generation";

export const reactRenderer: TemplateRenderer = {
  render(templateName: string, data: TemplateData): string {
    return templateName === "generation"
      ? renderGenerationTemplate(data)
      : renderModernTemplate(data);
  },
};

export { renderModernTemplate } from "./modern";
export { renderGenerationTemplate } from "./generation";
