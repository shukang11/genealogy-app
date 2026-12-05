/**
 * HtmlOutputPlugin — generates static HTML from JSX templates.
 *
 * Implements the OutputPlugin interface from @genealogy/core.
 * Receives a TemplateRenderer via constructor injection.
 */

import { existsSync, mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import type { OutputPlugin, OutputFile, TemplateData, TemplateRenderer } from "../types";

export class HtmlOutputPlugin implements OutputPlugin {
  name = "html";
  description = "Generate interactive HTML genealogy pages";

  private renderer: TemplateRenderer;
  private templateName: string;
  private assetRoot: string;
  private projectPath?: string;

  constructor(renderer: TemplateRenderer, templateName = "default", projectPath?: string) {
    this.renderer = renderer;
    this.templateName = templateName;
    // Renderer-bundled static assets. core src/output/ → up 3 = packages/, then renderer/assets.
    this.assetRoot = resolve(import.meta.dir, "..", "..", "..", "renderer", "assets");
    this.projectPath = projectPath;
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

    // 4. Copy static assets (renderer-owned: css/js/vendor, incl. tokens.css and
    //    the person-panel drawer). Generation does not read outside packages/renderer.
    this._copyAssets(outputDir);

    // 5. Copy user images (photos) from the project resources dir
    this._copyUserAssets(outputDir);

    return {
      files: [{ path: outputPath, content: htmlContent }],
    };
  }

  /**
   * Copy renderer-bundled static assets (d3/fontawesome/tokens.css/person-panel.js/…)
   * to outputDir/assets/. Skips silently if the asset root is absent.
   */
  private _copyAssets(outputDir: string): void {
    if (!existsSync(this.assetRoot)) return;

    const assetsDst = join(outputDir, "assets");
    if (existsSync(assetsDst)) {
      rmSync(assetsDst, { recursive: true });
    }
    cpSync(this.assetRoot, assetsDst, { recursive: true });
  }

  /**
   * Copy user image resources (<projectPath>/resources/) to outputDir/resources/.
   * Only runs when a projectPath is provided and the resources dir exists.
   */
  private _copyUserAssets(outputDir: string): void {
    if (!this.projectPath) return;
    const resourcesDir = join(this.projectPath, "resources");
    if (!existsSync(resourcesDir)) return;

    const resourcesDst = join(outputDir, "resources");
    if (existsSync(resourcesDst)) {
      rmSync(resourcesDst, { recursive: true });
    }
    cpSync(resourcesDir, resourcesDst, { recursive: true });
  }
}
