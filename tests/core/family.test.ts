import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FamilyParseError,
  familyStats,
  indexFamily,
  parseFamily,
  serializeFamily,
  validateFamily,
  writeFamily,
  type Family,
} from "../../src/core/family";

/**
 * 单文件格式的接缝：文本 → 模型 → 校验规则。
 *
 * 夹具刻意小，但把真实数据的形状都塞进去：多配、出嗣、外嫁、只见名字的人。
 */

function base(): Family {
  return {
    name: "夹具",
    title: "夹具谱",
    version: "0.1.0",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-001", name: "甲", sex: "m" },
          { id: "1-002", name: "王氏", sex: "f" },
        ],
        m: [["1-001", "1-002"]],
        c: { "1-001": ["2-001"] },
      },
      {
        n: 2,
        name: "第二世",
        p: [
          { id: "2-001", name: "乙", sex: "m", rank: "长子", zi: "仲甫", note: "住北京。" },
          { id: "2-002", name: "李氏", sex: "f" },
          { id: "2-003", name: "丙", sex: "f" },
        ],
        m: [["2-001", "2-002"]],
        o: { "2-003": "小王村王三" },
      },
    ],
  };
}

let dir: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-family-"));
  path = join(dir, "family.toml");
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("单文件格式", () => {
  test("写出去再读回来是同一个模型", () => {
    const family = base();
    writeFamily(family, path);
    expect(parseFamily(path)).toEqual(family);
  });

  test("一人一行，可选字段缺就不写", () => {
    const text = serializeFamily(base());
    const lines = text.split("\n");
    expect(lines.filter((l) => l.trimStart().startsWith("{ id =")).length).toBe(5);
    expect(lines.find((l) => l.includes(`name = "甲"`))).toBe(`  { id = "1-001", name = "甲", sex = "m" },`);
    // 有字、排行、note 的人按固定字段顺序展开
    expect(lines.find((l) => l.includes("仲甫"))).toContain('rank = "长子", zi = "仲甫", note = "住北京。"');
  });

  test("每一世前有导航注释，长篇文件里好定位", () => {
    const lines = serializeFamily(base()).split("\n");
    const banners = lines.filter((l) => l.startsWith("# ══"));
    expect(banners).toEqual(["# ══ 始祖 · 甲", "# ══ 第二世 · 乙"]);
    // 注释不影响解析
    writeFileSync(path, serializeFamily(base()), "utf8");
    expect(parseFamily(path).g.length).toBe(2);
  });

  test("原子写：同目录不留临时文件，覆盖后能读回新内容", () => {
    writeFamily(base(), path);
    expect(readdirSync(dir)).toEqual(["family.toml"]);
    expect(parseFamily(path)).toEqual(base());

    const smaller: Family = { name: "短", g: [{ n: 1, name: "始祖", p: [{ id: "1-a", name: "甲", sex: "m" }] }] };
    writeFamily(base(), path);
    writeFamily(smaller, path);
    expect(parseFamily(path)).toEqual(smaller);
    expect(readdirSync(dir)).toEqual(["family.toml"]);
  });

  test("原子写：目标目录不存在时报错且不留临时文件", () => {
    expect(() => writeFamily(base(), join(dir, "missing", "family.toml"))).toThrow();
    expect(readdirSync(dir).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  test("缺 name / 缺 [[g]] / 性别非 m|f 都报错，不猜", () => {
    writeFileSync(path, 'title = "x"\n', "utf8");
    expect(() => parseFamily(path)).toThrow(FamilyParseError);

    writeFileSync(path, 'name = "x"\n', "utf8");
    expect(() => parseFamily(path)).toThrow(/缺少 \[\[g\]\]/);

    writeFileSync(path, 'name = "x"\n[[g]]\np = [ { id = "1-001", name = "甲", sex = "x" } ]\n', "utf8");
    expect(() => parseFamily(path)).toThrow(/sex 必须是 m 或 f/);

    writeFileSync(path, 'name = "x"\n[[g]]\np = [ { name = "甲", sex = "m" } ]\n', "utf8");
    expect(() => parseFamily(path)).toThrow(/缺 id/);
  });

  test("索引能回答「谁的孩子、谁娶入、谁外嫁」", () => {
    const idx = indexFamily(base());
    expect(idx.fatherOf.get("2-001")).toBe("1-001");
    expect(idx.marriedIn.has("1-002")).toBe(true);
    expect(idx.marriedIn.has("2-002")).toBe(true);
    expect(idx.marriedIn.has("1-001")).toBe(false);
    expect(idx.marriedOut.has("2-003")).toBe(true);
    expect(idx.person.get("2-001")?.gen.n).toBe(2);
  });

  test("统计", () => {
    expect(familyStats(base())).toEqual({
      generations: 2,
      people: 5,
      households: 2,
      wives: 2,
      children: 1,
      adopted: 0,
      marriedOut: 1,
    });
  });
});

describe("校验规则", () => {
  test("干净的谱没有错", () => {
    expect(validateFamily(base())).toEqual([]);
  });

  test("规则 1：id 重复、世代号不连续", () => {
    const family = base();
    family.g[1].p[0].id = "1-001";
    family.g[1].c = { "1-001": [] };
    const messages = validateFamily(family).map((i) => i.message);
    expect(messages).toContain("id 重复：1-001");
  });

  test("规则 1：世代号必须从 1 起连续", () => {
    const family = base();
    family.g[1].n = 3;
    expect(validateFamily(family).map((i) => i.message)).toContain("世代号不连续：第 2 个 [[g]] 写的是 n = 3");
  });

  test("规则 2：引用不存在", () => {
    const family = base();
    family.g[0].c = { "1-001": ["9-999"] };
    expect(validateFamily(family).map((i) => i.message)).toContain("子女不存在：9-999");

    const family2 = base();
    family2.g[0].m = [["1-001", "9-999"]];
    expect(validateFamily(family2).map((i) => i.message)).toContain("婚配引用了不存在的人：9-999");
  });

  test("规则 3：挂靠跨一代、婚配同世", () => {
    const family = base();
    family.g[0].c = { "1-001": ["1-002"] };
    expect(validateFamily(family).map((i) => i.message)).toContain("1-002 应为第 2 世，实际第 1 世");

    const family2 = base();
    family2.g[1].m = [["2-001", "1-002"]];
    expect(validateFamily(family2).map((i) => i.message)).toContain("婚配的一方不在第 2 世：1-002");
  });

  test("规则 3：一户婚配里不能有同一个人", () => {
    const family = base();
    family.g[0].m = [["1-001", "1-001"]];
    expect(validateFamily(family).map((i) => i.message)).toContain("同一户婚配里出现了同一个人：1-001、1-001");
  });

  test("规则 4：非第一世缺父降级为 warning，不拦 generate", () => {
    const family = base();
    family.g[1].p.push({ id: "2-004", name: "丁", sex: "m" });
    const issues = validateFamily(family);
    expect(issues.map((i) => i.level)).toEqual(["warning"]);
    expect(issues[0].message).toContain("第 2 世 丁 没有父");
  });

  test("一个孩子只能有一个生父：同时出现在两个 c 条目里报 error", () => {
    const family = base();
    family.g[0].p.push({ id: "1-003", name: "某", sex: "m" });
    family.g[0].c = { "1-001": ["2-001"], "1-003": ["2-001"] };
    const errors = validateFamily(family).filter((i) => i.level === "error");
    expect(errors.map((i) => i.message)).toContain("2-001 有多个生父：1-001、1-003");
  });

  test("规则 4：娶入的配氏与外嫁的女儿不算缺父", () => {
    const family = base();
    // 2-002 李氏（娶入）、2-003 丙（外嫁）都没有父，但不该报错
    expect(validateFamily(family)).toEqual([]);
  });

  test("规则 4：出嗣的嗣子在 a 里也算有父", () => {
    const family = base();
    family.g[1].p.push({ id: "2-005", name: "戊", sex: "m" });
    family.g[0].a = { "1-001": ["2-005"] };
    expect(validateFamily(family)).toEqual([]);
  });
});
