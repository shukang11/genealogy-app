import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FamilyParseError,
  addPerson,
  editPerson,
  parseFamily,
  removePerson,
  saveFamily,
  serializeFamily,
  validateFamily,
  writeFamily,
  type Family,
} from "../../src/core";
import { mutate } from "../../src/cli/io";
import { renderGenerationTemplate, renderPdfTemplate } from "../../src/renderer";

/** 确定性伪随机数（Mulberry32），保证基于属性的测试可复现。 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFamily(): Family {
  return {
    name: "不变量夹具",
    title: "不变量谱",
    version: "0.1.0",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-a", name: "甲", sex: "m" },
          { id: "1-b", name: "王氏", sex: "f" },
        ],
        m: [["1-a", "1-b"]],
        c: { "1-a": ["2-a", "2-b"] },
      },
      {
        n: 2,
        name: "第二世",
        p: [
          { id: "2-a", name: "乙", sex: "m" },
          { id: "2-b", name: "丙", sex: "m" },
          { id: "2-c", name: "李氏", sex: "f" },
        ],
      },
    ],
  };
}

const errorMessages = (family: Family): string[] =>
  validateFamily(family)
    .filter((issue) => issue.level === "error")
    .map((issue) => issue.message);

describe("P0 回归测试：不变量与边界防护", () => {
  test("attachSpouse：未婚配女性挂到已有户主的丈夫时，应追加进同一户而非新开一户", () => {
    const withSecondWife = addPerson(seedFamily(), { name: "赵氏", sex: "f", gen: 1 });
    const next = editPerson(withSecondWife.family, withSecondWife.id, { addSpouse: "1-a" });
    expect(next.g[0]!.m).toEqual([["1-a", "1-b", withSecondWife.id]]);
    expect(errorMessages(next)).toEqual([]);
  });

  test("editPerson：同时传 addSpouse 与 order 时，两个动作都生效", () => {
    const next = editPerson(seedFamily(), "2-b", { addSpouse: "2-c", order: 1 });
    expect(next.g[1]!.m).toEqual([["2-b", "2-c"]]);
    expect(next.g[0]!.c!["1-a"]).toEqual(["2-b", "2-a"]);
    expect(errorMessages(next)).toEqual([]);
  });

  test("editPerson：同时新建配偶与调序时，不吞掉 order", () => {
    const next = editPerson(seedFamily(), "2-b", { addSpouse: "赵氏", order: 1 });
    expect(next.g[1]!.m?.length).toBe(1);
    expect(next.g[0]!.c!["1-a"]).toEqual(["2-b", "2-a"]);
    expect(errorMessages(next)).toEqual([]);
  });

  test("editPerson：挂有亲生子女的男性不能改成女性", () => {
    const unmarriedFather = editPerson(seedFamily(), "1-a", { removeSpouse: "1-b" });
    expect(() => editPerson(unmarriedFather, "1-a", { sex: "f" })).toThrow(/亲生子女/);
  });

  test("parseFamily：拒绝结构损坏的 m / c / a / o", () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-parse-guard-"));
    const file = join(dir, "family.toml");
    try {
      const badCases = [
        'name = "x"\n[[g]]\nn = 1\np = [{ id = "1-a", name = "甲", sex = "m" }]\nc = "bad"\n',
        'name = "x"\n[[g]]\nn = 1\np = [{ id = "1-a", name = "甲", sex = "m" }]\nc = { "1-a" = "not-array" }\n',
        'name = "x"\n[[g]]\nn = 1\np = [{ id = "1-a", name = "甲", sex = "m" }]\na = { "1-a" = [123] }\n',
        'name = "x"\n[[g]]\nn = 1\np = [{ id = "1-a", name = "甲", sex = "m" }]\no = { "1-a" = 42 }\n',
        'name = "x"\n[[g]]\nn = 1\np = [{ id = "1-a", name = "甲", sex = "m" }]\nm = [[123, 456]]\n',
      ];
      for (const content of badCases) {
        writeFileSync(file, content, "utf8");
        expect(() => parseFamily(file)).toThrow(FamilyParseError);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("editPerson：禁止把自己设为自己的父亲或嗣父", () => {
    expect(() => editPerson(seedFamily(), "2-a", { father: "2-a" })).toThrow(/自己/);
    expect(() => editPerson(seedFamily(), "2-a", { adoptFather: "2-a" })).toThrow(/自己/);
  });

  test("validateFamily：允许单人婚配行（按 SPEC.md §2 表示配氏未入册），同时抓出跨世挂靠键", () => {
    const validSingle = seedFamily();
    validSingle.g[1]!.m = [["2-a"]];
    expect(errorMessages(validSingle)).toEqual([]);

    const invalidCrossGen = seedFamily();
    invalidCrossGen.g[1]!.c = { "1-a": [] };
    invalidCrossGen.g[1]!.o = { "1-b": "外族" };
    const messages = errorMessages(invalidCrossGen);
    expect(messages.some((m) => m.includes("子女栏的父亲不在第 2 世"))).toBe(true);
    expect(messages.some((m) => m.includes("外嫁记录不在第 2 世"))).toBe(true);
  });

  test("renderPage：内联 familyData 转义 </script> 防止脚本截断", () => {
    const family = seedFamily();
    family.g[0]!.p[0]!.note = "备注含 </script><script>alert(1)</script>";
    const html = renderGenerationTemplate(family);
    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).toContain("\\u003c/script>");
  });

  test("renderPdfTemplate：谱题含 $& 不触发 replace 误替换", () => {
    const family = seedFamily();
    family.title = "张氏$&谱";
    const html = renderPdfTemplate(family);
    expect(html).toContain('content: "《张氏$&谱》"');
    expect(html).not.toContain("{{HEADER_TITLE}}");
  });

  test("cli mutate：写操作若破坏合法数据的不变量则中止落盘", () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-mutate-guard-"));
    try {
      saveFamily(seedFamily(), dir);
      const before = readFileSync(join(dir, "family.toml"), "utf8");
      const errors: string[] = [];
      const result = mutate(
        { cwd: dir, log: () => {}, error: (m = "") => errors.push(m) },
        (f) => ({
          ...f,
          g: f.g.map((gen, idx) => (idx === 0 ? { ...gen, m: [["1-a", "1-b"], ["1-a", "1-b"]] } : gen)),
        }),
      );
      expect(result).toBeUndefined();
      expect(errors.some((m) => m.includes("内部不变量被破坏"))).toBe(true);
      expect(readFileSync(join(dir, "family.toml"), "utf8")).toBe(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("基于属性的测试（PBT）：写操作闭环与序列化往返不变量", () => {
  test("随机操作序列（add / edit / rm）：每次成功写入后 validateFamily 必无 error，且序列化往返一致", () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-pbt-"));
    const file = join(dir, "family.toml");
    const rand = mulberry32(20261210);
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
    const names = ["明", "德", "仁", "义", "礼", "智", "信", "张氏", "李氏", "赵氏", "淑贞", "桂兰"];

    try {
      for (let trial = 0; trial < 20; trial++) {
        let family: Family = {
          name: `pbt-${trial}`,
          title: `随机谱 ${trial}`,
          version: "0.1.0",
          g: [{ n: 1, name: "始祖", p: [{ id: "1-root", name: "始祖公", sex: "m" }] }],
        };

        for (let step = 0; step < 30; step++) {
          const all = family.g.flatMap((gen) => gen.p.map((person) => ({ gen, person })));
          const op = Math.floor(rand() * 5);

          try {
            if (op === 0 || all.length === 0) {
              // add with father / spouse / adoptFather / gen
              const mode = Math.floor(rand() * 4);
              const name = `${pick(names)}${step}`;
              if (mode === 0 && all.length > 0) {
                family = addPerson(family, {
                  name,
                  sex: rand() < 0.5 ? "m" : "f",
                  father: pick(all).person.id,
                  note: rand() < 0.2 ? "含 </script> 与引号 \"测试\"" : undefined,
                }).family;
              } else if (mode === 1 && all.length > 0) {
                family = addPerson(family, { name, spouse: pick(all).person.id }).family;
              } else if (mode === 2 && all.length > 0) {
                family = addPerson(family, { name, adoptFather: pick(all).person.id }).family;
              } else {
                family = addPerson(family, {
                  name,
                  sex: rand() < 0.5 ? "m" : "f",
                  gen: 1 + Math.floor(rand() * 4),
                  marriedOut: rand() < 0.3 ? "外村王氏" : undefined,
                }).family;
              }
            } else if (op === 1) {
              // edit fields + sex + marriedOut
              const target = pick(all).person.id;
              family = editPerson(family, target, {
                zi: rand() < 0.5 ? `字${step}` : "",
                sex: rand() < 0.4 ? (rand() < 0.5 ? "m" : "f") : undefined,
                marriedOut: rand() < 0.3 ? "邻村李三" : rand() < 0.5 ? "" : undefined,
              });
            } else if (op === 2) {
              // edit spouse + order together
              const target = pick(all).person.id;
              const partner = rand() < 0.6 ? pick(all).person.id : `新配${step}`;
              family = editPerson(family, target, {
                addSpouse: partner,
                order: rand() < 0.5 ? 1 : undefined,
              });
            } else if (op === 3) {
              // edit father / adoptFather / removeSpouse
              const target = pick(all).person.id;
              const sub = Math.floor(rand() * 3);
              if (sub === 0) {
                family = editPerson(family, target, { father: rand() < 0.3 ? "" : pick(all).person.id });
              } else if (sub === 1) {
                family = editPerson(family, target, { adoptFather: rand() < 0.3 ? "" : pick(all).person.id });
              } else {
                family = editPerson(family, target, { removeSpouse: pick(all).person.id });
              }
            } else {
              // remove person (with or without force)
              const target = pick(all).person.id;
              family = removePerson(family, target, { force: rand() < 0.4 });
            }
          } catch {
            // 合法的领域拒绝（FamilyEditError）跳过即可
            continue;
          }

          // 关键不变量 1：任何成功返回的写操作都不得引入校验 error
          expect(errorMessages(family)).toEqual([]);
        }

        // 关键不变量 2：序列化 → 写盘 → 解析完全往返一致
        writeFamily(family, file);
        const reparsed = parseFamily(file);
        expect(reparsed).toEqual(family);
        expect(serializeFamily(reparsed)).toBe(serializeFamily(family));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
