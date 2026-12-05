/**
 * 旧格式（`[[relationships]]`）→ 婚配单元模型的迁移。
 *
 * 输入：一个按世代分目录的老项目（每个 `persons.toml` 里有 `[[relationships]]`）。
 * 输出：同一目录下重写 `persons.toml`，关系改成 `[[unions]]` + `[[child_links]]`。
 *
 * CLI 包装见 `packages/core/scripts/migrate-unions.ts`：
 *   bun run packages/core/scripts/migrate-unions.ts <projectDir> --dry-run   # 只报账
 *   bun run packages/core/scripts/migrate-unions.ts <projectDir> --write     # 先备份再写
 *
 * 幂等：已没有 `[[relationships]]` 的世代不重写，重跑是 no-op。
 * 备份：`writeMigratedProject` 第一次运行时把项目复制到 `<projectDir>.pre-unions/`（已存在则跳过）。
 *
 * 迁移映射（每条都在报告里给出计数，供对账）：
 * - `spouse` → `[[unions]]`（男—女）。同一人多配时 `order` 按配氏在文件里的出现次序给。
 * - `parent_child` → 孩子的 `biological` 挂靠。孩子有父+母两条父边时挂到这对配偶的单元；
 *   只有父边时挂到父亲的 `order` 最小的单元（属推断，见 `notes` 与报告「母氏未注明」）。
 * - `adoption_out` → 嗣父那份 `adoptive` 挂靠，`notes` 沿用原文。
 * - `sibling` / `adoption` 边本就派生或不存在，丢弃（报告中计数）。
 * - `married_to`（女儿外嫁的自由文本）→ `kind = "married_out"` 单元 + `external_husband`。
 * - `# daughter-of <id>` 注释：这是人工标注的父女提示，对应的人本来就有 `parent_child` 边，
 *   因此只计数丢弃，不重复建边。
 *
 * 不臆造缺失：迁移后仍无父的非第一世人不会被补上 `gaps: parent`（那是「谱上确实没有」，
 * 需要人核），只在报告 `assumed.fatherless` 里列出来。
 */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";

// ── 类型 ────────────────────────────────────────────────────────────────────

type OldPerson = Record<string, any>;
type OldRel = Record<string, any>;

type GenFile = {
  dir: string;
  number: number;
  path: string;
  meta: Record<string, any>;
  persons: OldPerson[];
  relationships: OldRel[];
  comments: string[];
};

type UnionOut = {
  id: string;
  husband?: string;
  wife?: string;
  external_husband?: string;
  external_wife?: string;
  order?: number;
  kind: string;
  notes?: string;
};

type ChildLinkOut = {
  union: string;
  child: string;
  kind: "biological" | "adoptive" | "step";
  notes?: string;
};

// `[[persons]]` 的字段输出顺序（与 docs/topics/data-model 一致）
const PERSON_FIELD_ORDER = [
  "id",
  "name",
  "gender",
  "courtesy_name",
  "given_name",
  "origin",
  "residence",
  "birth_order",
  "birth_order_text",
  "sort_order",
  "birth_year",
  "birth_month",
  "birth_day",
  "birth_text",
  "death_year",
  "death_month",
  "death_day",
  "death_text",
  "uncertain",
  "gaps",
  "status",
  "photos",
  "story",
];

// ── 读 ──────────────────────────────────────────────────────────────────────

function readGenerations(projectDir: string): GenFile[] {
  const gens = readdirSync(projectDir)
    .filter((d) => /^gen\d\d/.test(d))
    .sort();
  const out: GenFile[] = [];
  for (const dir of gens) {
    const path = join(projectDir, dir, "persons.toml");
    if (!existsSync(path)) continue;
    const text = readFileSync(path, "utf8");
    const parsed = parseToml(text) as Record<string, any>;
    const comments = text
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*#\s*(.+?)\s*$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    out.push({
      dir,
      number: Number(dir.slice(3, 5)),
      path,
      meta: (parsed.meta ?? {}) as Record<string, any>,
      persons: (parsed.persons ?? []) as OldPerson[],
      relationships: (parsed.relationships ?? []) as OldRel[],
      comments,
    });
  }
  return out;
}

// ── 迁移 ────────────────────────────────────────────────────────────────────

type Report = {
  project: string;
  generations: number;
  persons: number;
  dropped: Record<string, number>;
  created: {
    unions: Record<string, number>;
    childLinks: Record<string, number>;
  };
  assumed: {
    /** 母氏未注明、按元配暂挂的孩子 */
    unknownMother: Array<{ child: string; father: string; spouses: number }>;
    /** 出嗣的生父与已有 biological 挂靠不一致（应为 0） */
    adoptionMismatch: string[];
    /** 找不到父边的非第一世人（迁移后会是红点） */
    fatherless: Array<{ id: string; name: string; generation: number; gender?: string; marriedIn: boolean }>;
  };
  droppedComments: Array<{ generation: number; text: string }>;
};

function migrate(projectDir: string): { gens: GenFile[]; unions: UnionOut[]; links: ChildLinkOut[]; report: Report; droppedPersons: Map<string, string[]> } {
  const gens = readGenerations(projectDir);

  // 全项目人名索引：id → { gen, gender, fileIndex, genDir }
  const personIndex = new Map<string, { gen: number; gender?: string; index: number; name: string }>();
  for (const g of gens) {
    g.persons.forEach((p, i) => {
      personIndex.set(p.id, { gen: g.number, gender: p.gender, index: i, name: p.name });
    });
  }

  const rels = gens.flatMap((g) => g.relationships);
  const dropped: Record<string, number> = {};
  for (const r of rels) dropped[r.type] = (dropped[r.type] ?? 0) + 1;

  const unions: UnionOut[] = [];
  let unionSeq = 0;
  const nextUnionId = () => `u_${String(++unionSeq).padStart(4, "0")}`;

  const pairUnion = new Map<string, string>();
  const unionsOf = new Map<string, string[]>();
  const unionById = new Map<string, UnionOut>();

  const addUnion = (u: Omit<UnionOut, "id">): string => {
    const id = nextUnionId();
    const full: UnionOut = { id, ...u };
    unions.push(full);
    unionById.set(id, full);
    if (u.husband && u.wife) pairUnion.set(`${u.husband}|${u.wife}`, id);
    for (const side of [u.husband, u.wife]) {
      if (!side) continue;
      (unionsOf.get(side) ?? unionsOf.set(side, []).get(side)!).push(id);
    }
    return id;
  };

  /** 某个人的婚配单元，按 order（缺省排最后）再按创建次序。 */
  const orderedUnionsOf = (personId: string): string[] =>
    [...(unionsOf.get(personId) ?? [])].sort((a, b) => {
      const oa = unionById.get(a)?.order ?? Number.MAX_SAFE_INTEGER;
      const ob = unionById.get(b)?.order ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return unions.indexOf(unionById.get(a)!) - unions.indexOf(unionById.get(b)!);
    });

  // 1. spouse 边 → 婚配单元；order 按配氏在该世代文件里的次序
  const spouseEdges = rels.filter((r) => r.type === "spouse");
  const wivesByHusband = new Map<string, string[]>();
  for (const r of spouseEdges) {
    (wivesByHusband.get(r.person1) ?? wivesByHusband.set(r.person1, []).get(r.person1)!).push(r.person2);
  }
  for (const [husband, wives] of wivesByHusband) {
    const sorted = [...wives].sort(
      (a, b) => (personIndex.get(a)?.index ?? 0) - (personIndex.get(b)?.index ?? 0),
    );
    sorted.forEach((wife, i) => {
      addUnion({ husband, wife, order: i + 1, kind: "marriage" });
    });
  }

  // 2. married_to → 外嫁单元（女儿作 wife，外族丈夫只记名字）
  const marriedOut: string[] = [];
  for (const g of gens) {
    for (const p of g.persons) {
      if (p.married_to === undefined) continue;
      const raw = String(p.married_to).trim();
      const external = raw.replace(/^适\s*/, "");
      addUnion({ wife: p.id, external_husband: external, kind: "married_out" });
      marriedOut.push(p.id);
    }
  }

  // 3. parent_child 边 → biological 挂靠
  const parentsOf = new Map<string, string[]>();
  for (const r of rels.filter((r) => r.type === "parent_child")) {
    const child = r.child as string;
    const list = parentsOf.get(child) ?? [];
    if (!list.includes(r.parent)) list.push(r.parent);
    parentsOf.set(child, list);
  }

  const links: ChildLinkOut[] = [];
  const unknownMother: Report["assumed"]["unknownMother"] = [];

  const clanSideOf = (unionId: string): string | undefined => {
    const u = unionById.get(unionId);
    return u?.husband ?? u?.wife;
  };

  for (const [child, parents] of parentsOf) {
    const males = parents.filter((id) => personIndex.get(id)?.gender === "male");
    const father = males[0] ?? parents[0];
    const mother = parents.find((id) => id !== father);

    if (father && mother) {
      const key = `${father}|${mother}`;
      let unionId = pairUnion.get(key);
      if (!unionId) {
        // 父+母两条边但没有 spouse 边：补一个单元，按已有多配继续排 order
        const order = orderedUnionsOf(father).length + 1;
        unionId = addUnion({ husband: father, wife: mother, order, kind: "marriage", notes: "由父子/母子两条边补建" });
      }
      links.push({ union: unionId, child, kind: "biological" });
      continue;
    }

    if (!father) continue;
    const candidates = orderedUnionsOf(father);
    if (candidates.length === 0) {
      const unionId = addUnion({ husband: father, kind: "marriage" });
      links.push({ union: unionId, child, kind: "biological" });
      continue;
    }
    const primary = candidates[0];
    if (candidates.length > 1) {
      unknownMother.push({ child, father, spouses: candidates.length });
      links.push({
        union: primary,
        child,
        kind: "biological",
        notes: "谱未注明母氏，暂挂元配（迁移推断）",
      });
    } else {
      links.push({ union: primary, child, kind: "biological" });
    }
  }

  // 4. adoption_out → 嗣父的 adoptive 挂靠
  const adoptionMismatch: string[] = [];
  for (const r of rels.filter((r) => r.type === "adoption_out")) {
    const { biological_parent, adoptive_parent, adoptive_child } = r as Record<string, string> & { notes?: string };
    const existing = links.find((l) => l.child === adoptive_child && l.kind === "biological");
    if (existing && clanSideOf(existing.union) !== biological_parent) {
      adoptionMismatch.push(
        `${adoptive_child}: 生父边为 ${clanSideOf(existing.union)}，adoption_out 说 ${biological_parent}`,
      );
    }
    const candidates = orderedUnionsOf(adoptive_parent);
    const unionId = candidates[0] ?? addUnion({ husband: adoptive_parent, kind: "marriage" });
    links.push({ union: unionId, child: adoptive_child, kind: "adoptive", notes: r.notes as string | undefined });
  }

  // 5. 迁移后的父边缺失人群（非第一世、不是娶入的配氏）
  const marriedIn = new Set<string>();
  for (const u of unions) {
    if (u.kind === "married_out") {
      if (u.husband) marriedIn.add(u.husband);
    } else if (u.wife) {
      marriedIn.add(u.wife);
    }
  }
  const linkedChildren = new Set(links.map((l) => l.child));
  const fatherless: Report["assumed"]["fatherless"] = [];
  for (const g of gens) {
    if (g.number === 1) continue;
    for (const p of g.persons) {
      if (linkedChildren.has(p.id) || marriedIn.has(p.id)) continue;
      fatherless.push({
        id: p.id,
        name: p.name,
        generation: g.number,
        gender: p.gender,
        marriedIn: false,
      });
    }
  }

  // 6. 丢弃字段
  const droppedPersons = new Map<string, string[]>();
  for (const g of gens) {
    for (const p of g.persons) {
      if (p.married_to !== undefined) {
        (droppedPersons.get(p.id) ?? droppedPersons.set(p.id, []).get(p.id)!).push("married_to");
      }
      if (p.relationships !== undefined) {
        (droppedPersons.get(p.id) ?? droppedPersons.set(p.id, []).get(p.id)!).push("relationships");
      }
    }
  }

  const createdUnions: Record<string, number> = {};
  for (const u of unions) createdUnions[u.kind] = (createdUnions[u.kind] ?? 0) + 1;
  const createdLinks: Record<string, number> = {};
  for (const l of links) createdLinks[l.kind] = (createdLinks[l.kind] ?? 0) + 1;

  const report: Report = {
    project: projectDir,
    generations: gens.length,
    persons: personIndex.size,
    dropped,
    created: { unions: createdUnions, childLinks: createdLinks },
    assumed: { unknownMother, adoptionMismatch, fatherless },
    droppedComments: gens.flatMap((g) =>
      g.comments.map((text) => ({ generation: g.number, text })),
    ),
  };

  return { gens, unions, links, report, droppedPersons };
}

// ── 写 ──────────────────────────────────────────────────────────────────────

function orderedPerson(p: OldPerson): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of PERSON_FIELD_ORDER) {
    if (p[key] !== undefined) out[key] = p[key];
  }
  // 保底：不在字段表里的键（未来新增字段）原样带上，避免静默丢数据
  for (const key of Object.keys(p)) {
    if (key === "married_to" || key === "relationships") continue;
    if (out[key] === undefined) out[key] = p[key];
  }
  return out;
}

function orderedUnion(u: UnionOut): Record<string, any> {
  const out: Record<string, any> = { id: u.id };
  for (const key of ["husband", "wife", "external_husband", "external_wife", "order", "kind", "notes"] as const) {
    if (u[key] !== undefined) out[key] = u[key];
  }
  return out;
}

function writeProject(
  projectDir: string,
  migrated: MigrationResult,
): void {
  const { gens, unions, links } = migrated;
  const unionGen = new Map<string, number>();
  for (const u of unions) {
    const side = u.husband ?? u.wife;
    const gen = side ? gens.find((g) => g.persons.some((p) => p.id === side))?.number : undefined;
    unionGen.set(u.id, gen ?? 1);
  }

  for (const g of gens) {
    const doc: Record<string, any> = {};
    doc.meta = g.meta;
    doc.persons = g.persons.map(orderedPerson);
    const genUnions = unions.filter((u) => unionGen.get(u.id) === g.number).map(orderedUnion);
    const genLinks = links
      .filter((l) => unionGen.get(l.union) === g.number)
      .map((l) => {
        const out: Record<string, any> = { union: l.union, child: l.child, kind: l.kind };
        if (l.notes !== undefined) out.notes = l.notes;
        return out;
      });
    if (genUnions.length > 0) doc.unions = genUnions;
    if (genLinks.length > 0) doc.child_links = genLinks;
    writeFileSync(g.path, stringifyToml(doc), "utf8");
  }
}

function backupOnce(projectDir: string): string {
  const dest = `${projectDir}.pre-unions`;
  if (existsSync(dest)) return dest;
  cpSync(projectDir, dest, {
    recursive: true,
    filter: (src) => {
      const rel = src.slice(projectDir.length + 1);
      if (rel === "output" || rel.startsWith("output/")) return false;
      if (rel === "verify-out-gen" || rel.startsWith("verify-out-gen/")) return false;
      return true;
    },
  });
  return dest;
}

// ── 对外 API ─────────────────────────────────────────────────────────────────

/** 迁移计算的结果：新单元、新挂靠、对账与推断报告。 */
export type MigrationResult = {
  gens: GenFile[];
  unions: UnionOut[];
  links: ChildLinkOut[];
  report: Report;
  droppedPersons: Map<string, string[]>;
};

/** 项目里是否还有待迁移的 `[[relationships]]`（幂等判据）。 */
export function hasLegacyRelationships(projectDir: string): boolean {
  return readGenerations(projectDir).some((g) => g.relationships.length > 0);
}

/** 在内存里算迁移结果，不写盘。 */
export function migrateProject(projectDir: string): MigrationResult {
  return migrate(projectDir);
}

/**
 * 备份后重写各世代 `persons.toml`，并把报告写到 `<projectDir>.migration-report.json`。
 * 返回备份目录与报告路径。
 */
export function writeMigratedProject(
  projectDir: string,
  migrated: MigrationResult,
): { backupDir: string; reportPath: string } {
  // 防呆：已经是单元模型的项目再写一次会把 unions/child_links 洗成空。
  if (!hasLegacyRelationships(projectDir)) {
    throw new Error(`${projectDir} 没有 [[relationships]]，已迁移过；拒绝重写（幂等保护）`);
  }
  const backupDir = backupOnce(projectDir);
  writeProject(projectDir, migrated);
  const reportPath = `${projectDir}.migration-report.json`;
  writeFileSync(reportPath, JSON.stringify(migrated.report, null, 2), "utf8");
  return { backupDir, reportPath };
}

