/**
 * End-to-End Pipeline Integration Tests
 *
 * Verifies the full data flow: TOML → Parser → Validator → Resolver → Generator
 * Uses shared fixture data from __fixtures__/ (gen01_第一世, gen02_第二世).
 */

import { describe, test, expect } from "bun:test";
import { parseGenerationDirectory } from "../src/parser";
import { Validator } from "../src/validator";
import { RelationshipResolver } from "../src/relationship-resolver";
import { Generator } from "../src/generator";
import type { ProjectData } from "../src/types";

const fixturesDir = import.meta.dir + "/__fixtures__";

// ─── Helper ──────────────────────────────────────────────────────────────────

/**
 * Run the full pipeline from project data through validate → resolve → generate.
 * Returns intermediate results for granular assertion.
 */
function runPipeline(data: ProjectData) {
  const validator = new Validator(data);
  const resolver = new RelationshipResolver(data);
  const generator = new Generator(data);

  const validationResults = validator.validateProject();
  const resolveResult = resolver.resolveAllRelationships();
  // _prepareTemplateData is private; use type assertion to access it
  const templateData = (generator as any)._prepareTemplateData();

  return { validationResults, resolveResult, templateData };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("Pipeline: TOML → TemplateData", () => {
  test("full pipeline with fixture data", () => {
    // ═══════════════════════════════════════════════════════════════
    // Stage 1: Parse — read TOML from fixture directories
    // ═══════════════════════════════════════════════════════════════
    const gen1 = parseGenerationDirectory(fixturesDir + "/gen01_第一世");
    const gen2 = parseGenerationDirectory(fixturesDir + "/gen02_第二世");

    expect(gen1).not.toBeNull();
    expect(gen2).not.toBeNull();

    // Verify parsed structure
    expect(gen1!.number).toBe(1);
    expect(gen1!.generationName).toBe("第一世");
    expect(gen1!.persons).toHaveLength(2);
    expect(gen1!.relationships).toHaveLength(1);

    expect(gen2!.number).toBe(2);
    expect(gen2!.generationName).toBe("第二世");
    expect(gen2!.persons).toHaveLength(3);
    expect(gen2!.relationships).toHaveLength(2);

    // ═══════════════════════════════════════════════════════════════
    // Stage 2: Build ProjectData — aggregate generations and config
    // ═══════════════════════════════════════════════════════════════
    const projectData: ProjectData = {
      generations: [gen1!, gen2!],
      projectPath: fixturesDir,
      genealogyConfig: { project: { name: "测试家族" } },
    };

    // ═══════════════════════════════════════════════════════════════
    // Stage 3: Validate — L1 → L2 → L3 gated validation
    // ═══════════════════════════════════════════════════════════════
    const { validationResults, resolveResult, templateData } =
      runPipeline(projectData);

    // No errors at L2 or L3 (fixture data should be valid).
    // L1 returns no results when all checks pass (it only emits errors).
    const l2l3Errors = validationResults.filter(
      (r) => r.type === "error" && (r.level === 2 || r.level === 3),
    );
    expect(l2l3Errors).toHaveLength(0);

    // ═══════════════════════════════════════════════════════════════
    // Stage 4: Resolve — infer relationships (e.g. siblings)
    // ═══════════════════════════════════════════════════════════════
    // Should not throw; relationship count ≥ original 3
    expect(resolveResult.relationships.length).toBeGreaterThanOrEqual(3);

    // ═══════════════════════════════════════════════════════════════
    // Stage 5: Prepare Template Data — final output structure
    // ═══════════════════════════════════════════════════════════════
    expect(templateData.totalGenerations).toBe(2);
    expect(templateData.generations).toHaveLength(2);

    expect(templateData.totalPersons).toBeGreaterThanOrEqual(5);
    expect(templateData.allPersons.length).toBeGreaterThanOrEqual(5);

    expect(templateData.totalRelationships).toBeGreaterThanOrEqual(3);
    expect(templateData.allRelationships.length).toBeGreaterThanOrEqual(3);

    // Generation names should match what was parsed from TOML meta sections
    expect(templateData.generations[0].name).toContain("第一世");
    expect(templateData.generations[1].name).toContain("第二世");

    // Project metadata from genealogy config
    expect(templateData.project.name).toBe("测试家族");
  });

  test("empty project pipeline does not crash", () => {
    const projectData: ProjectData = {
      generations: [],
      projectPath: fixturesDir,
      genealogyConfig: { project: { name: "空项目" } },
    };

    // Validate → should not crash; may report L1 errors for empty data
    const validationResults = new Validator(projectData).validateProject();
    expect(Array.isArray(validationResults)).toBe(true);

    // Resolve → should return empty results
    const resolveResult = new RelationshipResolver(projectData).resolveAllRelationships();
    expect(resolveResult.relationships).toEqual([]);
    expect(resolveResult.warnings).toEqual([]);

    // Generate → should return zero-count template data
    const templateData = (new Generator(projectData) as any)._prepareTemplateData();
    expect(templateData.totalPersons).toBe(0);
    expect(templateData.totalRelationships).toBe(0);
    expect(templateData.totalGenerations).toBe(0);
    expect(templateData.allPersons).toEqual([]);
    expect(templateData.allRelationships).toEqual([]);
    expect(templateData.generations).toEqual([]);
    expect(templateData.project.name).toBe("空项目");
  });
});
