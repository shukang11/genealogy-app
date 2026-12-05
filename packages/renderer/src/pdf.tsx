/**
 * PDF Print Template — cover + 欧体世系录.
 *
 * Pure static HTML (no app.js/d3/tailwind): a self-contained printable
 * document consumed by PdfOutputPlugin (headless Chromium → PDF). All
 * styling lives in an inline <style> so the PDF is fully standalone.
 *
 * Roster layout: one block per person. Spouses and children are listed
 * under that person; a child's own birth/death stay on the child's block.
 */

/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import type { Person, Relationship, TemplateData } from "@genealogy/core";
import { generationLabel } from "@genealogy/core";
import { compareBirthOrder, rankText } from "./birth-order";

// ─── Props ──────────────────────────────────────────────────────────────────

interface PdfTemplateProps {
  project: TemplateData["project"];
  familyData: TemplateData;
}

type ChildKind = "birth" | "out" | "adopted";

interface ChildEntry {
  person: Person;
  kind: ChildKind;
  /** Adoptive parents when kind is "out". */
  adoptiveNames: string[];
  /** True when the child is heir to more than one house. */
  concurrent: boolean;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Format a life span: "birth - death" (missing halves tolerated). */
function formatLife(p: { birth_year?: number; death_year?: number }): string {
  if (!p.birth_year && !p.death_year) return "";
  let s = "";
  if (p.birth_year) s += String(p.birth_year);
  s += " - ";
  if (p.death_year) s += String(p.death_year);
  else if (p.birth_year) s += "今";
  return s;
}

/** Stable order within a generation: birth_order, else birth_year, else id. */
function byOrder(
  a: { birth_order?: number; birth_year?: number; id: string },
  b: { birth_order?: number; birth_year?: number; id: string },
): number {
  return compareBirthOrder(
    { id: a.id, birthOrder: a.birth_order, birthYear: a.birth_year },
    { id: b.id, birthOrder: b.birth_order, birthYear: b.birth_year },
  );
}

/** Persons keyed by id. Generation rows win over the flat list when both exist. */
function indexPersons(data: TemplateData): Map<string, Person> {
  const map = new Map<string, Person>();
  for (const person of data.allPersons ?? []) map.set(person.id, person);
  for (const gen of data.generations ?? []) {
    for (const person of gen.persons ?? []) map.set(person.id, person);
  }
  return map;
}

/**
 * Strip a leading 适 so callers can supply their own label.
 * `适赵氏` → `赵氏`; `苏州赵氏` stays unchanged.
 */
function marriedRest(text: string | undefined): string {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("适")) return trimmed.slice(1).trim();
  return trimmed;
}

/** `长子 文昇`, or just the name / order when the other half is missing. */
function childLabel(person: Person): string {
  const order = rankText(person.birth_order_text) ?? "";
  const name = person.name ?? "";
  if (order && name) return `${order} ${name}`;
  return order || name;
}

/**
 * Group spouse and child links for the roster.
 * Children attach only to the parent recorded on the relationship.
 * A more specific adoption link replaces a plain parent_child line for the same pair.
 */
function indexKin(data: TemplateData, byId: Map<string, Person>): {
  spouses: Map<string, Person[]>;
  children: Map<string, ChildEntry[]>;
} {
  const spouses = new Map<string, Person[]>();
  const childMaps = new Map<string, Map<string, ChildEntry>>();
  const rels = data.allRelationships ?? [];

  const addSpouse = (ownerId: string, otherId: string) => {
    if (!otherId || otherId === ownerId) return;
    const other = byId.get(otherId);
    if (!other) return;
    const list = spouses.get(ownerId) ?? [];
    if (!list.some((person) => person.id === other.id)) list.push(other);
    spouses.set(ownerId, list);
  };

  const ensureChild = (parentId: string, child: Person): ChildEntry => {
    let bucket = childMaps.get(parentId);
    if (!bucket) {
      bucket = new Map();
      childMaps.set(parentId, bucket);
    }
    let entry = bucket.get(child.id);
    if (!entry) {
      entry = { person: child, kind: "birth", adoptiveNames: [], concurrent: false };
      bucket.set(child.id, entry);
    }
    return entry;
  };

  const outGroups = new Map<string, Relationship[]>();
  for (const rel of rels) {
    if (rel.type !== "adoption_out" || !rel.adoptive_child) continue;
    const list = outGroups.get(rel.adoptive_child) ?? [];
    list.push(rel);
    outGroups.set(rel.adoptive_child, list);
  }

  for (const rel of rels) {
    if (rel.type === "spouse") {
      addSpouse(rel.person1, rel.person2);
      addSpouse(rel.person2, rel.person1);
      continue;
    }
    if (rel.type === "parent_child" && rel.parent && rel.child) {
      const child = byId.get(rel.child);
      if (child) ensureChild(rel.parent, child);
      continue;
    }
    if (rel.type === "adoption" && rel.parent && rel.child) {
      const child = byId.get(rel.child);
      if (!child) continue;
      const entry = ensureChild(rel.parent, child);
      if (entry.kind === "birth") entry.kind = "adopted";
    }
  }

  for (const [childId, records] of outGroups) {
    const child = byId.get(childId);
    if (!child) continue;
    const concurrent = records.length > 1;
    const adoptiveNames: string[] = [];
    for (const rel of records) {
      if (rel.type !== "adoption_out") continue;
      const name = byId.get(rel.adoptive_parent)?.name;
      if (name && !adoptiveNames.includes(name)) adoptiveNames.push(name);
    }
    for (const rel of records) {
      if (rel.type !== "adoption_out" || !rel.biological_parent || !rel.adoptive_parent) continue;
      const biological = ensureChild(rel.biological_parent, child);
      biological.kind = "out";
      biological.adoptiveNames = adoptiveNames;
      biological.concurrent = concurrent;

      const adopted = ensureChild(rel.adoptive_parent, child);
      if (adopted.kind !== "out") adopted.kind = "adopted";
      adopted.concurrent = concurrent;
    }
  }

  const children = new Map<string, ChildEntry[]>();
  for (const [parentId, bucket] of childMaps) {
    children.set(
      parentId,
      [...bucket.values()].sort((a, b) => byOrder(a.person, b.person)),
    );
  }
  return { spouses, children };
}

/** One child line: order + name, then 出嗣 / 嗣 / 兼祧, then 适. */
function formatChildLine(entry: ChildEntry): string {
  let line = childLabel(entry.person);
  if (entry.kind === "out") {
    const who = entry.adoptiveNames.length > 0 ? `出嗣 ${entry.adoptiveNames.join("、")}` : "出嗣";
    line += `（${who}）`;
  } else if (entry.kind === "adopted") {
    line += entry.concurrent ? "（嗣，兼祧）" : "（嗣）";
  }
  const rest = marriedRest(entry.person.married_to);
  if (rest) line += `（适 ${rest}）`;
  return line;
}

// ─── Component ──────────────────────────────────────────────────────────────

function PdfTemplate({ project, familyData }: PdfTemplateProps) {
  const generations = (familyData.generations ?? [])
    .slice()
    .sort((a, b) => a.number - b.number);

  const byId = indexPersons(familyData);
  const kin = indexKin(familyData, byId);

  // 封面谱题：project.title（可选）优先，缺省回退项目名
  const coverTitle = project.title || project.name;
  // 出版时间（生成时刻）；简单生成不引入干支，保持可读
  const now = new Date();
  const generatedText = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;

  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="UTF-8" />
        <title>{`${coverTitle} - 族谱`}</title>
        <style>{`
          @page { size: A4; margin: 18mm; }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", serif;
            color: #2b2b2b;
            font-size: 11pt;
            line-height: 1.7;
          }
          /* ── Cover ── */
          .cover {
            height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            page-break-after: always;
          }
          .cover .brand { font-size: 10pt; letter-spacing: 0.2em; color: #8b2500; }
          .cover h1 { font-size: 40pt; font-weight: 700; color: #2b2b2b; margin: 24px 0 8px; }
          .cover .desc { font-size: 12pt; color: #666; max-width: 60%; }
          .cover .meta { margin-top: 40px; font-size: 12pt; color: #444; }
          .cover .version { margin-top: 8px; font-size: 9pt; color: #999; }
          /* ── Roster ── */
          .roster-title {
            font-size: 18pt;
            font-weight: 700;
            text-align: center;
            margin-bottom: 8px;
          }
          .roster-legend {
            text-align: center;
            font-size: 9pt;
            color: #666;
            margin-bottom: 18px;
          }
          .gen-section { margin-bottom: 22px; }
          .gen-section h2 {
            font-size: 13pt;
            color: #8b2500;
            border-bottom: 2px solid #8b2500;
            padding-bottom: 4px;
            margin-bottom: 10px;
          }
          .person-block {
            margin: 0 0 12px;
            padding: 2px 0 2px 12px;
            border-left: 3px solid #7a7a7a;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .pb-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.65em; }
          .pb-head .ord { font-weight: 700; }
          .pb-head .name { font-weight: 700; font-size: 13pt; }
          .kin { margin-top: 2px; }
          .kin .label { font-weight: 700; }
          .children { list-style: none; margin: 2px 0 0 1.2em; padding: 0; }
          .empty { color: #999; font-size: 10pt; }
        `}</style>
      </head>
      <body>
        {/* ── Cover ── */}
        <section className="cover">
          <div className="brand">族谱</div>
          <h1>{coverTitle}</h1>
          {project.description ? <p className="desc">{project.description}</p> : null}
          <p className="meta">
            {familyData.totalGenerations} 世 · {familyData.totalPersons} 人
          </p>
          <p className="version">生成于 {generatedText}</p>
        </section>

        {/* ── Roster ── */}
        <section>
          <h1 className="roster-title">族人名录</h1>
          <p className="roster-legend">配＝配偶 · 子女只列名，履历见其本世 · 适＝出嫁 · 出嗣＝过继 · 嗣＝入继 · 兼祧＝两房并承</p>
          {generations.length === 0 ? (
            <p className="empty">暂无族人数据。</p>
          ) : (
            generations.map((gen) => (
              <div className="gen-section" key={gen.number}>
                <h2>{generationLabel(gen.number, gen.name)}</h2>
                {(gen.persons ?? []).slice().sort(byOrder).map((person) => {
                  const spouseList = kin.spouses.get(person.id) ?? [];
                  const childList = kin.children.get(person.id) ?? [];
                  const married = marriedRest(person.married_to);
                  return (
                    <div className="person-block" key={person.id}>
                      <div className="pb-head">
                        {person.birth_order_text ? <span className="ord">{person.birth_order_text}</span> : null}
                        <span className="name">{person.name ?? ""}</span>
                        {person.courtesy_name ? <span className="zi">{person.courtesy_name}</span> : null}
                        {formatLife(person) ? <span className="life">{formatLife(person)}</span> : null}
                      </div>
                      {married ? (
                        <p className="kin"><span className="label">适</span> {married}</p>
                      ) : null}
                      {spouseList.map((spouse, index) => (
                        <p className="kin" key={spouse.id}>
                          <span className="label">{index === 0 ? "配" : "又配"}</span> {spouse.name}
                          {formatLife(spouse) ? `（${formatLife(spouse)}）` : ""}
                        </p>
                      ))}
                      {childList.length > 0 ? (
                        <div className="kin">
                          <span className="label">子女</span>
                          <ul className="children">
                            {childList.map((entry) => (
                              <li key={entry.person.id}>{formatChildLine(entry)}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </section>
      </body>
    </html>
  );
}

// ─── Render Entry Point ─────────────────────────────────────────────────────

/**
 * Render the PDF print template to a complete HTML string.
 */
export function renderPdfTemplate(data: TemplateData): string {
  const html = renderToStaticMarkup(
    <PdfTemplate project={data.project} familyData={data} />,
  );
  return "<!DOCTYPE html>\n" + html;
}
