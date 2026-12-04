import { describe, test, expect, afterAll } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Project } from "../src/project";
import { TomlDataSource } from "../src/datasource";
import type { DataSource } from "../src/datasource";
import { createTempDir, removeTempDir } from "./helpers";

const TMP = createTempDir("__temp_project_test__");

describe("Project", () => {
  afterAll(() => {
    removeTempDir(TMP);
  });

  // ── createProject ───────────────────────────────────────────────────────

  test("createProject creates valid project structure", () => {
    const projPath = join(TMP, "valid_proj");
    const project = new Project(projPath);
    const result = project.createProject("测试家族", "测试描述");

    expect(result).toBe(true);
    expect(project.exists()).toBe(true);
    expect(existsSync(join(projPath, "genealogy.yaml"))).toBe(true);

    const entries = readdirSync(projPath);
    const genDir = entries.find((e) => e.startsWith("gen01_"));
    expect(genDir).toBeDefined();
  });

  test("createProject returns false if directory already exists", () => {
    const projPath = join(TMP, "existing_proj");
    mkdirSync(projPath, { recursive: true });
    const project = new Project(projPath);
    const result = project.createProject("test");
    expect(result).toBe(false);
  });

  test("createProject with name and description", () => {
    const projPath = join(TMP, "with_desc");
    const project = new Project(projPath);
    project.createProject("张氏家族", "山东张氏族谱");

    const yamlContent = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(yamlContent).toContain('name: "张氏家族"');
    expect(yamlContent).toContain('description: "山东张氏族谱"');
  });

  test("createProject with empty description", () => {
    const projPath = join(TMP, "no_desc");
    const project = new Project(projPath);
    const result = project.createProject("测试");
    expect(result).toBe(true);

    const yamlContent = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(yamlContent).toContain('name: "测试"');
    // empty description should omit the description line entirely
    expect(yamlContent).not.toContain("description:");
  });

  test("createProject with long name (100+ chars)", () => {
    const longName = "张".repeat(50) + "氏".repeat(50) + "家族"; // 101 chars
    const projPath = join(TMP, "long_name");
    const project = new Project(projPath);
    const result = project.createProject(longName);

    expect(result).toBe(true);
    expect(project.exists()).toBe(true);
  });

  test("createProject with empty name still creates founder gen01 (始祖)", () => {
    const projPath = join(TMP, "empty_name");
    const project = new Project(projPath);
    const result = project.createProject("");
    expect(result).toBe(true);

    const entries = readdirSync(projPath);
    const genDir = entries.find((e) => e.startsWith("gen01_"));
    expect(genDir).toContain("始祖");
  });

  test("createProject gen01 generation_name is 始祖, not the project name", () => {
    const projPath = join(TMP, "founder_name");
    const project = new Project(projPath);
    project.createProject("张氏家族", "测试描述");

    const entries = readdirSync(projPath);
    const genDir = entries.find((e) => e.startsWith("gen01_"))!;
    const toml = readFileSync(join(projPath, genDir, "persons.toml"), "utf-8");
    expect(toml).toContain('generation_name = "始祖"');
    expect(toml).not.toContain('generation_name = "张氏家族"');
  });

  // ── exists ──────────────────────────────────────────────────────────────

  test("exists returns true for valid project dir", () => {
    const projPath = join(TMP, "exists_true");
    const project = new Project(projPath);
    project.createProject("存在测试");
    expect(project.exists()).toBe(true);
  });

  test("exists returns false for non-project dir", () => {
    const projPath = join(TMP, "empty_dir");
    mkdirSync(projPath, { recursive: true });
    const project = new Project(projPath);
    expect(project.exists()).toBe(false);
  });

  // ── load ────────────────────────────────────────────────────────────────

  test("load fixture data correctly", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    const data = project.load();

    expect(data).toBeDefined();
    expect(data.generations.length).toBe(2);
    expect(data.genealogyConfig).toBeDefined();
    expect(data.genealogyConfig.project.name).toBe("测试家族");
  });

  test("load throws for non-existent project", () => {
    const projPath = join(TMP, "nonexistent");
    const project = new Project(projPath);
    expect(() => project.load()).toThrow();
  });

  test("load creates data.generations and data.genealogyConfig on new project", () => {
    const projPath = join(TMP, "new_load");
    const project = new Project(projPath);
    project.createProject("加载测试");
    const data = project.load();

    expect(data.generations).toBeDefined();
    expect(data.generations.length).toBe(1);
    expect(data.genealogyConfig).toBeDefined();
    expect(data.genealogyConfig.project.name).toBe("加载测试");
  });

  // ── Query methods (fixture data) ────────────────────────────────────────

  test("getPersonCount returns correct count for fixture data", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    project.load();

    // gen01: 2 persons + gen02: 3 persons = 5
    expect(project.getPersonCount()).toBe(5);
  });

  test("getGenerationCount returns correct count for fixture data", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    project.load();

    expect(project.getGenerationCount()).toBe(2);
  });

  test("getAllPersons returns all persons across generations", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    project.load();

    const persons = project.getAllPersons();
    expect(persons).toHaveLength(5);

    const ids = persons.map((p) => p.id);
    expect(ids).toContain("gen01_test_001");
    expect(ids).toContain("gen01_test_002");
    expect(ids).toContain("gen02_test_001");
    expect(ids).toContain("gen02_test_002");
    expect(ids).toContain("gen02_test_003");
  });

  test("getAllRelationships returns all relationships across generations", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    project.load();

    const rels = project.getAllRelationships();
    expect(rels).toHaveLength(4); // 由单元派生：gen01 spouse1 + parent_child2，gen02 spouse1

    const spouseRels = rels.filter((r) => r.type === "spouse");
    const pcRels = rels.filter((r) => r.type === "parent_child");
    expect(spouseRels).toHaveLength(2);
    expect(pcRels).toHaveLength(2);
  });

  test("getGenerations returns all generations", () => {
    const fixtureDir = join(import.meta.dir, "__fixtures__");
    const project = new Project(fixtureDir);
    project.load();

    const gens = project.getGenerations();
    expect(gens).toHaveLength(2);

    const dirNames = gens.map((g) => g.dirName).sort();
    expect(dirNames).toEqual(["gen01_第一世", "gen02_第二世"]);
  });

  test("getAllPersons returns empty array without load", () => {
    const projPath = join(TMP, "no_load");
    mkdirSync(projPath, { recursive: true });
    const project = new Project(projPath);

    expect(project.getAllPersons()).toEqual([]);
    expect(project.getAllRelationships()).toEqual([]);
    expect(project.getGenerations()).toEqual([]);
    expect(project.getPersonCount()).toBe(0);
    expect(project.getGenerationCount()).toBe(0);
  });

  // ── DataSource dependency injection ─────────────────────────────────────

  test("constructor accepts custom DataSource", () => {
    const mockDS = {
      listGenerations: async () => [],
      loadGeneration: async (_n: number) => {
        throw new Error("mock: not implemented");
      },
      saveGeneration: async (_n: number, _gen: unknown) => {},
    } satisfies DataSource;

    const projPath = join(TMP, "custom_ds");
    const project = new Project(projPath, mockDS);

    expect(project).toBeDefined();
    expect(project instanceof Project).toBe(true);
    // verify the custom DataSource is stored
    expect((project as Record<string, unknown>).dataSource).toBe(mockDS);
  });

  test("defaults to TomlDataSource if none provided", () => {
    const projPath = join(TMP, "default_ds");
    mkdirSync(projPath, { recursive: true });
    writeFileSync(join(projPath, "genealogy.yaml"), 'project:\n  name: "默认"\n', "utf-8");

    const project = new Project(projPath);
    // exists() works because TomlDataSource checks genealogy.yaml on disk
    expect(project.exists()).toBe(true);
    // verify the injected default is a TomlDataSource
    expect((project as Record<string, unknown>).dataSource).toBeInstanceOf(TomlDataSource);
  });

  // ── updateMetadata ────────────────────────────────────────────────────

  test("updateMetadata rewrites name and description", () => {
    const projPath = join(TMP, "update_meta");
    const project = new Project(projPath);
    project.createProject("旧名", "旧描述");

    const result = project.updateMetadata("新名", "新描述");
    expect(result).toBe(true);

    const yaml = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(yaml).toContain('name: "新名"');
    expect(yaml).toContain('description: "新描述"');
  });

  test("updateMetadata sets and clears the optional cover title", () => {
    const projPath = join(TMP, "update_meta_title");
    const project = new Project(projPath);
    project.createProject("demo_project");

    expect(project.updateMetadata("demo_project", "", "张氏族谱")).toBe(true);
    const withTitle = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(withTitle).toContain('title: "张氏族谱"');

    // 传空串清除谱题（缺省回退 name），整行移除
    expect(project.updateMetadata("demo_project", "", "")).toBe(true);
    const cleared = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(cleared).not.toContain("title:");
    expect(cleared).toContain('name: "demo_project"');
  });

  test("updateMetadata without title keeps existing title untouched", () => {
    const projPath = join(TMP, "update_meta_title_keep");
    const project = new Project(projPath);
    project.createProject("工程名", "旧描述");
    project.updateMetadata("工程名", "旧描述", "张氏族谱");

    // 不带 title 参数 → 保留
    project.updateMetadata("工程名", "新描述");
    const yaml = readFileSync(join(projPath, "genealogy.yaml"), "utf-8");
    expect(yaml).toContain('title: "张氏族谱"');
    expect(yaml).toContain('description: "新描述"');
  });

  test("updateMetadata preserves the output section", () => {
    const projPath = join(TMP, "update_meta_out");
    const project = new Project(projPath);
    project.createProject("名");
    // customize the output section, then update only metadata
    const yamlPath = join(projPath, "genealogy.yaml");
    const custom = readFileSync(yamlPath, "utf-8").replace(
      'template: "modern"',
      'template: "generation"',
    );
    writeFileSync(yamlPath, custom, "utf-8");

    project.updateMetadata("新名");
    const yaml = readFileSync(yamlPath, "utf-8");
    expect(yaml).toContain('template: "generation"');
    expect(yaml).toContain('name: "新名"');
  });

  test("updateMetadata returns false when project does not exist", () => {
    const project = new Project(join(TMP, "no_such_project_dir"));
    expect(project.updateMetadata("x")).toBe(false);
  });

  // ── deleteProject ─────────────────────────────────────────────────────

  test("deleteProject removes the project directory", () => {
    const projPath = join(TMP, "del_proj");
    const project = new Project(projPath);
    project.createProject("要删除");

    expect(project.deleteProject()).toBe(true);
    expect(existsSync(projPath)).toBe(false);
    expect(project.exists()).toBe(false);
  });

  test("deleteProject returns false when project does not exist", () => {
    const project = new Project(join(TMP, "no_such_project_del"));
    expect(project.deleteProject()).toBe(false);
  });
});
