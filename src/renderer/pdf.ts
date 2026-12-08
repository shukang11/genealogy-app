/**
 * PDF 打印模板：封面 + 欧体世系录。
 *
 * 自包含静态 HTML（不引 app.js / 人物抽屉 / 导出站 CSS），由 `PdfOutputPlugin` 交给
 * headless Chromium 打印，样式全部内联。名录一人一块，配偶与子女列在该人名下。
 */
import { generationLabel, type Family } from "../core";
import { compareBirthOrder, rankText } from "./birth-order";
import { escapeHtml } from "./page";
import { buildFamilyView, type ViewPerson } from "./family-view";

type ChildKind = "birth" | "out" | "adopted";

type ChildEntry = {
  person: ViewPerson;
  kind: ChildKind;
  /** kind 为 "out" 时的嗣父名。 */
  adoptiveNames: string[];
  /** 该子兼祧多房。 */
  concurrent: boolean;
};

/** 「生 - 卒」，缺一半也照写。 */
function formatLife(person: ViewPerson): string {
  if (!person.birth_year && !person.death_year) return "";
  let text = person.birth_year ? String(person.birth_year) : "";
  text += " - ";
  if (person.death_year) text += String(person.death_year);
  else if (person.birth_year) text += "今";
  return text;
}

/** 一世的排行：排行号、否则生年、否则按 id。 */
const byOrder = (a: ViewPerson, b: ViewPerson): number =>
  compareBirthOrder(
    { id: a.id, birthOrder: a.birth_order, birthYear: a.birth_year },
    { id: b.id, birthOrder: b.birth_order, birthYear: b.birth_year },
  );

/** 去掉打头的「适」，让调用方自己加标签：把「适张氏」写成「（张氏）」。 */
function marriedRest(text: string | undefined): string {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("适") ? trimmed.slice(1).trim() : trimmed;
}

/** `长子 文昇`；缺一半就只写另一半。 */
function childLabel(person: ViewPerson): string {
  const order = rankText(person.birth_order_text) ?? "";
  const name = person.name ?? "";
  return order && name ? `${order} ${name}` : order || name;
}

type Kin = { spouses: Map<string, ViewPerson[]>; children: Map<string, ChildEntry[]> };

/**
 * 配偶与子女挂靠：婚配按 `m` 行，子女按 `c`（生父）与 `a`（嗣父）。
 *
 * 无生父、只有嗣父的孩子挂在首位嗣父名下（世系图也这么落位）；有生父的孩子在
 * 生父名下标「出嗣」，在每位嗣父名下标「嗣」。
 */
function indexKin(family: Family, byId: Map<string, ViewPerson>): Kin {
  const spouses = new Map<string, ViewPerson[]>();
  const buckets = new Map<string, Map<string, ChildEntry>>();
  const addSpouse = (owner: string, other: string): void => {
    const person = byId.get(other);
    if (!person || owner === other) return;
    const list = spouses.get(owner) ?? [];
    if (!list.some((entry) => entry.id === other)) list.push(person);
    spouses.set(owner, list);
  };
  const ensure = (parentId: string, childId: string): ChildEntry => {
    const person = byId.get(childId)!;
    let bucket = buckets.get(parentId);
    if (!bucket) buckets.set(parentId, (bucket = new Map()));
    let entry = bucket.get(childId);
    if (!entry) bucket.set(childId, (entry = { person, kind: "birth", adoptiveNames: [], concurrent: false }));
    return entry;
  };

  const bioFather = new Map<string, string>();
  const adopters = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      for (const wife of row.slice(1)) {
        addSpouse(row[0]!, wife);
        addSpouse(wife, row[0]!);
      }
    }
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      for (const kid of kids) if (!bioFather.has(kid)) bioFather.set(kid, father);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) adopters.set(kid, [...(adopters.get(kid) ?? []), adopter]);
    }
  }

  for (const [kid, father] of bioFather) if (byId.has(kid)) ensure(father, kid);
  for (const [kid, list] of adopters) {
    if (!byId.has(kid)) continue;
    const biological = bioFather.get(kid);
    if (!biological) {
      ensure(list[0]!, kid);
      continue;
    }
    const concurrent = list.length > 1;
    const names = [...new Set(list.map((id) => byId.get(id)?.name).filter((name): name is string => !!name))];
    for (const adopter of list) {
      const out = ensure(biological, kid);
      Object.assign(out, { kind: "out" as ChildKind, adoptiveNames: names, concurrent });
      const adopted = ensure(adopter, kid);
      if (adopted.kind !== "out") adopted.kind = "adopted";
      adopted.concurrent = concurrent;
    }
  }

  const children = new Map<string, ChildEntry[]>();
  for (const [parentId, bucket] of buckets) {
    children.set(parentId, [...bucket.values()].sort((a, b) => byOrder(a.person, b.person)));
  }
  return { spouses, children };
}

/** 一行子女：排行 + 名，再写出嗣 / 嗣 / 兼祧，最后写适。 */
function formatChildLine(entry: ChildEntry): string {
  let line = childLabel(entry.person);
  if (entry.kind === "out") {
    line += `（${entry.adoptiveNames.length > 0 ? `出嗣 ${entry.adoptiveNames.join("、")}` : "出嗣"}）`;
  } else if (entry.kind === "adopted") {
    line += entry.concurrent ? "（嗣，兼祧）" : "（嗣）";
  }
  const rest = marriedRest(entry.person.married_to);
  return rest ? `${line}（适 ${rest}）` : line;
}

const STYLES = `
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", serif; color: #2b2b2b; font-size: 11pt; line-height: 1.7; }
  .cover { height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; page-break-after: always; }
  .cover .brand { font-size: 10pt; letter-spacing: 0.2em; color: #8b2500; }
  .cover h1 { font-size: 40pt; font-weight: 700; color: #2b2b2b; margin: 24px 0 8px; }
  .cover .desc { font-size: 12pt; color: #666; max-width: 60%; }
  .cover .meta { margin-top: 40px; font-size: 12pt; color: #444; }
  .cover .version { margin-top: 8px; font-size: 9pt; color: #999; }
  .roster-title { font-size: 18pt; font-weight: 700; text-align: center; margin-bottom: 8px; }
  .roster-legend { text-align: center; font-size: 9pt; color: #666; margin-bottom: 18px; }
  .gen-section { margin-bottom: 22px; }
  .gen-section h2 { font-size: 13pt; color: #8b2500; border-bottom: 2px solid #8b2500; padding-bottom: 4px; margin-bottom: 10px; }
  .person-block { margin: 0 0 12px; padding: 2px 0 2px 12px; border-left: 3px solid #7a7a7a; page-break-inside: avoid; break-inside: avoid; }
  .pb-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.65em; }
  .pb-head .ord, .pb-head .name { font-weight: 700; }
  .pb-head .name { font-size: 13pt; }
  .kin { margin-top: 2px; }
  .kin .label { font-weight: 700; }
  .children { list-style: none; margin: 2px 0 0 1.2em; padding: 0; }
  .empty { color: #999; font-size: 10pt; }
`;

function renderPersonBlock(person: ViewPerson, kin: Kin): string {
  const married = marriedRest(person.married_to);
  const head: string[] = [];
  if (person.birth_order_text) head.push(`<span class="ord">${escapeHtml(person.birth_order_text)}</span>`);
  head.push(`<span class="name">${escapeHtml(person.name)}</span>`);
  if (person.courtesy_name) head.push(`<span class="zi">${escapeHtml(person.courtesy_name)}</span>`);
  const life = formatLife(person);
  if (life) head.push(`<span class="life">${life}</span>`);

  const lines: string[] = [];
  if (married) lines.push(`        <p class="kin"><span class="label">适</span> ${escapeHtml(married)}</p>`);
  (kin.spouses.get(person.id) ?? []).forEach((spouse, index) => {
    const spouseLife = formatLife(spouse);
    const label = index === 0 ? "配" : "又配";
    lines.push(
      `        <p class="kin"><span class="label">${label}</span> ${escapeHtml(spouse.name)}${spouseLife ? `（${spouseLife}）` : ""}</p>`,
    );
  });
  const children = kin.children.get(person.id) ?? [];
  if (children.length > 0) {
    const items = children.map((entry) => `<li>${escapeHtml(formatChildLine(entry))}</li>`).join("");
    lines.push(`        <div class="kin"><span class="label">子女</span><ul class="children">${items}</ul></div>`);
  }

  return `      <div class="person-block">
        <div class="pb-head">${head.join("")}</div>
${lines.length > 0 ? lines.join("\n") + "\n" : ""}      </div>`;
}

/** 渲染 PDF 打印模板。 */
export function renderPdfTemplate(family: Family): string {
  const view = buildFamilyView(family);
  const byId = new Map(view.allPersons.map((person) => [person.id, person]));
  const kin = indexKin(family, byId);

  // 封面谱题：title（可选）优先，缺省回退项目名
  const coverTitle = view.project.title || view.project.name;
  const now = new Date();
  const generatedText = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;

  const sections = [...view.generations].sort((a, b) => a.number - b.number);
  const roster =
    sections.length === 0
      ? `      <p class="empty">暂无族人数据。</p>`
      : sections
          .map((gen) => {
            const blocks = [...gen.persons].sort(byOrder).map((person) => renderPersonBlock(person, kin)).join("\n");
            return `      <div class="gen-section">
        <h2>${escapeHtml(generationLabel(gen.number, gen.name))}</h2>
${blocks}
      </div>`;
          })
          .join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8"/>
    <title>${escapeHtml(coverTitle)} - 族谱</title>
    <style>${STYLES}</style>
  </head>
  <body>
    <section class="cover">
      <div class="brand">族谱</div>
      <h1>${escapeHtml(coverTitle)}</h1>
      <p class="meta">${view.totalGenerations} 世 · ${view.totalPersons} 人</p>
      <p class="version">生成于 ${generatedText}</p>
    </section>

    <section>
      <h1 class="roster-title">族人名录</h1>
      <p class="roster-legend">配＝配偶 · 子女只列名，履历见其本世 · 适＝出嫁 · 出嗣＝过继 · 嗣＝入继 · 兼祧＝两房并承</p>
${roster}
    </section>
  </body>
</html>
`;
}
