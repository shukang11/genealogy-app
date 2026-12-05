import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseProject } from "../src/parser";
import { Generator } from "../src/generator";
import { Validator } from "../src/validator";
import { toFamily } from "../src/legacy-to-family";
import { familyToProjectData } from "../src/family-to-project";
import { templateDataFromFamily } from "../src/family-to-template";
import { parseFamily, validateFamily, writeFamily, type Family } from "../src/family";
import { TomlDataSource } from "../src/datasource";
import { loadFamily } from "../src/load";

/**
 * 切换期的适配层：`family.toml` → 旧内存形状（`ProjectData`）。
 *
 * 目的很具体：CLI 与维护台一次切到单文件布局，而模板、页面、旧校验器都不用改。
 * 这两条测试保证「切过去之后行为不变」：
 * 1. 适配后再走 `Generator.prepareTemplateData`，与直接 `templateDataFromFamily` 一致；
 * 2. 适配后过旧 `Validator`，与 `validateFamily` 报同一批问题。
 */

const FIXTURE = join(import.meta.dir, "../../../fixtures/sample-project");
let dir: string;
let family: Family;

beforeEach(() => {
  const { family: converted } = toFamily(parseProject(FIXTURE), "sample-project");
  family = converted;
  dir = mkdtempSync(join(tmpdir(), "genealogy-adapter-"));
  writeFamily(family, join(dir, "family.toml"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("family.toml → 旧内存形状", () => {
  test("parseProject 认得 family.toml，产出与适配器一致", () => {
    const viaFile = parseProject(dir);
    const direct = familyToProjectData(family, dir);
    expect(viaFile.generations.map((g) => [g.number, g.persons.length])).toEqual(
      direct.generations.map((g) => [g.number, g.persons.length]),
    );
    expect(viaFile.generations.reduce((n, g) => n + g.unions!.length, 0)).toBe(
      direct.generations.reduce((n, g) => n + g.unions!.length, 0),
    );
  });

  test("适配后再生成模板上下文，与直接转换一致", () => {
    const viaAdapter = new Generator(parseProject(dir)).prepareTemplateData();
    const direct = templateDataFromFamily(parseFamily(join(dir, "family.toml")));
    const byName = (data: typeof viaAdapter) =>
      data.allPersons.map((p) => `${p.name}|${p.gender}|${p.birth_order_text ?? ""}`).sort();
    expect(byName(viaAdapter)).toEqual(byName(direct));
    expect(viaAdapter.totalPersons).toBe(direct.totalPersons);
    expect(viaAdapter.totalGenerations).toBe(direct.totalGenerations);
  });

  test("关系边总数一致（不重复、不丢）", () => {
    const data = familyToProjectData(family, dir);
    const fromAdapter = data.generations.flatMap((g) => g.relationships);
    const direct = templateDataFromFamily(family).allRelationships;
    const key = (rel: { type: string } & Record<string, unknown>) =>
      `${rel.type}|${String(rel.parent ?? rel.person1 ?? rel.biological_parent)}|${String(rel.child ?? rel.person2 ?? rel.adoptive_parent)}`;
    expect(fromAdapter.map(key).sort()).toEqual(direct.map(key).sort());
  });

  test("旧校验器是格式绑定的：family.toml 下它报 L1 缺文件，所以 validate 已切到 validateFamily", () => {
    // L1 查磁盘布局（genealogy.yaml + genNN_* 目录），与数据形状无关；
    // L2/L3 被 L1 门控，因此两边无法对比。这正是 CLI/web 的 validate 改成
    // loadProject + validateFamily 的原因。
    const oldErrors = new Validator(familyToProjectData(family, dir)).validateProject().filter((r) => r.type === "error");
    expect(oldErrors.some((r) => r.message.includes("genealogy.yaml"))).toBe(true);
    expect(validateFamily(parseFamily(join(dir, "family.toml")))).toEqual([]);
  });

  test("单文件布局下写回被明确拒绝，不静默写出第二套格式", async () => {
    const source = new TomlDataSource(dir);
    await expect(source.saveGeneration(1, parseProject(dir).generations[0])).rejects.toThrow(/单文件布局/);
  });

  test("没有 family.toml 时给出可操作的迁移提示", () => {
    const empty = mkdtempSync(join(tmpdir(), "genealogy-empty-"));
    try {
      writeFileSync(join(empty, "genealogy.yaml"), 'project:\n  name: "x"\n', "utf8");
      expect(() => loadFamily(empty)).toThrow(/没有 family.toml.*to-family/s);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
