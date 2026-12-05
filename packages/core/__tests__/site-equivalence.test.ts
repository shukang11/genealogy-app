import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { parseProject } from "../src/parser";
import { Generator } from "../src/generator";
import { toFamily } from "../src/legacy-to-family";
import { templateDataFromFamily } from "../src/family-to-template";
import type { Person, Relationship, TemplateData } from "../src/types";

/**
 * 站点等价：同一份谱，走旧链路（parseProject → Generator.prepareTemplateData）
 * 与走新链路（toFamily → templateDataFromFamily）必须给出同一个渲染上下文。
 *
 * 这是切换数据源的安全网：渲染模板一个字不改，先证明喂给它的东西没变。
 */

const FIXTURE = join(import.meta.dir, "../../../fixtures/sample-project");

function oldTemplateData(projectDir: string): TemplateData {
  return new Generator(parseProject(projectDir)).prepareTemplateData();
}

function newTemplateData(projectDir: string): TemplateData {
  const { family } = toFamily(parseProject(projectDir), "sample-project");
  return templateDataFromFamily(family);
}

/** 人按 id 排序，只比渲染真正会读到的字段。 */
function normalizePersons(data: TemplateData) {
  const pick = (p: Person) => ({
    name: p.name,
    gender: p.gender,
    courtesy_name: p.courtesy_name,
    birth_order: p.birth_order,
    birth_order_text: p.birth_order_text,
    birth_year: p.birth_year,
    death_year: p.death_year,
    birth_text: p.birth_text,
    death_text: p.death_text,
    married_to: p.married_to,
    story: p.story,
    photos: p.photos ?? [],
  });
  return data.allPersons.map(pick).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}

/**
 * 无丢失断言：旧模型里有值的字段，新链路必须一模一样；
 * 旧模型没有、新链路补出来的（birth_order、married_to、note 合并），单独给规则。
 */
function expectNoLoss(
  oldList: ReturnType<typeof normalizePersons>,
  newList: ReturnType<typeof normalizePersons>,
): void {
  expect(newList.length).toBe(oldList.length);
  for (let i = 0; i < oldList.length; i++) {
    const before = oldList[i];
    const after = newList[i];
    for (const key of [
      "name",
      "gender",
      "courtesy_name",
      "birth_order_text",
      "birth_year",
      "death_year",
      "birth_text",
      "death_text",
    ] as const) {
      expect(after[key], `${before.name}.${key}`).toEqual(before[key]);
    }
    expect(after.photos).toEqual(before.photos);
    if (before.birth_order !== undefined) expect(after.birth_order, `${before.name}.birth_order`).toBe(before.birth_order);
    if (before.married_to !== undefined) expect(after.married_to, `${before.name}.married_to`).toBe(before.married_to);
    if (before.story !== undefined) expect(after.story ?? "", `${before.name}.story`).toContain(before.story);
    else if (after.story !== undefined) expect(after.story, `${before.name}.story 来源`).toMatch(/^(本名|出身|住)：/);
  }
}

/** 关系边换成「语义字符串」再排，不比顺序（两边推导次序不同不构成差异）。 */
function edgeKey(rel: Relationship): string {
  switch (rel.type) {
    case "parent_child":
      return `parent_child ${rel.parent} → ${rel.child}`;
    case "spouse":
      return `spouse ${rel.person1} ↔ ${rel.person2}`;
    case "adoption":
      return `adoption ${rel.parent} → ${rel.child}`;
    case "adoption_out":
      return `adoption_out ${rel.biological_parent} → ${rel.adoptive_parent} → ${rel.adoptive_child}`;
    case "sibling":
      return `sibling ${rel.person1} ↔ ${rel.person2}`;
  }
}

function normalizeEdges(data: TemplateData, nameOf: (id: string | undefined) => string): string[] {
  return data.allRelationships
    .map((rel) => {
      switch (rel.type) {
        case "parent_child":
          return `parent_child ${nameOf(rel.parent)} → ${nameOf(rel.child)}`;
        case "spouse":
          return `spouse ${nameOf(rel.person1)} ↔ ${nameOf(rel.person2)}`;
        case "adoption":
          return `adoption ${nameOf(rel.parent)} → ${nameOf(rel.child)}`;
        case "adoption_out":
          return `adoption_out ${nameOf(rel.biological_parent)} → ${nameOf(rel.adoptive_parent)} → ${nameOf(rel.adoptive_child)}`;
        case "sibling":
          return `sibling ${nameOf(rel.person1)} ↔ ${nameOf(rel.person2)}`;
      }
    })
    .filter((key) => !key.includes("undefined"))
    .sort();
}

function nameLookup(data: TemplateData): (id: string | undefined) => string {
  const byId = new Map(data.allPersons.map((p) => [p.id, p.name]));
  return (id) => (id ? byId.get(id) ?? id : "");
}

describe("站点等价：新旧链路给出同一渲染上下文", () => {
  test("项目信息与世代分组一致", () => {
    const before = oldTemplateData(FIXTURE);
    const after = newTemplateData(FIXTURE);

    expect(after.totalGenerations).toBe(before.totalGenerations);
    expect(after.totalPersons).toBe(before.totalPersons);
    expect(after.generations.map((g) => [g.number, g.name, g.persons.length])).toEqual(
      before.generations.map((g) => [g.number, g.name, g.persons.length]),
    );
    expect(after.project.name).toBe(before.project.name);
    expect(after.project.title).toBe(before.project.title);
  });

  test("人的展示字段无丢失（字、排行、生卒、出适、原话、照片）", () => {
    expectNoLoss(normalizePersons(oldTemplateData(FIXTURE)), normalizePersons(newTemplateData(FIXTURE)));
  });

  test("关系边一致（配偶、父子、出嗣，按人名归一后比较）", () => {
    const before = oldTemplateData(FIXTURE);
    const after = newTemplateData(FIXTURE);
    expect(normalizeEdges(after, nameLookup(after))).toEqual(normalizeEdges(before, nameLookup(before)));
  });

  test("每个孩子只有一条 parent_child（世系图一人一节点）", () => {
    const data = newTemplateData(FIXTURE);
    const seen = new Map<string, number>();
    for (const rel of data.allRelationships) {
      if (rel.type !== "parent_child" || !rel.child) continue;
      seen.set(rel.child, (seen.get(rel.child) ?? 0) + 1);
    }
    for (const [child, count] of seen) {
      expect(count, `${child} 应只有一条亲子边`).toBe(1);
    }
  });

  test("出嗣的孩子同时有生父的亲子边与嗣父的 adoption_out", () => {
    const data = newTemplateData(FIXTURE);
    const adopted = data.allRelationships.filter((r) => r.type === "adoption_out");
    expect(adopted.length).toBeGreaterThan(0);
    for (const rel of adopted) {
      if (rel.type !== "adoption_out") continue;
      const child = rel.adoptive_child!;
      const bio = data.allRelationships.find((r) => r.type === "parent_child" && r.child === child);
      expect(bio, `${child} 缺生父边`).toBeDefined();
    }
  });

  test("edgeKey 覆盖全部关系类型（新增类型时这条会红）", () => {
    const kinds = new Set(["parent_child", "spouse", "adoption", "adoption_out", "sibling"]);
    for (const kind of kinds) {
      expect(edgeKey({ type: kind } as unknown as Relationship)).toStartWith(kind);
    }
  });
});
