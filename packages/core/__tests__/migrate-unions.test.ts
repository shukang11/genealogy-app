import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { Validator } from "../src/validator";
import { parseProject } from "../src/parser";
import { hasLegacyRelationships, migrateProject, writeMigratedProject } from "../src/migrate-unions";

/**
 * 迁移脚本的接缝：旧格式项目目录 → 单元模型项目目录 + 校验结果。
 *
 * 夹具刻意做小，但把真实数据里出现过的形状都塞进去：多配、母氏未注明、
 * 出嗣、女儿外嫁、注释里的人工标注、以及无父的男丁。
 */

const GEN1 = `
[meta]
generation_name = "始祖"

[[persons]]
id = "gen01_jia_001"
name = "甲"
gender = "male"

[[persons]]
id = "gen01_wang_001"
name = "王氏"
gender = "female"

[[persons]]
id = "gen01_li_001"
name = "李氏"
gender = "female"

[[persons]]
id = "gen01_yi_001"
name = "乙"
gender = "male"
`;

const GEN2 = `
[meta]
generation_name = "第二世"

[[persons]]
id = "gen02_bing_001"
name = "丙"
gender = "male"
birth_order = 1
birth_order_text = "长子"

[[persons]]
id = "gen02_ding_001"
name = "丁"
gender = "male"
birth_order = 2
birth_order_text = "次子"

[[persons]]
id = "gen02_wu_001"
name = "戊"
gender = "male"
birth_order = 3
birth_order_text = "三子"

[[persons]]
id = "gen02_ji_001"
name = "己"
gender = "male"
birth_order = 4
birth_order_text = "四子"

[[persons]]
id = "gen02_mei_001"
name = "梅"
gender = "female"
birth_order_text = "长女"
married_to = "适小王村王三"

# daughter-of gen01_jia_001 梅
[[persons]]
id = "gen02_mei2_001"
name = "兰"
gender = "female"
birth_order_text = "次女"

[[relationships]]
type = "spouse"
person1 = "gen01_jia_001"
person2 = "gen01_wang_001"

[[relationships]]
type = "spouse"
person1 = "gen01_jia_001"
person2 = "gen01_li_001"

[[relationships]]
type = "parent_child"
parent = "gen01_jia_001"
child = "gen02_bing_001"

[[relationships]]
type = "parent_child"
parent = "gen01_li_001"
child = "gen02_bing_001"

[[relationships]]
type = "parent_child"
parent = "gen01_jia_001"
child = "gen02_ding_001"

[[relationships]]
type = "parent_child"
parent = "gen01_jia_001"
child = "gen02_mei_001"

[[relationships]]
type = "parent_child"
parent = "gen01_jia_001"
child = "gen02_mei2_001"

[[relationships]]
type = "parent_child"
parent = "gen01_jia_001"
child = "gen02_wu_001"

[[relationships]]
type = "parent_child"
parent = "gen01_wang_001"
child = "gen02_wu_001"

[[relationships]]
type = "adoption_out"
biological_parent = "gen01_jia_001"
adoptive_parent = "gen01_yi_001"
adoptive_child = "gen02_wu_001"
notes = "戊出嗣乙"
`;

let projectDir: string;

function writeGen(dir: string, name: string, body: string): void {
  mkdirSync(join(dir, name), { recursive: true });
  writeFileSync(join(dir, name, "persons.toml"), body.trimStart(), "utf8");
}

function readGen(dir: string, name: string): Record<string, any> {
  return parseToml(readFileSync(join(dir, name, "persons.toml"), "utf8")) as Record<string, any>;
}

beforeEach(() => {
  const base = mkdtempSync(join(tmpdir(), "genealogy-migrate-"));
  projectDir = join(base, "proj");
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(join(projectDir, "genealogy.yaml"), 'project:\n  name: "迁移夹具"\n  description: "test"\n', "utf8");
  writeGen(projectDir, "gen01_始祖", GEN1);
  writeGen(projectDir, "gen02_第二世", GEN2);
});

afterEach(() => {
  rmSync(join(projectDir, ".."), { recursive: true, force: true });
});

describe("旧关系边 → 婚配单元", () => {
  test("spouse 边按配氏出现次序给 order", () => {
    const migrated = migrateProject(projectDir);
    const unions = migrated.unions.filter((u) => u.husband === "gen01_jia_001");
    expect(unions.map((u) => `${u.wife}:${u.order}`)).toEqual(["gen01_wang_001:1", "gen01_li_001:2"]);
    expect(unions.every((u) => u.kind === "marriage")).toBe(true);
  });

  test("父+母两条父边挂到这对配偶的单元，两条边只产出一条 biological", () => {
    const migrated = migrateProject(projectDir);
    const links = migrated.links.filter((l) => l.child === "gen02_bing_001");
    expect(links).toHaveLength(1);
    expect(links[0].kind).toBe("biological");
    const union = migrated.unions.find((u) => u.id === links[0].union)!;
    expect(union.husband).toBe("gen01_jia_001");
    expect(union.wife).toBe("gen01_li_001");
  });

  test("只有父边且父有多配：挂到 order 最小的单元并标注推断", () => {
    const migrated = migrateProject(projectDir);
    const link = migrated.links.find((l) => l.child === "gen02_ding_001")!;
    const union = migrated.unions.find((u) => u.id === link.union)!;
    expect(union.wife).toBe("gen01_wang_001");
    expect(union.order).toBe(1);
    expect(link.notes).toBe("谱未注明母氏，暂挂元配（迁移推断）");
    expect(migrated.report.assumed.unknownMother.map((x) => x.child)).toEqual([
      "gen02_ding_001",
      "gen02_mei_001",
      "gen02_mei2_001",
    ]);
  });

  test("adoption_out 变成嗣父那份 adoptive 挂靠，生父的 biological 保留", () => {
    const migrated = migrateProject(projectDir);
    const all = migrated.links.filter((l) => l.child === "gen02_wu_001");
    expect(all.map((l) => l.kind).sort()).toEqual(["adoptive", "biological"]);
    const adoptive = all.find((l) => l.kind === "adoptive")!;
    expect(migrated.unions.find((u) => u.id === adoptive.union)!.husband).toBe("gen01_yi_001");
    expect(adoptive.notes).toBe("戊出嗣乙");
    expect(migrated.report.assumed.adoptionMismatch).toEqual([]);
  });

  test("married_to 变成 married_out 单元，外族丈夫去掉「适」字", () => {
    const migrated = migrateProject(projectDir);
    const union = migrated.unions.find((u) => u.kind === "married_out")!;
    expect(union.wife).toBe("gen02_mei_001");
    expect(union.external_husband).toBe("小王村王三");
    expect(union.husband).toBeUndefined();
  });

  test("# daughter-of 注释只计数丢弃，不重复建边", () => {
    const migrated = migrateProject(projectDir);
    expect(migrated.report.droppedComments.map((c) => c.text)).toEqual(["daughter-of gen01_jia_001 梅"]);
    expect(migrated.links.filter((l) => l.child === "gen02_mei2_001")).toHaveLength(1);
  });

  test("对账：每条旧边都有去处，弃边为 0", () => {
    const migrated = migrateProject(projectDir);
    expect(migrated.report.dropped).toEqual({ spouse: 2, parent_child: 7, adoption_out: 1 });
    expect(migrated.report.created.unions).toEqual({ marriage: 3, married_out: 1 });
    expect(migrated.report.created.childLinks).toEqual({ biological: 5, adoptive: 1 });
    expect(migrated.report.persons).toBe(10);
  });

  test("无父的男丁进报告，不臆造 gaps: parent", () => {
    const migrated = migrateProject(projectDir);
    expect(migrated.report.assumed.fatherless.map((p) => p.id)).toEqual(["gen02_ji_001"]);
  });
});

describe("写盘与幂等", () => {
  test("重写后项目能被解析、校验只剩待复核的红点", () => {
    const migrated = migrateProject(projectDir);
    writeMigratedProject(projectDir, migrated);

    expect(hasLegacyRelationships(projectDir)).toBe(false);

    const gen1 = readGen(projectDir, "gen01_始祖");
    expect(gen1.unions.map((u: any) => u.wife)).toEqual(["gen01_wang_001", "gen01_li_001", undefined]);
    // 子女挂靠写在父辈那一代的文件里：5 条 biological + 1 条 adoptive
    expect(gen1.child_links).toHaveLength(6);

    const gen2 = readGen(projectDir, "gen02_第二世");
    // married_to 已删，其余字段原样
    const mei = gen2.persons.find((p: any) => p.id === "gen02_mei_001");
    expect(mei.married_to).toBeUndefined();
    expect(mei.birth_order_text).toBe("长女");
    expect(gen2.unions.some((u: any) => u.kind === "married_out")).toBe(true);

    const data = parseProject(projectDir);
    const results = new Validator(data).validateProject();
    const errors = results.filter((r) => r.type === "error");
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("己");
    expect(errors[0].message).toContain("缺少父节点");
  });

  test("写盘前先备份到 <project>.pre-unions", () => {
    const migrated = migrateProject(projectDir);
    const { backupDir } = writeMigratedProject(projectDir, migrated);
    expect(existsSync(backupDir)).toBe(true);
    expect(hasLegacyRelationships(backupDir)).toBe(true);
  });

  test("已迁移的项目拒绝重写（防止把 unions 洗空）", () => {
    const migrated = migrateProject(projectDir);
    writeMigratedProject(projectDir, migrated);
    expect(() => writeMigratedProject(projectDir, migrateProject(projectDir))).toThrow(/幂等保护/);
  });
});
