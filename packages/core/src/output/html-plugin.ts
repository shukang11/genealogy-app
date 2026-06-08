/**
 * HtmlOutputPlugin — generates static HTML from JSX templates.
 *
 * Implements the OutputPlugin interface from @genealogy/core.
 * Receives a TemplateRenderer via constructor injection.
 */

import { existsSync, mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import type { OutputPlugin, OutputFile, TemplateData, TemplateRenderer } from "../types";

export class HtmlOutputPlugin implements OutputPlugin {
  name = "html";
  description = "Generate interactive HTML genealogy pages";

  private renderer: TemplateRenderer;
  private templateName: string;

  constructor(renderer: TemplateRenderer, templateName = "default") {
    this.renderer = renderer;
    this.templateName = templateName;
  }

  async generate(
    data: TemplateData,
    options: { outputDir: string },
  ): Promise<{ files: OutputFile[] }> {
    const { outputDir } = options;

    // 1. Render template to HTML
    const htmlContent = this.renderer.render(this.templateName, data);

    // 2. Ensure output directory exists
    mkdirSync(outputDir, { recursive: true });

    // 3. Write index.html
    const outputPath = join(outputDir, "index.html");
    writeFileSync(outputPath, htmlContent, "utf-8");

    // 4. Copy static assets
    this._copyAssets(outputDir);

    return {
      files: [{ path: outputPath, content: htmlContent }],
    };
  }

  /**
   * Copy static assets from templates/assets/ to outputDir/assets/.
   */
  private _copyAssets(outputDir: string): void {
    // Search for assets in multiple possible locations
    const possibleAssetDirs = [
      // Repo-level templates/assets (packages/core/src/output/ → ../../../../templates)
      join(import.meta.dir, "..", "..", "..", "..", "templates", "assets"),
      // Repo-level templates/assets (packages/core/src/ → ../../../templates)
      join(import.meta.dir, "..", "..", "..", "templates", "assets"),
    ];

    for (const assetsSrc of possibleAssetDirs) {
      if (existsSync(assetsSrc)) {
        const assetsDst = join(outputDir, "assets");
        if (existsSync(assetsDst)) {
          rmSync(assetsDst, { recursive: true });
        }
        cpSync(assetsSrc, assetsDst, { recursive: true });
        return;
      }
    }
  }
}
