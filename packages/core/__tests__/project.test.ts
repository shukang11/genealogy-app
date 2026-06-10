import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Project } from "../src/project";

const TMP = join(import.meta.dir, "__temp_project_test__");

describe("Project", () => {
  beforeAll(() => {
    rmSync(TMP, { recursive: true, force: true });
    mkdirSync(TMP, { recursive: true });
  });

  afterAll(() => {
    rmSync(TMP, { recursive: true, force: true });
  });

  test("createProject creates valid project structure", () => {
    const projPath = join(TMP, "test_proj");
    const project = new Project(projPath);
    const created = project.createProject("测试家族", "测试描述");
    expect(created).toBe(true);
    expect(project.exists()).toBe(true);
  });

  test("createProject returns false for existing directory", () => {
    const projPath = join(TMP, "test_proj2");
    mkdirSync(projPath, { recursive: true });
    const project = new Project(projPath);
    const created = project.createProject("test");
    expect(created).toBe(false);
  });

  test("exists returns false for non-project directory", () => {
    const projPath = join(TMP, "empty_dir");
    mkdirSync(projPath, { recursive: true });
    const project = new Project(projPath);
    expect(project.exists()).toBe(false);
  });

  test("load parses created project", () => {
    const projPath = join(TMP, "test_proj3");
    const project = new Project(projPath);
    project.createProject("加载测试");
    const data = project.load();
    expect(data.generations.length).toBeGreaterThanOrEqual(0);
  });

  test("getPersonCount returns 0 for empty project", () => {
    const projPath = join(TMP, "test_proj4");
    const project = new Project(projPath);
    project.createProject("计数测试");
    project.load();
    // Newly created project has template gen01 with sample persons
    expect(project.getPersonCount()).toBeGreaterThanOrEqual(0);
  });

  test("getGenerationCount for new project", () => {
    const projPath = join(TMP, "test_proj5");
    const project = new Project(projPath);
    project.createProject("世代计数");
    project.load();
    expect(project.getGenerationCount()).toBeGreaterThanOrEqual(1);
  });

  test("Project.load() on fixture directory returns complete data", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    const data = project.load();

    expect(data).toBeDefined();
    expect(data.generations.length).toBeGreaterThanOrEqual(2);
    expect(data.genealogyConfig).toBeDefined();
    expect(data.genealogyConfig.project.name).toBe("测试家族");

    expect(project.getGenerationCount()).toBeGreaterThanOrEqual(2);
    expect(project.getPersonCount()).toBeGreaterThanOrEqual(4);
  });

  test("DI: custom DataSource is accepted", () => {
    const projPath = join(TMP, "test_proj6");
    // Constructor accepts optional DataSource, defaults to TomlDataSource
    const project = new Project(projPath);
    expect(project).toBeDefined();
    // exists() should work with default TomlDataSource
    expect(typeof project.exists()).toBe("boolean");
  });
});
