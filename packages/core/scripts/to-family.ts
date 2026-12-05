/**
 * 旧落盘（世代目录 × persons.toml + unions/child_links）→ 单文件 `family.toml`。
 *
 *   bun run packages/core/scripts/to-family.ts <projectDir>           只报账
 *   bun run packages/core/scripts/to-family.ts <projectDir> --write   写 family.toml
 *
 * 幂等：已有 family.toml 时拒绝覆盖，除非加 `--force`。
 * 新 id 规则：`{世代}-{序号三位}`，按该世 person 在原文件里的次序编号；同输入每次结果相同。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseProject } from "../src/parser";
import {
  familyStats,
  type Family,
  type Generation,
  type Person,
  serializeFamily,
  validateFamily,
  writeFamily,
} from "../src/family";

function main(): void {
  const projectDir = process.argv[2];
  const write = process.argv.includes("--write");
  const force = process.argv.includes("--force");
  if (!projectDir || projectDir.startsWith("--")) {
    console.error("用法: bun run packages/core/scripts/to-family.ts <projectDir> [--write] [--force]");
    process.exit(2);
  }
  if (!existsSync(projectDir)) {
    console.error(`项目目录不存在: ${projectDir}`);
    process.exit(2);
  }

  const data = parseProject(projectDir);
  const config = data.genealogyConfig.project;

  // 旧 id → 新 id
  const newId = new Map<string, string>();
  const generations: Generation[] = [];
  // 排行序必须全项目查：子女在下一代，不在父亲那一代的 persons 里
  const birthOrderOf = new Map<string, number>();

  /**
   * 新 id：`{世代}-{旧 id 里的拼音}`，如 `3-shougui`、`13-baolan`。
   * 拼音从旧 id 里取（`gen13_baolan_001` → `baolan`），让 id 能直接搜、也能看出是谁；
   * 同一世拼音撞车时追加 `-2`、`-3`（如四位「刘氏」）。
   */
  const taken = new Map<number, Set<string>>();
  const deriveId = (oldId: string, genNumber: number): string => {
    const match = /^gen\d{2}_([^_]+)(?:_\d+)?$/.exec(oldId);
    const slug = (match?.[1] ?? oldId.replace(/\W+/g, "_")).toLowerCase();
    const used = taken.get(genNumber) ?? new Set<string>();
    taken.set(genNumber, used);
    let id = `${genNumber}-${slug}`;
    let i = 2;
    while (used.has(id)) id = `${genNumber}-${slug}-${i++}`;
    used.add(id);
    return id;
  };

  for (const gen of data.generations) {
    for (const p of gen.persons) {
      newId.set(p.id, deriveId(p.id, gen.number));
      birthOrderOf.set(p.id, p.birth_order ?? 999);
    }
  }
  const map = (id: string | undefined): string | undefined => (id ? newId.get(id) : undefined);

  let droppedUnions = 0;
  for (const gen of data.generations) {
    const persons: Person[] = gen.persons.map((p) => {
      const out: Person = {
        id: newId.get(p.id)!,
        name: p.name,
        sex: p.gender === "female" ? "f" : "m",
      };
      if (p.birth_order_text !== undefined && p.birth_order_text.trim() !== "") out.rank = p.birth_order_text.trim();
      if (p.courtesy_name !== undefined) out.zi = p.courtesy_name;
      if (p.story !== undefined && p.story.trim() !== "") out.note = p.story;
      return out;
    });

    // 婚配：丈夫一组，配氏按 order 从右往左；只有女方 + 外族丈夫的进 o
    const wivesByHusband = new Map<string, Array<{ id: string; order: number }>>();
    const out: Record<string, string> = {};
    for (const u of gen.unions ?? []) {
      if (u.husband && u.wife) {
        const list = wivesByHusband.get(u.husband) ?? [];
        list.push({ id: u.wife, order: u.order ?? 99 });
        wivesByHusband.set(u.husband, list);
      } else if (!u.husband && u.wife && u.external_husband) {
        out[map(u.wife)!] = u.external_husband;
      } else {
        droppedUnions++;
      }
    }
    const m: string[][] = [];
    for (const [husband, wives] of wivesByHusband) {
      m.push([map(husband)!, ...wives.sort((a, b) => a.order - b.order).map((w) => map(w.id)!)]);
    }

    // 子女：按生父/嗣父分组，次序按 birth_order 再按原 id（右为长）
    const clanOf = (unionId: string): string | undefined => {
      const u = (gen.unions ?? []).find((x) => x.id === unionId);
      return u?.husband ?? u?.wife;
    };
    const orderOf = (oldId: string): number => birthOrderOf.get(oldId) ?? 999;
    const bio = new Map<string, string[]>();
    const adoptive = new Map<string, string[]>();
    for (const link of gen.childLinks ?? []) {
      const parent = clanOf(link.union);
      if (!parent) {
        droppedUnions++;
        continue;
      }
      const bucket = link.kind === "adoptive" ? adoptive : bio;
      const list = bucket.get(parent) ?? [];
      list.push(link.child);
      bucket.set(parent, list);
    }
    const toRecord = (bucket: Map<string, string[]>): Record<string, string[]> => {
      const rec: Record<string, string[]> = {};
      for (const [parent, kids] of bucket) {
        rec[map(parent)!] = kids.sort((a, b) => orderOf(a) - orderOf(b) || a.localeCompare(b)).map((k) => map(k)!);
      }
      return rec;
    };
    const c = toRecord(bio);
    const a = toRecord(adoptive);

    generations.push({
      n: gen.number,
      name: gen.generationName,
      char: gen.character,
      p: persons,
      ...(m.length > 0 ? { m } : {}),
      ...(Object.keys(c).length > 0 ? { c } : {}),
      ...(Object.keys(a).length > 0 ? { a } : {}),
      ...(Object.keys(out).length > 0 ? { o: out } : {}),
    });
  }

  const family: Family = {
    name: config.name,
    title: config.title,
    version: config.version,
    template: data.genealogyConfig.output?.html?.template,
    g: generations,
  };

  const stats = familyStats(family);
  const issues = validateFamily(family);
  const errors = issues.filter((i) => i.level === "error");

  console.log(`项目: ${projectDir}`);
  console.log("旧模型:", {
    世代: data.generations.length,
    人: data.generations.reduce((n, g) => n + g.persons.length, 0),
    单元: data.generations.reduce((n, g) => n + (g.unions?.length ?? 0), 0),
    挂靠: data.generations.reduce((n, g) => n + (g.childLinks?.length ?? 0), 0),
  });
  console.log("新格式:", stats);
  if (droppedUnions > 0) console.log(`⚠ 丢弃的单元/挂靠: ${droppedUnions}（既无本族一方也无外族丈夫）`);
  console.log(`校验: ${errors.length} 错 / ${issues.length - errors.length} 警告`);
  for (const issue of issues.slice(0, 30)) {
    console.log(`  [${issue.level}] ${issue.message}`);
  }
  if (issues.length > 30) console.log(`  …另 ${issues.length - 30} 条`);

  const target = join(projectDir, "family.toml");
  if (!write) {
    console.log(`\n（未指定 --write：未写盘。目标: ${target}）`);
    console.log("\n前 40 行预览:");
    console.log(serializeFamily(family).split("\n").slice(0, 40).join("\n"));
    return;
  }
  if (existsSync(target) && !force) {
    console.error(`\n${target} 已存在。要覆盖加 --force。`);
    process.exit(1);
  }
  writeFamily(family, target);
  console.log(`\n已写: ${target}`);
}

main();
