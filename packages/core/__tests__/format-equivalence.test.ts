import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { parseProject } from "../src/parser";
import { parseFamily, serializeFamily, validateFamily, writeFamily, type Family } from "../src/family";
import { toFamily } from "../src/legacy-to-family";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

/**
 * 格式等价：同一份谱，旧模型（世代目录 + unions/child_links）与新格式（单文件）必须
 * 表达出同一组关系。
 *
 * 这是重构期的安全网：把两个模型都压成「同一形状的大纲」再比。
 * 大纲只看**关系与展示字段**，不看 id 与文件布局——id 本来就要变。
 */

const FIXTURE = join(import.meta.dir, "../../../fixtures/sample-project");

type Outline = {
  generations: Array<{
    n: number;
    name: string;
    char?: string;
    people: Array<{ name: string; sex: string; rank?: string; zi?: string; born?: string; died?: string; note?: string }>;
    households: string[][];
    children: Record<string, string[]>;
    adopters: Record<string, string[]>;
    marriedOut: Record<string, string>;
  }>;
};

function sortedRecord(record: Record<string, string[]>): Record<string, string[]> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

/** 旧模型 → 大纲。 */
function outlineOld(projectDir: string): Outline {
  const data = parseProject(projectDir);
  const nameOf = new Map<string, string>();
  const namesToId = new Map<string, string>();
  const orderOf = new Map<string, number>();
  for (const gen of data.generations) {
    for (const p of gen.persons) {
      nameOf.set(p.id, p.name);
      namesToId.set(p.name, p.id);
      orderOf.set(p.id, p.birth_order ?? 999);
    }
  }

  return {
    generations: data.generations.map((gen) => {
      const households: string[][] = [];
      const marriedOut: Record<string, string> = {};
      const wivesByHusband = new Map<string, Array<{ name: string; order: number }>>();
      const solo: string[] = [];
      for (const u of gen.unions ?? []) {
        if (u.husband && u.wife) {
          const list = wivesByHusband.get(u.husband) ?? [];
          list.push({ name: nameOf.get(u.wife)!, order: u.order ?? 99 });
          wivesByHusband.set(u.husband, list);
        } else if (u.husband && !u.wife && !u.external_wife) {
          solo.push(u.husband);
        } else if (u.external_husband && u.wife) {
          marriedOut[nameOf.get(u.wife)!] = u.external_husband;
        }
      }
      // 一户 = 丈夫 + 全部配氏（按 order），与新格式的 m 一行对应；
      // 同一丈夫既有「配氏未入册」又有带配氏单元时，归并为一行（多配本就在一行里）
      for (const [husband, wives] of wivesByHusband) {
        households.push([nameOf.get(husband)!, ...wives.sort((a, b) => a.order - b.order).map((w) => w.name)]);
      }
      for (const husbandId of solo) {
        if (wivesByHusband.has(husbandId)) continue;
        households.push([nameOf.get(husbandId)!]);
      }
      const clanOf = (unionId: string) => {
        const u = (gen.unions ?? []).find((x) => x.id === unionId);
        const id = u?.husband ?? u?.wife;
        return id ? nameOf.get(id) : undefined;
      };
      const bucket = (kind: "biological" | "adoptive"): Record<string, string[]> => {
        const ids: Record<string, Array<{ name: string; order: number }>> = {};
        for (const link of gen.childLinks ?? []) {
          if (link.kind !== kind && !(kind === "biological" && link.kind !== "adoptive")) continue;
          const parent = clanOf(link.union);
          if (!parent) continue;
          (ids[parent] ??= []).push({ name: nameOf.get(link.child)!, order: orderOf.get(link.child) ?? 999 });
        }
        // 旧模型的长次存 birth_order；新格式靠数组次序。两边都归一成「按排行」再比
        const out: Record<string, string[]> = {};
        for (const [parent, kids] of Object.entries(ids)) {
          out[parent] = [...kids].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)).map((k) => k.name);
        }
        return out;
      };
      return {
        n: gen.number,
        name: gen.generationName,
        char: gen.character,
        people: gen.persons.map((p) => ({
          name: p.name,
          sex: p.gender ?? "",
          rank: p.birth_order_text?.trim() || undefined,
          zi: p.courtesy_name,
          born: p.birth_text ?? (p.birth_year !== undefined ? String(p.birth_year) : undefined),
          died: p.death_text ?? (p.death_year !== undefined ? String(p.death_year) : undefined),
        })),
        households: households.sort((a, b) => a.join("|").localeCompare(b.join("|"))),
        children: sortedRecord(bucket("biological")),
        adopters: sortedRecord(bucket("adoptive")),
        marriedOut,
      };
    }),
  };
}

/** 新格式 → 大纲。 */
function outlineNew(family: Family): Outline {
  const nameOf = new Map<string, string>();
  for (const gen of family.g) for (const p of gen.p) nameOf.set(p.id, p.name);
  const names = (ids: string[] | undefined) => (ids ?? []).map((id) => nameOf.get(id)!);

  return {
    generations: family.g.map((gen) => {
      const households = (gen.m ?? []).map((row) => row.map((id) => nameOf.get(id)!));
      const toNames = (record: Record<string, string[]> | undefined): Record<string, string[]> =>
        sortedRecord(
          Object.fromEntries(
            Object.entries(record ?? {}).map(([parent, kids]) => [nameOf.get(parent)!, kids.map((k) => nameOf.get(k)!)]),
          ),
        );
      return {
        n: gen.n,
        name: gen.name ?? "",
        char: gen.char,
        people: gen.p.map((p) => ({
          name: p.name,
          sex: p.sex === "f" ? "female" : "male",
          rank: p.rank,
          zi: p.zi,
          born: p.born,
          died: p.died,
        })),
        households: households.sort((a, b) => a.join("|").localeCompare(b.join("|"))),
        children: toNames(gen.c),
        adopters: toNames(gen.a),
        marriedOut: Object.fromEntries(
          Object.entries(gen.o ?? {}).map(([daughter, husband]) => [nameOf.get(daughter)!, husband]),
        ),
      };
    }),
  };
}

describe("新旧格式信息等价", () => {
  test("样例项目转换后，关系与展示字段完全一致", () => {
    const data = parseProject(FIXTURE);
    const { family } = toFamily(data, "sample-project");

    const before = outlineOld(FIXTURE);
    const after = outlineNew(family);

    // note 只在新格式里合并了若干旧字段，比之前先剔除，避免假红
    for (const gen of before.generations) for (const p of gen.people) delete p.note;
    expect(after).toEqual(before);
  });

  test("样例项目转换后仍然通过 4 条校验", () => {
    const data = parseProject(FIXTURE);
    const { family } = toFamily(data, "sample-project");
    expect(validateFamily(family)).toEqual([]);
  });

  test("转换报告把丢掉的旧字段报出来，不静默消失", () => {
    const data = parseProject(FIXTURE);
    const { report } = toFamily(data, "sample-project");
    // 样例项目刻意写了 gaps，新格式不承载，必须出现在 dropped 里
    expect(report.dropped.gaps).toBeGreaterThan(0);
    expect(report.droppedLinks).toBe(0);
    expect(report.after.people).toBe(report.before.people);
  });

  test("拼音撞车（两个不同的人同为 zhangshi）也会得到不同 id", () => {
    const data = {
      projectPath: "",
      genealogyConfig: { project: { name: "撞车夹具" } },
      generations: [
        {
          number: 2,
          dirName: "gen02_第二世",
          generationName: "第二世",
          persons: [
            { id: "gen02_zhangshi_001", name: "张氏", gender: "female" },
            { id: "gen02_zhangshi_002", name: "章氏", gender: "female" },
            { id: "gen02_zhangshu_001", name: "张淑", gender: "female" },
            { id: "gen02_wensheng_001", name: "文昇", gender: "male" },
          ],
          relationships: [],
          unions: [],
          childLinks: [],
        },
      ],
    } as unknown as Parameters<typeof toFamily>[0];

    const { family } = toFamily(data, "撞车夹具");
    const ids = family.g.flatMap((g) => g.p.map((p) => p.id));
    expect(ids).toEqual(["2-zhangshi", "2-zhangshi-2", "2-zhangshu", "2-wensheng"]);
    expect(validateFamily(family).filter((i) => i.message.includes("id 重复"))).toEqual([]);
  });

  test("全项目 id 唯一、引用全能解析（交给 4 条校验把关）", () => {
    const { family } = toFamily(parseProject(FIXTURE), "sample-project");
    const ids = family.g.flatMap((g) => g.p.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(validateFamily(family)).toEqual([]);
  });

  test("单文件写出去再读回来，大纲不变", () => {
    const data = parseProject(FIXTURE);
    const { family } = toFamily(data, "sample-project");
    const dir = mkdtempSync(join(tmpdir(), "genealogy-equivalence-"));
    try {
      const path = join(dir, "family.toml");
      writeFamily(family, path);
      expect(outlineNew(parseFamily(path))).toEqual(outlineNew(family));
      expect(readFileSync(path, "utf8")).toBe(serializeFamily(family));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
