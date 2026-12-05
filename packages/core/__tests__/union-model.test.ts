/**
 * 婚配单元模型（unions / child_links）的约束测试。
 *
 * 接缝：Validator.validateUnionModel()（纯数据入参，不依赖磁盘）
 *       + 一条 parseProject → validateProject 的集成用例。
 */
import { describe, test, expect, afterAll } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Validator } from "../src/validator";
import { parseProject } from "../src/parser";
import { UnionSchema, ChildLinkSchema, PersonSchema } from "../src/models";
import type { Person, Union, ChildLink } from "../src/models";
import type { GenerationData } from "../src/types";
import { makePerson, makeGen, makeProject } from "./helpers";

const tempDirs: string[] = [];
afterAll(() => {
  for (const d of tempDirs) if (d) rmSync(d, { recursive: true, force: true });
});

function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "genealogy-union-"));
  tempDirs.push(d);
  return d;
}

// ── 构造器 ─────────────────────────────────────────────────────────────────

function person(id: string, name: string, extra: Partial<Person> = {}): Person {
  return makePerson(id, name, { gender: "male", ...extra });
}

function union(id: string, extra: Partial<Union> = {}): Union {
  return { id, ...extra } as Union;
}

function link(unionId: string, child: string, kind: ChildLink["kind"] = "biological"): ChildLink {
  return { union: unionId, child, kind };
}

function gen(number: number, persons: Person[], unions: Union[] = [], childLinks: ChildLink[] = []): GenerationData {
  return makeGen({ number, dirName: `gen${String(number).padStart(2, "0")}_第${number}世`, persons, unions, childLinks });
}

function errorsOf(generations: GenerationData[]) {
  return new Validator(makeProject(generations)).validateUnionModel().filter((r) => r.type === "error");
}

function warningsOf(generations: GenerationData[]) {
  return new Validator(makeProject(generations)).validateUnionModel().filter((r) => r.type === "warning");
}

/** 一棵健康的两代树：祖父 + 配氏 → 一子 */
function healthyTree() {
  const g1 = gen(
    1,
    [person("gen01_zu_001", "光祖"), person("gen01_zhou_001", "周氏", { gender: "female" })],
    [union("u_0001", { husband: "gen01_zu_001", wife: "gen01_zhou_001", order: 1 })],
    [link("u_0001", "gen02_wen_001")],
  );
  const g2 = gen(2, [person("gen02_wen_001", "文昇")]);
  return [g1, g2];
}

// ── Schema 层 ─────────────────────────────────────────────────────────────

describe("UnionSchema", () => {
  test("接受一对本族配偶", () => {
    expect(UnionSchema.safeParse({ id: "u_1", husband: "a", wife: "b", order: 1 }).success).toBe(true);
  });

  test("拒绝两方同一人", () => {
    expect(UnionSchema.safeParse({ id: "u_1", husband: "a", wife: "a" }).success).toBe(false);
  });

  test("拒绝双方都是外族（至少一方本族）", () => {
    expect(UnionSchema.safeParse({ id: "u_1", external_husband: "王氏", external_wife: "李氏" }).success).toBe(false);
  });

  test("拒绝 husband 与 external_husband 并存", () => {
    expect(UnionSchema.safeParse({ id: "u_1", husband: "a", external_husband: "王氏" }).success).toBe(false);
  });
});

describe("ChildLinkSchema", () => {
  test("kind 必须是枚举值", () => {
    expect(ChildLinkSchema.safeParse({ union: "u_1", child: "c", kind: "adopted" }).success).toBe(false);
    expect(ChildLinkSchema.safeParse({ union: "u_1", child: "c", kind: "adoptive" }).success).toBe(true);
  });
});

describe("PersonSchema 新字段", () => {
  test("gaps / status 只接受枚举内的值", () => {
    expect(PersonSchema.safeParse({ id: "gen01_a_001", name: "甲", gender: "male", gaps: ["dates"] }).success).toBe(true);
    expect(PersonSchema.safeParse({ id: "gen01_a_001", name: "甲", gender: "male", gaps: ["unknown_thing"] }).success).toBe(false);
    expect(PersonSchema.safeParse({ id: "gen01_a_001", name: "甲", gender: "male", status: ["only_name", "no_heirs"] }).success).toBe(true);
    expect(PersonSchema.safeParse({ id: "gen01_a_001", name: "甲", gender: "male", status: ["banana"] }).success).toBe(false);
  });
});

// ── 语义层 ─────────────────────────────────────────────────────────────────

describe("Validator.validateUnionModel", () => {
  test("健康的树没有 error", () => {
    expect(errorsOf(healthyTree())).toEqual([]);
  });

  test("一个孩子两条 biological → error", () => {
    const [g1, g2] = healthyTree();
    g1.unions!.push(union("u_0002", { husband: "gen01_zu_001", order: 2 }));
    g1.childLinks!.push(link("u_0002", "gen02_wen_001", "biological"));
    const errs = errorsOf([g1, g2]);
    expect(errs.some((e) => e.message.includes("2 条 biological"))).toBe(true);
  });

  test("兼祧：两条 adoptive 合法", () => {
    const [g1, g2] = healthyTree();
    g1.unions!.push(union("u_0002", { husband: "gen01_zu_001", order: 2 }));
    g1.childLinks!.push(link("u_0002", "gen02_wen_001", "adoptive"));
    expect(errorsOf([g1, g2])).toEqual([]);
  });

  test("单元引用不存在的人物 → error", () => {
    const [g1, g2] = healthyTree();
    g1.unions!.push(union("u_0003", { husband: "gen01_ghost_001" }));
    expect(errorsOf([g1, g2]).some((e) => e.message.includes("引用的人物不存在"))).toBe(true);
  });

  test("挂靠指向不存在的单元 → error", () => {
    const [g1, g2] = healthyTree();
    g1.childLinks!.push(link("u_9999", "gen02_wen_001", "adoptive"));
    expect(errorsOf([g1, g2]).some((e) => e.message.includes("不存在的单元"))).toBe(true);
  });

  test("跨世代挂靠 → error", () => {
    const [g1] = healthyTree();
    const g3 = gen(3, [person("gen03_sun_001", "孙")]);
    // g1 的单元挂到第 3 世的人 → 应为第 2 世
    g1.childLinks!.push(link("u_0001", "gen03_sun_001", "adoptive"));
    const errs = errorsOf([g1, gen(2, [person("gen02_wen_001", "文昇")], [], []), g3]);
    expect(errs.some((e) => e.message.includes("的世代应为第2世"))).toBe(true);
  });

  test("非根缺父且未登记 → error", () => {
    const tree = healthyTree();
    tree[0].childLinks = []; // 断开父子
    expect(errorsOf(tree).some((e) => e.message.includes("未登记 gaps: parent"))).toBe(true);
  });

  test("非根缺父但登记 gaps: parent → warning（黄点）", () => {
    const tree = healthyTree();
    tree[0].childLinks = [];
    tree[1].persons[0].gaps = ["parent"];
    expect(errorsOf(tree)).toEqual([]);
    expect(warningsOf(tree).some((w) => w.message.includes("已登记为缺失"))).toBe(true);
  });

  test("有父却登记 gaps: parent → error", () => {
    const tree = healthyTree();
    tree[1].persons[0].gaps = ["parent"];
    expect(errorsOf(tree).some((e) => e.message.includes("有父却登记"))).toBe(true);
  });

  test("登记 gaps: dates 但已有生卒 → error", () => {
    const tree = healthyTree();
    tree[1].persons[0].gaps = ["dates"];
    tree[1].persons[0].birth_text = "光緒甲辰";
    expect(errorsOf(tree).some((e) => e.message.includes("已有生卒数据"))).toBe(true);
  });

  test("登记 gaps: spouse 但已有单元 → error", () => {
    const tree = healthyTree();
    tree[0].persons[0].gaps = ["spouse"];
    expect(errorsOf(tree).some((e) => e.message.includes("已有婚配单元"))).toBe(true);
  });

  test("外族单元带子女 → error", () => {
    const g1 = gen(
      1,
      [person("gen01_zu_001", "光祖"), person("gen01_nv_001", "长女", { gender: "female" })],
      [union("u_0100", { wife: "gen01_nv_001", external_husband: "毛门村王彬", kind: "married_out" })],
      [link("u_0100", "gen02_wen_001")],
    );
    const g2 = gen(2, [person("gen02_wen_001", "文昇")]);
    expect(errorsOf([g1, g2]).some((e) => e.message.includes("外族单元"))).toBe(true);
  });

  test("同一人两个单元 order 重复 → error", () => {
    const [g1, g2] = healthyTree();
    g1.unions!.push(union("u_0002", { husband: "gen01_zu_001", order: 1 }));
    expect(errorsOf([g1, g2]).some((e) => e.message.includes("order=1"))).toBe(true);
  });

  test("同一对配偶重复建单元 → error", () => {
    const [g1, g2] = healthyTree();
    g1.unions!.push(union("u_0002", { husband: "gen01_zu_001", wife: "gen01_zhou_001", order: 2 }));
    expect(errorsOf([g1, g2]).some((e) => e.message.includes("重复建单元"))).toBe(true);
  });
});

// ── 集成：磁盘 → 解析 → 校验 ───────────────────────────────────────────────

describe("deriveRelationships（自建样例项目）", () => {
  test("单元形状能推出渲染需要的边，且兼祧生成多条出嗣", async () => {
    const { deriveRelationships } = await import("../src/union-derive");
    const data = parseProject("fixtures/sample-project");
    const { relationships, warnings } = deriveRelationships(data.generations);
    const count = (t: string) => relationships.filter((r) => (r as { type: string }).type === t).length;

    expect(warnings).toEqual([]);
    expect(count("spouse")).toBe(9); // 10 个单元，其中外嫁单元没有在册配偶
    expect(count("parent_child")).toBe(14); // 每个孩子一条落位边（含只有继养而落位到嗣父的）
    expect(count("adoption_out")).toBe(3); // 守荣 1 + 玉印兼祧 2

    const yuyin = relationships.filter(
      (r) => (r as { type: string }).type === "adoption_out" && (r as { adoptive_child: string }).adoptive_child === "gen05_yuyin_001",
    );
    expect(yuyin.length).toBe(2);
    expect(new Set(yuyin.map((r) => (r as { adoptive_parent: string }).adoptive_parent)).size).toBe(2);
  });

  test("每个孩子只有一条落位边（世系图不会重复画人）", async () => {
    const { deriveRelationships } = await import("../src/union-derive");
    const data = parseProject("fixtures/sample-project");
    const { relationships } = deriveRelationships(data.generations);

    const parentsByChild = new Map<string, string[]>();
    for (const r of relationships) {
      if (r.type !== "parent_child") continue;
      const list = parentsByChild.get(r.child!) ?? [];
      list.push(r.parent);
      parentsByChild.set(r.child!, list);
    }

    const duplicated = [...parentsByChild].filter(([, parents]) => parents.length > 1);
    expect(duplicated).toEqual([]);

    // 喵入配氏不要求父边（她们在本谱无父母）；其余非始祖世的人必须恰好一条
    const marriedIn = new Set<string>();
    for (const gen of data.generations) {
      for (const u of gen.unions ?? []) {
        if ((u.kind ?? "marriage") === "married_out") {
          if (u.husband) marriedIn.add(u.husband);
        } else if (u.wife) {
          marriedIn.add(u.wife);
        }
      }
    }
    for (const gen of data.generations) {
      if (gen.number === 1) continue;
      for (const p of gen.persons) {
        if (marriedIn.has(p.id)) continue;
        expect(parentsByChild.has(p.id)).toBe(true);
      }
    }
  });
});

describe("parseProject 读取 unions / child_links", () => {
  test("从 TOML 解析出单元与挂靠，且校验只报可解释的结果", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "genealogy.yaml"), 'project:\n  name: "t"\n', "utf-8");
    const g1 = join(dir, "gen01_始祖");
    mkdirSync(g1, { recursive: true });
    writeFileSync(
      join(g1, "persons.toml"),
      [
        "[meta]",
        'generation_name = "始祖"',
        "",
        "[[persons]]",
        'id = "gen01_zu_001"',
        'name = "光祖"',
        'gender = "male"',
        "",
        "[[persons]]",
        'id = "gen01_zhou_001"',
        'name = "周氏"',
        'gender = "female"',
        'gaps = ["given_name", "origin", "dates"]',
        "",
        "[[unions]]",
        'id = "u_0001"',
        'husband = "gen01_zu_001"',
        'wife = "gen01_zhou_001"',
        "order = 1",
        "",
        "[[child_links]]",
        'union = "u_0001"',
        'child = "gen02_wen_001"',
        'kind = "biological"',
        "",
      ].join("\n"),
      "utf-8",
    );
    const g2 = join(dir, "gen02_第二世");
    mkdirSync(g2, { recursive: true });
    writeFileSync(
      join(g2, "persons.toml"),
      ["[meta]", 'generation_name = "第二世"', "", "[[persons]]", 'id = "gen02_wen_001"', 'name = "文昇"', 'gender = "male"', ""].join("\n"),
      "utf-8",
    );

    const data = parseProject(dir);
    const g1Data = data.generations.find((g) => g.number === 1)!;
    expect(g1Data.unions?.length).toBe(1);
    expect(g1Data.unions?.[0].husband).toBe("gen01_zu_001");
    expect(g1Data.childLinks?.[0].kind).toBe("biological");

    const results = new Validator(data).validateProject();
    const unionErrors = results.filter((r) => r.type === "error" && /单元|挂靠|父节点|gaps/.test(r.message));
    expect(unionErrors).toEqual([]);
  });
});
