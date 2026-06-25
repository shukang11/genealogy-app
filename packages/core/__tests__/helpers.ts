/**
 * Shared test helpers for the core package.
 *
 * Consolidates factory functions that were previously duplicated across
 * multiple test files. One definition per behavior — import from here.
 */

import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Person, Relationship } from "../src/models";
import type { ProjectData, GenerationData } from "../src/types";

// ─── Person ─────────────────────────────────────────────────────────────────

/**
 * Create a minimal Person for testing.
 *
 * @param id        Unique person identifier (e.g. "gen01_zhangsan_001")
 * @param name      Display name
 * @param overrides Optional fields to override or extend the person
 */
export function makePerson(
  id: string,
  name: string,
  overrides: Partial<Person> = {},
): Person {
  return { id, name, ...overrides };
}

// ─── Relationship ───────────────────────────────────────────────────────────

/**
 * Create a minimal Relationship for testing.
 *
 * @param type   Relationship type (e.g. "parent_child", "spouse")
 * @param fields Key-value pairs for relationship-specific fields
 */
export function makeRel(
  type: string,
  fields: Record<string, string>,
): Relationship {
  return { type, ...fields } as unknown as Relationship;
}

// ─── Generation Data ────────────────────────────────────────────────────────

/**
 * Create a minimal GenerationData for testing.
 *
 * @param overrides Optional fields to override defaults
 */
export function makeGen(
  overrides: Partial<GenerationData> = {},
): GenerationData {
  return {
    number: 1,
    dirName: "gen01_test",
    generationName: "test",
    persons: [],
    relationships: [],
    ...overrides,
  };
}

// ─── Project Data ───────────────────────────────────────────────────────────

/**
 * Create a minimal ProjectData for testing.
 *
 * @param generations Array of generation data
 * @param projectPath Optional project root path (default: "/tmp/test")
 * @param projectName Optional project display name (default: "Test Project")
 */
export function makeProject(
  generations: GenerationData[],
  projectPath: string = "/tmp/test",
  projectName: string = "Test Project",
): ProjectData {
  return {
    generations,
    projectPath,
    genealogyConfig: { project: { name: projectName } },
  };
}

// ─── Temp Directory ────────────────────────────────────────────────────────

/**
 * Create a fresh temporary directory for testing.
 *
 * Removes any existing directory at the given name (relative to __tests__/)
 * and creates a new empty one. Returns the absolute path.
 */
export function createTempDir(name: string): string {
  const path = join(import.meta.dir, name);
  rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
  return path;
}

/**
 * Remove a temporary directory created by createTempDir.
 */
export function removeTempDir(path: string): void {
  rmSync(path, { recursive: true, force: true });
}
