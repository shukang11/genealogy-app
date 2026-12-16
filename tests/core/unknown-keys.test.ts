/**
 * 数据不丢的守位测试：`family.toml` 是手写的原始输入，任何「读进来再写出去」的路径
 * 都不得让内容无声消失。
 *
 * 背景：`serializeFamily` 只写白名单里的字段。在 `parseFamily` 拦下未知键之前，
 * 手写一个 `clan = "乐安"` 会被解析丢掉、校验照样通过，然后在下一次 `add` / `edit`
 * 落盘时从文件里消失——没有报错、没有 diff 提示、没有备份。
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FamilyParseError,
  addPerson,
  parseFamily,
  saveFamily,
  serializeFamily,
  validateFamily,
  type Family,
} from "../../src/core";
import { runFind, runShow } from "../../src/cli/commands/people";
import { runStats } from "../../src/cli/commands/project";
import { mutate } from "../../src/cli/io";

const ROOT = join(import.meta.dir, "../..");

/** 在临时目录里写一份 `family.toml` 并返回路径；调用方负责 `rmSync`。 */
function withToml(content: string): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "genealogy-unknown-keys-"));
  const file = join(dir, "family.toml");
  writeFileSync(file, content, "utf8");
  return { dir, file };
}

const BASE_G = `[[g]]\nn = 1\np = [ { id = "1-a", name = "甲", sex = "m" } ]\n`;

describe("parseFamily：不认识的字段一律拦下，不悄悄丢", () => {
  test("项目根多一个 clan 就报错，且错误里点名是哪个键", () => {
    const { dir, file } = withToml(`name = "X"\nclan = "乐安"\n${BASE_G}`);
    try {
      expect(() => parseFamily(file)).toThrow(FamilyParseError);
      expect(() => parseFamily(file)).toThrow(/clan/);
      // 报错要带上文件路径：1500 行的谱里没有路径等于没说
      expect(() => parseFamily(file)).toThrow(file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("世代级多一个 desc 就报错，并指出是第几世", () => {
    const { dir, file } = withToml(`name = "X"\n[[g]]\nn = 3\ndesc = "某支"\n[[g]]\nn = 1\np = []\n`);
    try {
      expect(() => parseFamily(file)).toThrow(/第 3 世有不认识的字段：desc/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("人物级多一个 hao 就报错，并指出是谁", () => {
    const { dir, file } = withToml(`name = "X"\n[[g]]\nn = 1\np = [ { id = "1-a", name = "甲", sex = "m", hao = "朴庵" } ]\n`);
    try {
      expect(() => parseFamily(file)).toThrow(/甲（1-a）有不认识的字段：hao/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("关系表里的未知键也算（m / c / a / o 之外的）", () => {
    const { dir, file } = withToml(`name = "X"\n[[g]]\nn = 1\np = [ { id = "1-a", name = "甲", sex = "m" } ]\nw = [["1-a"]]\n`);
    try {
      expect(() => parseFamily(file)).toThrow(/有不认识的字段：w/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("白名单与序列化不许漂移", () => {
  test("写出去的每一份 TOML 都能被读回来（加字段只加一处会在这里红）", () => {
    const everyField: Family = {
      name: "全字段",
      title: "全字段谱",
      version: "0.1.0",
      template: "fused",
      g: [
        {
          n: 1,
          name: "始祖",
          char: "光",
          p: [
            { id: "1-a", name: "甲", sex: "m", rank: "长子", zi: "仲甫", born: "明永乐年间", died: "1460", note: "住村北", photo: "resources/a.jpg" },
          ],
          m: [["1-a"]],
          c: { "1-a": ["2-a"] },
          a: { "1-a": ["2-a"] },
          o: { "1-a": "外族" },
        },
      ],
    };
    const { dir, file } = withToml(serializeFamily(everyField));
    try {
      expect(parseFamily(file)).toEqual(everyField);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("仓库自带的样例谱不含白名单外的键（否则 CLI 第一次写就会红）", () => {
    expect(() => parseFamily(join(ROOT, "fixtures/sample-project/family.toml"))).not.toThrow();
  });
});

describe("P0 回归：未知字段不会被下一次写操作吃掉", () => {
  test("带未知字段的文件根本进不了写路径：add 前后文件字节完全不变", () => {
    const source = `name = "X"\nclan = "乐安"\n${BASE_G}`;
    const { dir, file } = withToml(source);
    const errors: string[] = [];
    const before = readFileSync(file, "utf8");
    try {
      // 走 CLI 的真实写入口：readFamily → 解析失败 → 不落盘
      const result = mutate({ cwd: dir, log: () => {}, error: (m = "") => errors.push(m) }, (family) =>
        addPerson(family, { name: "乙", father: "1-a" }).family,
      );
      expect(result).toBeUndefined();
      expect(errors.some((m) => m.includes("clan"))).toBe(true);
      expect(readFileSync(file, "utf8")).toBe(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("干净文件照常写，未知字段之外的内容一个不丢", () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-clean-"));
    try {
      saveFamily({ name: "X", title: "谱题", g: [{ n: 1, p: [{ id: "1-a", name: "甲", sex: "m", note: "住村北" }] }] }, dir);
      const added = addPerson(parseFamily(join(dir, "family.toml")), { name: "乙", father: "1-a" });
      saveFamily(added.family, dir);
      const back = parseFamily(join(dir, "family.toml"));
      expect(back.title).toBe("谱题");
      expect(back.g[0]!.p[0]!.note).toBe("住村北");
      expect(back.g[0]!.c).toEqual({ "1-a": [added.id] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("分级解析：只读路径不能让一个多余字段拦住成品", () => {
  const stray = `name = "X"\nclan = "乐安"\n[[g]]\nn = 1\np = [ { id = "1-a", name = "甲", sex = "m", note = "住村北" } ]\n`;

  /** 把 stdout/stderr 收进数组的假上下文。 */
  function ctxOf(dir: string) {
    const out: string[] = [];
    const err: string[] = [];
    return { ctx: { cwd: dir, log: (m = "") => out.push(m), error: (m = "") => err.push(m) }, out, err };
  }

  test("strict 默认拒绝，tolerant 只当作没看见（模型其余部分照常）", () => {
    const { dir, file } = withToml(stray);
    try {
      expect(() => parseFamily(file)).toThrow(/clan/);
      const family = parseFamily(file, "tolerant");
      expect(family.name).toBe("X");
      expect(family.g[0]!.p[0]).toMatchObject({ id: "1-a", name: "甲", note: "住村北" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("stats / find / show 在有多余字段的谱上照常工作", () => {
    const { dir } = withToml(stray);
    try {
      expect(runStats(ctxOf(dir).ctx)).toBe(0);
      expect(runFind({ query: "甲" }, ctxOf(dir).ctx)).toBe(0);
      expect(runShow({ id: "1-a" }, ctxOf(dir).ctx)).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("generate 仍然出成品（「校验是门、generate 是笔」）", async () => {
    const { dir } = withToml(stray);
    try {
      const proc = Bun.spawn(
        ["bun", "run", join(ROOT, "src/cli/main.ts"), "generate", "--output", "out"],
        { cwd: dir, stdout: "pipe", stderr: "pipe", signal: AbortSignal.timeout(20_000) },
      );
      const [stdout, stderr, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      expect(code, `${stdout}\n${stderr}`).toBe(0);
      expect(readFileSync(join(dir, "out/index.html"), "utf8")).toContain('id="gen-main-container"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("反过来，写命令与 validate 仍然拦住它（数据不丢的那一侧不变）", () => {
    const { dir } = withToml(stray);
    try {
      const before = readFileSync(join(dir, "family.toml"), "utf8");
      // add / edit / rm 走 strict：拒绝，不落盘，文件字节不变
      const write = mutate(ctxOf(dir).ctx, (family) => addPerson(family, { name: "乙", father: "1-a" }).family);
      expect(write).toBeUndefined();
      expect(readFileSync(join(dir, "family.toml"), "utf8")).toBe(before);
      // validate 是门：strict 解析失败即抛，由 runValidate 变成非零退出码
      expect(() => parseFamily(join(dir, "family.toml"))).toThrow(FamilyParseError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("「父亲必须是男性」进入校验，运行时守卫才守得住它", () => {
  const femaleFather: Family = {
    name: "x",
    g: [
      { n: 1, p: [{ id: "1-mom", name: "王氏", sex: "f" }], c: { "1-mom": ["2-kid"] } },
      { n: 2, p: [{ id: "2-kid", name: "小乙", sex: "m" }] },
    ],
  };

  test("validateFamily 报 error（此前返回空表，母亲可以当父亲）", () => {
    const errors = validateFamily(femaleFather).filter((issue) => issue.level === "error");
    expect(errors.map((issue) => issue.message)).toContain("子女栏的父亲不是男性：1-mom");
  });

  test("写路径被同一条规则拦住：落盘前中止，文件不变", () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-sex-guard-"));
    try {
      saveFamily({ name: "x", g: [{ n: 1, p: [{ id: "1-a", name: "甲", sex: "m" }, { id: "1-b", name: "王氏", sex: "f" }] }, { n: 2, p: [{ id: "2-kid", name: "小乙", sex: "m" }] }] }, dir);
      const before = readFileSync(join(dir, "family.toml"), "utf8");
      const errors: string[] = [];
      const result = mutate({ cwd: dir, log: () => {}, error: (m = "") => errors.push(m) }, (family) => {
        const g = family.g.map((gen) => ({ ...gen }));
        g[0]!.c = { "1-b": ["2-kid"] };
        return { ...family, g };
      });
      expect(result).toBeUndefined();
      expect(errors.some((m) => m.includes("父亲不是男性"))).toBe(true);
      expect(readFileSync(join(dir, "family.toml"), "utf8")).toBe(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
