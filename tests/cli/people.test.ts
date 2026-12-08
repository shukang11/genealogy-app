/**
 * CLI 族人命令的纯函数测试：假 ctx + 临时项目，不 spawn 进程。
 *
 * 守的是「命令层把参数翻成 core 动作、把结果落到文件、把错误变成退出码」这三件事。
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProject, loadFamily, personDetail, saveFamily } from "../../src/core";
import {
  detailLines,
  runAdd,
  runEdit,
  runFind,
  runRemove,
  runShow,
} from "../../src/cli/commands/people";
import { runGenerate, runInit, runStats, runValidate } from "../../src/cli/commands/project";
import type { CommandContext } from "../../src/cli/io";

let cwd: string;

/** 一个最小的单文件项目：始祖 + 第二世两兄弟。 */
function seed(): void {
  createProject(cwd, { name: "夹具" });
  const family = loadFamily(cwd);
  family.g[0]!.p.push(
    { id: "1-guangzu", name: "光祖", sex: "m" },
    { id: "1-zhoushi", name: "周氏", sex: "f" },
  );
  family.g[0]!.m = [["1-guangzu", "1-zhoushi"]];
  family.g[0]!.c = { "1-guangzu": ["2-wensheng", "2-wenqi"] };
  family.g.push({
    n: 2,
    name: "第二世",
    p: [
      { id: "2-wensheng", name: "文昇", sex: "m", rank: "长子" },
      { id: "2-wenqi", name: "文起", sex: "m", rank: "次子" },
    ],
  });
  saveFamily(family, cwd);
}

type Capture = { ctx: CommandContext; out: string[]; err: string[] };

function capture(): Capture {
  const out: string[] = [];
  const err: string[] = [];
  return { ctx: { cwd, log: (m = "") => out.push(m), error: (m = "") => err.push(m) }, out, err };
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "genealogy-cli-"));
  seed();
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const text = () => readFileSync(join(cwd, "family.toml"), "utf8");

// ── add ────────────────────────────────────────────────────────────────────

describe("runAdd", () => {
  test("--father：世代自动 +1，写回文件并打印父", () => {
    const { ctx, out } = capture();
    expect(runAdd({ name: "文言", father: "2-wensheng" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    const added = family.g.find((g) => g.n === 3)!.p[0]!;
    expect(added.name).toBe("文言");
    expect(family.g[1]!.c!["2-wensheng"]).toContain(added.id);
    expect(out[0]).toContain("已加入 文言");
    expect(out.join("\n")).toContain("父: 文昇（2-wensheng）");
  });

  test("--spouse：同世挂婚配，未传 --sex 时取反向性别", () => {
    const { ctx, out } = capture();
    expect(runAdd({ name: "李氏", spouse: "1-guangzu" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    const wife = family.g[0]!.p.find((p) => p.name === "李氏")!;
    expect(wife.sex).toBe("f");
    expect(family.g[0]!.m![0]).toContain(wife.id);
    expect(out.join("\n")).toContain("配: 光祖（1-guangzu）");
  });

  test("--gen 只在断代时当锚点", () => {
    const { ctx } = capture();
    expect(runAdd({ name: "断代人", gen: "5" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g.length).toBe(5);
  });

  test("--adopt-father 挂 a 并打印嗣父", () => {
    const { ctx, out } = capture();
    expect(runAdd({ name: "孙甲", adoptFather: "2-wenqi" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    const kid = family.g[2]!.p[0]!;
    expect(family.g[1]!.a!["2-wenqi"]).toEqual([kid.id]);
    expect(out.join("\n")).toContain("嗣父: 文起（2-wenqi）");
  });

  test("--married-out 写进 o 表并打印", () => {
    const { ctx, out } = capture();
    expect(runAdd({ name: "文氏", sex: "f", gen: "2", marriedOut: "外村张" }, ctx)).toBe(0);
    expect(text()).toContain("o = {");
    expect(out.join("\n")).toContain("外嫁: 外村张");
  });

  test("展示字段全部落位", () => {
    const { ctx } = capture();
    expect(
      runAdd(
        { name: "文言", father: "2-wensheng", rank: "三子", zi: "季甫", born: "乾隆十年", died: "嘉庆三年", note: "住北京", photo: "resources/a.png" },
        ctx,
      ),
    ).toBe(0);
    const added = loadFamily(cwd).g[2]!.p[0]!;
    expect(added).toMatchObject({ rank: "三子", zi: "季甫", born: "乾隆十年", died: "嘉庆三年", note: "住北京", photo: "resources/a.png" });
  });

  test("--sex 非法给明确错误", () => {
    const { ctx, err } = capture();
    expect(runAdd({ name: "X", sex: "x" }, ctx)).toBe(1);
    expect(err.join("\n")).toContain("--sex 只能是 m 或 f");
  });

  test("冲突的婚配给非零退出码", () => {
    const { ctx, err } = capture();
    expect(runAdd({ name: "X", father: "2-wensheng", spouse: "2-wenqi" }, ctx)).toBe(1);
    expect(err.join("\n")).toContain("错误:");
  });

  test("缺姓名报错", () => {
    const { ctx, err } = capture();
    expect(runAdd({ name: "" }, ctx)).toBe(1);
    expect(err.join("\n")).toContain("缺少姓名");
  });

  test("不在项目里报错", () => {
    const empty = mkdtempSync(join(tmpdir(), "genealogy-cli-empty-"));
    const { ctx, err } = capture();
    ctx.cwd = empty;
    try {
      expect(runAdd({ name: "X" }, ctx)).toBe(1);
      expect(err.join("\n")).toContain("里没有 family.toml");
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

// ── edit ───────────────────────────────────────────────────────────────────

describe("runEdit", () => {
  test("改基础字段", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", zi: "汉三", note: "住北京" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[1]!.p.find((p) => p.id === "2-wenqi")).toMatchObject({ zi: "汉三", note: "住北京" });
  });

  test("空串清空可选字段", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", rank: "" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[1]!.p.find((p) => p.id === "2-wenqi")!.rank).toBeUndefined();
  });

  test("改父：迁世并更新 c", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", father: "1-zhoushi" }, ctx)).toBe(1); // 父亲必须是男性
    expect(runEdit({ id: "2-wenqi", father: "" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    expect(family.g[0]!.c!["1-guangzu"]).not.toContain("2-wenqi");
  });

  test("--order 调同辈位次", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", order: "1" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[0]!.c!["1-guangzu"]).toEqual(["2-wenqi", "2-wensheng"]);
  });

  test("--order 越界给非零退出码", () => {
    const { ctx, err } = capture();
    expect(runEdit({ id: "2-wenqi", order: "9" }, ctx)).toBe(1);
    expect(err.join("\n")).toContain("--order");
  });

  test("--add-spouse 姓名 → 同世新建反向性别并挂 m", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", addSpouse: "赵氏" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    const wife = family.g[1]!.p.find((p) => p.name === "赵氏")!;
    expect(wife.sex).toBe("f");
    expect(family.g[1]!.m!.some((row) => row.includes(wife.id))).toBe(true);
  });

  test("--add-spouse 已有 id → 直接挂 m", () => {
    const { ctx } = capture();
    expect(runAdd({ name: "李氏", sex: "f", gen: "2" }, ctx)).toBe(0);
    const wife = loadFamily(cwd).g[1]!.p.find((p) => p.name === "李氏")!;
    expect(runEdit({ id: "2-wenqi", addSpouse: wife.id }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[1]!.m!.some((row) => row[0] === "2-wenqi" && row.includes(wife.id))).toBe(true);
  });

  test("--remove-spouse 解除婚配", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "1-guangzu", removeSpouse: "1-zhoushi" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[0]!.m).toBeUndefined();
    expect(runEdit({ id: "2-wensheng", removeSpouse: "1-zhoushi" }, ctx)).toBe(1);
  });

  test("--adopt-father / --married-out", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", adoptFather: "1-zhoushi" }, ctx)).toBe(0);
    expect(runEdit({ id: "2-wenqi", marriedOut: "外村张" }, ctx)).toBe(0);
    const family = loadFamily(cwd);
    expect(family.g[0]!.a!["1-zhoushi"]).toEqual(["2-wenqi"]);
    expect(family.g[1]!.o!["2-wenqi"]).toBe("外村张");
  });

  test("缺 id / 找不到人都给非零退出码", () => {
    const { ctx } = capture();
    expect(runEdit({}, ctx)).toBe(1);
    expect(runEdit({ id: "9-x" }, ctx)).toBe(1);
  });
});

// ── rm ─────────────────────────────────────────────────────────────────────

describe("runRemove", () => {
  test("删无后的人并清引用", () => {
    const { ctx, out } = capture();
    expect(runRemove({ id: "2-wenqi" }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[1]!.p.some((p) => p.id === "2-wenqi")).toBe(false);
    expect(out[0]).toContain("已删除 2-wenqi");
  });

  test("有子女默认拦住，--force 才删", () => {
    const { ctx, err } = capture();
    expect(runRemove({ id: "1-guangzu" }, ctx)).toBe(1);
    expect(err.join("\n")).toContain("--force");
    expect(runRemove({ id: "1-guangzu", force: true }, ctx)).toBe(0);
    expect(loadFamily(cwd).g[0]!.c).toBeUndefined();
  });

  test("缺 id / 不存在都给非零退出码", () => {
    const { ctx } = capture();
    expect(runRemove({}, ctx)).toBe(1);
    expect(runRemove({ id: "9-x" }, ctx)).toBe(1);
  });
});

// ── find ───────────────────────────────────────────────────────────────────

describe("runFind", () => {
  test("命中时一行一人，末尾给总数", () => {
    const { ctx, out } = capture();
    expect(runFind({ query: "文" }, ctx)).toBe(0);
    expect(out).toEqual(["2-wensheng · 文昇 · 第2世 · 长子", "2-wenqi · 文起 · 第2世 · 次子", "共 2 人"]);
  });

  test("按 id / 备注也能命中", () => {
    const { ctx, out } = capture();
    expect(runFind({ query: "1-zhoushi" }, ctx)).toBe(0);
    expect(out[0]).toContain("周氏");
  });

  test("无命中给出提示且退出码为 0", () => {
    const { ctx, out } = capture();
    expect(runFind({ query: "不存在" }, ctx)).toBe(0);
    expect(out[0]).toContain("没有匹配");
  });

  test("缺检索词报错", () => {
    const { ctx } = capture();
    expect(runFind({}, ctx)).toBe(1);
  });
});

// ── show ───────────────────────────────────────────────────────────────────

describe("runShow", () => {
  test("打印详情与直系关系", () => {
    const { ctx, out } = capture();
    expect(runShow({ id: "2-wensheng" }, ctx)).toBe(0);
    const printed = out.join("\n");
    expect(printed).toContain("文昇");
    expect(printed).toContain("世次: 第2世");
    expect(printed).toContain("父: 光祖（1-guangzu）");
    expect(printed).toContain("排行: 长子");
  });

  test("无父的人不打印父行", () => {
    const { ctx, out } = capture();
    expect(runShow({ id: "1-guangzu" }, ctx)).toBe(0);
    expect(out.join("\n")).not.toContain("父:");
    expect(out.join("\n")).toContain("配: 周氏（1-zhoushi）");
  });

  test("detailLines 覆盖嗣父 / 嗣子 / 外嫁", () => {
    const { ctx } = capture();
    expect(runEdit({ id: "2-wenqi", adoptFather: "1-zhoushi", marriedOut: "外村张" }, ctx)).toBe(0);
    const lines = detailLines(personDetail(loadFamily(cwd), "2-wenqi"));
    expect(lines.join("\n")).toContain("嗣父:");
    expect(lines.join("\n")).toContain("外嫁: 外村张");
  });

  test("缺 id / 找不到人都给非零退出码", () => {
    const { ctx } = capture();
    expect(runShow({}, ctx)).toBe(1);
    expect(runShow({ id: "9-x" }, ctx)).toBe(1);
  });
});

// ── 项目命令 ───────────────────────────────────────────────────────────────

describe("项目命令", () => {
  test("init 建目录与 family.toml", () => {
    const root = mkdtempSync(join(tmpdir(), "genealogy-init-"));
    const { ctx } = capture();
    ctx.cwd = root;
    try {
      expect(runInit({ name: "新谱" }, ctx)).toBe(0);
      expect(readFileSync(join(root, "新谱", "family.toml"), "utf8")).toContain("[[g]]");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("init 缺名字报错，已存在报错", () => {
    const { ctx } = capture();
    expect(runInit({ name: " " }, ctx)).toBe(1);
    expect(runInit({ name: "." }, ctx)).toBe(1);
  });

  test("validate 通过时给规模，退出码 0", () => {
    const { ctx, out } = capture();
    expect(runValidate(ctx)).toBe(0);
    expect(out[0]).toContain("校验通过");
  });

  test("validate 抓到结构错并给非零退出码", () => {
    const { ctx, out } = capture();
    const family = loadFamily(cwd);
    family.g[1]!.c = { "2-wenqi": ["2-wensheng"] };
    saveFamily(family, cwd);
    expect(runValidate(ctx)).toBe(1);
    expect(out.join("\n")).toContain("✘");
  });

  test("stats 打印规模与分布", () => {
    const { ctx, out } = capture();
    expect(runStats(ctx)).toBe(0);
    const printed = out.join("\n");
    expect(printed).toContain("项目名称: 夹具");
    expect(printed).toContain("世代数量: 2");
    expect(printed).toContain("人物数量: 4");
    expect(printed).toContain("世代分布:");
  });

  test("generate 出 index.html", async () => {
    const { ctx, out } = capture();
    expect(await runGenerate({}, ctx)).toBe(0);
    expect(out.join("\n")).toContain("已生成融合版世代名录");
    expect(readFileSync(join(cwd, "output", "index.html"), "utf8")).toContain("夹具");
  });
});
