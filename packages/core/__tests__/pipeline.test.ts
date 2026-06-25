/**
 * End-to-End Pipeline Integration Tests
 *
 * Verifies the full data flow: TOML → Parser → Validator → Resolver → Generator.
 * Each pipeline stage has independent assertions.
 * Uses shared fixture data from __fixtures__/ and helpers from helpers.ts.
 */

import { describe, test, expect } from "bun:test";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { parseGenerationDirectory } from "../src/parser";
import { Validator } from "../src/validator";
import { RelationshipResolver } from "../src/relationship-resolver";
import { Generator } from "../src/generator";
import { makePerson, makeGen, makeProject, makeRel } from "./helpers";
import type { ProjectData, GenerationData, ValidationResult } from "../src/types";
import type { Person, Relationship } from "../src/models";

const fixturesDir = import.meta.dir + "/__fixtures__";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Extract only error-level results (used to verify pipeline health). */
function errorsOnly(results: ValidationResult[]): ValidationResult[] {
  return results.filter((r) => r.type === "error");
}

/** Build a Person with a programmatic ID for synthetic generation N. */
function synthPerson(gen: number, index: number, overrides: Partial<Person> = {}): Person {
  const idx = String(index).padStart(3, "0");
  return makePerson(`gen${String(gen).padStart(2, "0")}_p_${idx}`, `Person_${gen}_${idx}`, {
    gender: index % 2 === 1 ? "male" : "female",
    birth_year: 1900 + gen * 30 + index,
    ...overrides,
  });
}

/** Build a spouse relationship between two persons. */
function spouseRel(p1: string, p2: string): Relationship {
  return makeRel("spouse", { person1: p1, person2: p2 });
}

/** Build a parent-child relationship. */
function parentChildRel(parent: string, child: string): Relationship {
  return makeRel("parent_child", { parent, child });
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("Pipeline: TOML → TemplateData", () => {
  // ═══════════════════════════════════════════════════════════════════════════
  // Test 1 — Real fixture
  // ═══════════════════════════════════════════════════════════════════════════
  test("full pipeline with fixture data", () => {
    // ── Stage 1: Parser ──
    const gen1 = parseGenerationDirectory(fixturesDir + "/gen01_第一世");
    const gen2 = parseGenerationDirectory(fixturesDir + "/gen02_第二世");

    expect(gen1).not.toBeNull();
    expect(gen2).not.toBeNull();

    // Independent parser assertions
    expect(gen1!.number).toBe(1);
    expect(gen1!.generationName).toBe("第一世");
    expect(gen1!.persons).toHaveLength(2);
    expect(gen1!.relationships).toHaveLength(1);

    expect(gen2!.number).toBe(2);
    expect(gen2!.generationName).toBe("第二世");
    expect(gen2!.persons).toHaveLength(3);
    expect(gen2!.relationships).toHaveLength(2);

    // ── Stage 2: Validator ──
    const projectData: ProjectData = {
      generations: [gen1!, gen2!],
      projectPath: fixturesDir,
      genealogyConfig: { project: { name: "测试家族" } },
    };

    const validator = new Validator(projectData);
    const validationResults = validator.validateProject();

    // All levels pass — no errors at L2 or L3 (fixture data is valid)
    const l2l3Errors = validationResults.filter(
      (r) => r.type === "error" && (r.level === 2 || r.level === 3),
    );
    expect(l2l3Errors).toHaveLength(0);

    // ── Stage 3: Resolver ──
    const resolver = new RelationshipResolver(projectData);
    const resolveResult = resolver.resolveAllRelationships();

    // Relationships resolved + sibling inferred (2 children share parent gen01_test_001)
    expect(resolveResult.relationships.length).toBeGreaterThanOrEqual(3);
    const siblingRels = resolveResult.relationships.filter((r) => r.type === "sibling");
    expect(siblingRels.length).toBeGreaterThanOrEqual(1);

    // ── Stage 4: Generator ──
    const generator = new Generator(projectData);
    const templateData = generator.prepareTemplateData();

    expect(templateData.totalGenerations).toBe(2);
    expect(templateData.generations).toHaveLength(2);
    expect(templateData.totalPersons).toBeGreaterThanOrEqual(5);
    expect(templateData.allPersons.length).toBeGreaterThanOrEqual(5);
    expect(templateData.totalRelationships).toBeGreaterThanOrEqual(3);
    expect(templateData.allRelationships.length).toBeGreaterThanOrEqual(3);

    // Generation names match parsed TOML meta
    expect(templateData.generations[0].name).toContain("第一世");
    expect(templateData.generations[1].name).toContain("第二世");

    // Project metadata
    expect(templateData.project.name).toBe("测试家族");
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Test 2 — Minimum
  // ═══════════════════════════════════════════════════════════════════════════
  test("minimal pipeline (1 gen, 1 person, 0 relationships)", () => {
    const person = synthPerson(1, 1);
    const gen = makeGen({ number: 1, dirName: "gen01_test", generationName: "第1世", persons: [person], relationships: [] });
    const projectData = makeProject([gen], fixturesDir, "Minimal Project");

    // ── Stage 2: Validator ──
    const validationResults = new Validator(projectData).validateProject();
    const errs = errorsOnly(validationResults);
    // L2 checks name (non-empty, passes). No relationship L3 errors expected.
    expect(errs).toHaveLength(0);

    // ── Stage 3: Resolver ──
    const resolveResult = new RelationshipResolver(projectData).resolveAllRelationships();
    expect(resolveResult.relationships).toHaveLength(0);
    expect(resolveResult.warnings).toHaveLength(0);

    // ── Stage 4: Generator ──
    const templateData = new Generator(projectData).prepareTemplateData();
    expect(templateData.totalPersons).toBe(1);
    expect(templateData.totalRelationships).toBe(0);
    expect(templateData.totalGenerations).toBe(1);
    expect(templateData.allPersons).toHaveLength(1);
    expect(templateData.allRelationships).toHaveLength(0);
    expect(templateData.generations).toHaveLength(1);
    expect(templateData.generations[0].persons).toHaveLength(1);
    expect(templateData.project.name).toBe("Minimal Project");
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Test 3 — Error
  // ═══════════════════════════════════════════════════════════════════════════
  test("error pipeline (empty person name caught by validator)", () => {
    const badPerson = synthPerson(1, 1, { name: "" });
    const gen = makeGen({ number: 1, dirName: "gen01_err", generationName: "第1世", persons: [badPerson], relationships: [] });
    const projectData = makeProject([gen], fixturesDir, "Error Project");

    // ── Stage 2: Validator catches empty name at L2 ──
    const validationResults = new Validator(projectData).validateProject();
    const errs = errorsOnly(validationResults);
    expect(errs.length).toBeGreaterThanOrEqual(1);
    const nameErr = errs.find((e) => e.level === 2 && e.message.includes("姓名为空"));
    expect(nameErr).toBeDefined();

    // ── Stage 3: Resolver still works (no relationships to resolve) ──
    const resolveResult = new RelationshipResolver(projectData).resolveAllRelationships();
    expect(resolveResult.relationships).toHaveLength(0);

    // ── Stage 4: Generator still produces data (validation is advisory) ──
    const templateData = new Generator(projectData).prepareTemplateData();
    expect(templateData.totalPersons).toBe(1);
    expect(templateData.allPersons[0].name).toBe("");
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Test 4 — Large
  // ═══════════════════════════════════════════════════════════════════════════
  test("large pipeline (5 gens, 10 persons each, dense relationships)", () => {
    // Create temporary directories for gen03–gen05 so L1 passes
    const tempDirPaths: string[] = [];
    try {
      for (let g = 3; g <= 5; g++) {
        const dirName = `gen${String(g).padStart(2, "0")}_第${g}世`;
        const dirPath = fixturesDir + "/" + dirName;
        mkdirSync(dirPath, { recursive: true });
        writeFileSync(dirPath + "/persons.toml", `[meta]\ngeneration_name = "第${g}世"\n`);
        tempDirPaths.push(dirPath);
      }

      // Build 5 generations in-memory
      const generations: GenerationData[] = [];
      const allRels: Relationship[] = [];

      for (let g = 1; g <= 5; g++) {
        const persons: Person[] = [];
        for (let i = 1; i <= 10; i++) {
          persons.push(synthPerson(g, i));
        }

        // 5 spouse pairs per generation (1-6, 2-7, 3-8, 4-9, 5-10)
        const rels: Relationship[] = [];
        for (let pair = 0; pair < 5; pair++) {
          const a = persons[pair];
          const b = persons[pair + 5];
          rels.push(spouseRel(a.id, b.id));
        }

        // Parent-child links to next generation
        if (g < 5) {
          for (let pair = 0; pair < 5; pair++) {
            const parent = persons[pair]; // male parent
            const child1Id = `gen${String(g + 1).padStart(2, "0")}_p_${String(pair * 2 + 1).padStart(3, "0")}`;
            const child2Id = `gen${String(g + 1).padStart(2, "0")}_p_${String(pair * 2 + 2).padStart(3, "0")}`;
            rels.push(parentChildRel(parent.id, child1Id));
            rels.push(parentChildRel(parent.id, child2Id));
          }
        }

        allRels.push(...rels);

        generations.push(makeGen({
          number: g,
          dirName: `gen${String(g).padStart(2, "0")}_第${g}世`,
          generationName: `第${g}世`,
          persons,
          relationships: rels,
        }));
      }

      const projectData = makeProject(generations, fixturesDir, "Large Project");

      // ── Stage 2: Validator ──
      const validationResults = new Validator(projectData).validateProject();
      const errs = errorsOnly(validationResults);
      expect(errs).toHaveLength(0);

      // ── Stage 3: Resolver ──
      const resolveResult = new RelationshipResolver(projectData).resolveAllRelationships();
      // Original: 5 gens × 5 spouse = 25 + 5 pairs × 2 children × 4 transitions = 40 parent_child
      // Total original: 65, plus ~20 inferred siblings
      expect(resolveResult.relationships.length).toBeGreaterThanOrEqual(85);
      expect(resolveResult.warnings).toHaveLength(0);

      const inferredSiblings = resolveResult.relationships.filter((r) => r.type === "sibling");
      expect(inferredSiblings.length).toBeGreaterThan(0);

      // ── Stage 4: Generator ──
      const templateData = new Generator(projectData).prepareTemplateData();
      expect(templateData.totalGenerations).toBe(5);
      expect(templateData.totalPersons).toBe(50);
      expect(templateData.allPersons).toHaveLength(50);
      // Generator sees original data only (25 spouse + 40 parent_child = 65)
      expect(templateData.totalRelationships).toBe(65);
      expect(templateData.project.name).toBe("Large Project");
    } finally {
      // Clean up temporary directories
      for (const dir of tempDirPaths.reverse()) {
        try {
          rmSync(dir, { recursive: true, force: true });
        } catch { /* best-effort cleanup */ }
      }
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Test 5 — Edge cases
  // ═══════════════════════════════════════════════════════════════════════════
  test("edge cases (0 generations, gen with relationships but no persons)", () => {
    // ── Scenario A: 0 generations ──
    const emptyProject = makeProject([], fixturesDir, "Empty Project");

    const emptyValidation = new Validator(emptyProject).validateProject();
    const emptyErrs = errorsOnly(emptyValidation);
    expect(emptyErrs.length).toBeGreaterThanOrEqual(1);
    expect(emptyErrs.some((e) => e.message.includes("没有找到任何世代数据"))).toBe(true);

    // Resolver returns empty
    const emptyResolve = new RelationshipResolver(emptyProject).resolveAllRelationships();
    expect(emptyResolve.relationships).toHaveLength(0);

    // Generator returns zero-counts
    const emptyTemplate = new Generator(emptyProject).prepareTemplateData();
    expect(emptyTemplate.totalPersons).toBe(0);
    expect(emptyTemplate.totalGenerations).toBe(0);

    // ── Scenario B: 1 gen with relationships but no persons ──
    const orphanRel = makeRel("parent_child", { parent: "gen01_ghost_001", child: "gen02_ghost_001" });
    const relsOnlyGen = makeGen({
      number: 1,
      dirName: "gen01_rels_only",
      generationName: "第1世",
      persons: [],
      relationships: [orphanRel],
    });
    const relsOnlyProject = makeProject([relsOnlyGen], fixturesDir, "Rels Only Project");

    const relsValidation = new Validator(relsOnlyProject).validateProject();
    // L2 should warn about no persons
    expect(relsValidation.some((r) => r.level === 2 && r.message.includes("没有人物数据"))).toBe(true);
    // L3 should flag cross-reference errors (persons referenced don't exist)
    const relsErrs = errorsOnly(relsValidation);
    const crossRefErr = relsErrs.find((e) => e.level === 3 && e.message.includes("不存在"));
    expect(crossRefErr).toBeDefined();

    // Resolver validates relationships and warns about non-existent IDs
    const relsResolve = new RelationshipResolver(relsOnlyProject).resolveAllRelationships();
    expect(relsResolve.warnings.length).toBeGreaterThanOrEqual(1);

    // Generator handles empty persons
    const relsTemplate = new Generator(relsOnlyProject).prepareTemplateData();
    expect(relsTemplate.totalPersons).toBe(0);
    expect(relsTemplate.totalRelationships).toBe(1);
  });
});
