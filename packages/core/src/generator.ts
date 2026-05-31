/**
 * HTML Generator
 *
 * Orchestrates HTML output creation from project data.
 * Uses react-dom/server to render JSX templates to static HTML.
 */

import { existsSync, mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import type { ProjectData, Generation } from "./parser";
import type { Person, Relationship, OutputPlugin, OutputFile, GenerationGroup, TemplateData, TemplateRenderer } from "./models";

// ─── Template Data Types ───────────────────────────────────────────────────

export interface FamilyTreeData {
  project: { name: string; description: string };
  generations: GenerationGroup[];
  allPersons: Person[];
  allRelationships: Relationship[];
  totalPersons: number;
  totalGenerations: number;
  totalRelationships: number;
}

// ─── Generator ─────────────────────────────────────────────────────────────

export class Generator {
  private projectData: ProjectData;
  private plugins: OutputPlugin[] = [];
  private renderer: TemplateRenderer | null = null;

  constructor(projectData: ProjectData) {
    this.projectData = projectData;
  }

  /**
   * Inject a template renderer dependency.
   */
  setRenderer(renderer: TemplateRenderer): void {
    this.renderer = renderer;
  }

  /**
   * Register an output plugin.
   */
  registerPlugin(plugin: OutputPlugin): void {
    this.plugins.push(plugin);
  }

  /**
   * Generate output for all registered plugins.
   */
  async generateAll(outputDir: string): Promise<OutputFile[]> {
    const allFiles: OutputFile[] = [];
    for (const plugin of this.plugins) {
      const result = await plugin.generate(
        this._prepareTemplateData() as unknown as Record<string, unknown>,
        { outputDir },
      );
      allFiles.push(...result.files);
    }
    return allFiles;
  }

  /**
   * Generate HTML output for a given template.
   *
   * @param templateName - Name of the JSX template component to render
   * @param outputDir    - Directory to write output files
   */
  generateHtml(templateName: string, outputDir: string): void {
    // 1. Prepare template data
    const templateData = this._prepareTemplateData();

    // 2. Resolve and render the template
    const htmlContent = this._renderTemplate(templateName, templateData);

    // 3. Ensure output directory exists
    mkdirSync(outputDir, { recursive: true });

    // 4. Write index.html (renderTemplate already includes <!DOCTYPE html>)
    const outputPath = join(outputDir, "index.html");
    writeFileSync(outputPath, htmlContent, "utf-8");

    // 5. Copy static assets
    this._copyAssets(outputDir);
  }

  /**
   * Build the full template context from project data.
   */
  _prepareTemplateData(): TemplateData {
    const config = this.projectData.genealogyConfig;
    const generations = this.projectData.generations;

    // Collect all persons and relationships across all generations
    const allPersons: Person[] = [];
    const allRelationships: Relationship[] = [];

    const generationGroups: GenerationGroup[] = generations.map((gen: Generation) => {
      allPersons.push(...gen.persons);
      allRelationships.push(...gen.relationships);

      return {
        number: gen.generationNumber,
        name: gen.generationName,
        persons: gen.persons,
      };
    });

    // Deduplicate persons and relationships by ID
    const uniquePersons = Array.from(
      new Map(allPersons.map((p) => [p.id, p])).values(),
    );
    const uniqueRelationships = allRelationships.filter(
      (rel, index, self) =>
        index === self.findIndex((r) => JSON.stringify(r) === JSON.stringify(rel)),
    );

    return {
      project: {
        name: config.project.name,
        description: config.project.description ?? "",
        version: config.project.version,
      },
      generations: generationGroups,
      allPersons: uniquePersons,
      allRelationships: uniqueRelationships,
      totalPersons: uniquePersons.length,
      totalGenerations: generationGroups.length,
      totalRelationships: uniqueRelationships.length,
    };
  }

  /**
   * Render a template to static HTML using JSX template components.
   *
   * Maps template name to the corresponding JSX render function.
   * Falls back to "modern" for "default" or unrecognized template names.
   */
  private _renderTemplate(templateName: string, data: TemplateData): string {
    if (!this.renderer) {
      throw new Error(
        "TemplateRenderer not configured. Call generator.setRenderer() before generating HTML.",
      );
    }
    return this.renderer.render(templateName, data);
  }

  /**
   * Copy static assets from templates/assets/ to outputDir/assets/.
   */
  private _copyAssets(outputDir: string): void {
    // Search for assets in multiple possible locations
    const projectParent = dirname(this.projectData.projectPath);
    const possibleAssetDirs = [
      // Project-local templates/assets
      join(this.projectData.projectPath, "templates", "assets"),
      // Repo-level templates/assets (symlink or copy)
      join(projectParent, "templates", "assets"),
    ];

    for (const assetsSrc of possibleAssetDirs) {
      if (existsSync(assetsSrc)) {
        const assetsDst = join(outputDir, "assets");
        if (existsSync(assetsDst)) {
          // Remove existing to ensure clean copy
          rmSync(assetsDst, { recursive: true });
        }
        cpSync(assetsSrc, assetsDst, { recursive: true });
        return;
      }
    }
  }
}

/**
 * HtmlOutputPlugin — renders JSX templates to static HTML.
 *
 * Implements the OutputPlugin interface for the plugin system.
 * Delegates to Generator.generateHtml for actual rendering.
 */
export class HtmlOutputPlugin implements OutputPlugin {
  name = "html";
  description = "Generate interactive HTML genealogy pages";

  async generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }> {
    // HtmlOutputPlugin is designed to work with Generator.generateHtml
    // for actual rendering. This stub satisfies the OutputPlugin interface
    // and delegates to the existing Generator method.
    throw new Error(
      "HtmlOutputPlugin is not directly invoked; use Generator.generateHtml instead",
    );
  }
}
