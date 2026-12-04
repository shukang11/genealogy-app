/**
 * HTML Generator
 *
 * Orchestrates HTML output creation from project data.
 * Delegates rendering to registered OutputPlugin instances.
 */

import type { ProjectData } from "./types";
import type { Person, Relationship, OutputPlugin, OutputFile, GenerationGroup, TemplateData, TemplateRenderer } from "./types";
import { deriveRelationships } from "./union-derive";

// ─── FamilyTreeData ─────────────────────────────────────────────────────────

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

  /** Inject a template renderer dependency. */
  setRenderer(renderer: TemplateRenderer): void {
    this.renderer = renderer;
  }

  /** Register an output plugin. */
  registerPlugin(plugin: OutputPlugin): void {
    this.plugins.push(plugin);
  }

  /** Generate output for all registered plugins. */
  async generateAll(outputDir: string): Promise<OutputFile[]> {
    const templateData = this.prepareTemplateData();
    const allFiles: OutputFile[] = [];
    for (const plugin of this.plugins) {
      const result = await plugin.generate(templateData, { outputDir });
      allFiles.push(...result.files);
    }
    return allFiles;
  }

  /** Build the full template context from project data. */
  prepareTemplateData(): TemplateData {
    const config = this.projectData.genealogyConfig;
    const generations = this.projectData.generations;

    const allPersons: Person[] = [];
    const allRelationships: Relationship[] = [];

    const generationGroups: GenerationGroup[] = generations.map((gen) => {
      allPersons.push(...gen.persons);
      allRelationships.push(...gen.relationships);

      return {
        number: gen.number,
        name: gen.generationName,
        persons: gen.persons,
      };
    });

    // 婚配单元 → 渲染需要的派生关系（单元仍是唯一事实源，派生不写回）
    const derived = deriveRelationships(generations);
    allRelationships.push(...derived.relationships);

    // Deduplicate persons by ID
    const uniquePersons = Array.from(
      new Map(allPersons.map((p) => [p.id, p])).values(),
    ).map((p) => ({
      ...p,
      // Translate project-level photos to output-relative paths so they
      // resolve to output/resources/<name> (copied by HtmlOutputPlugin).
      photos: (p.photos ?? []).map((f) =>
        f.startsWith("resources/") ? "./" + f : f,
      ),
    }));

    // Deduplicate relationships using id-based comparison
    const seen = new Set<string>();
    const uniqueRelationships = allRelationships.filter((rel) => {
      const key = `${rel.type}|${Object.values(rel).filter((v) => typeof v === "string").join("|")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return {
      project: {
        name: config.project.name,
        title: config.project.title,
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
}
