/// <reference lib="dom" />

import { compareBirthOrder, rankText } from "./birth-order";

const SHELL_IDS = ["panel-name", "panel-close", "detail-grid", "relations-container"] as const;

const FACT_ORDER = ["courtesy", "gender", "life", "rank", "generation"] as const;

const KIN_ORDER = ["parents", "spouses", "children", "siblings"] as const;

const FACT_LABEL = {
  courtesy: "字",
  gender: "性别",
  life: "生卒",
  rank: "排行",
  generation: "世次",
} as const;

const SECTION_TITLE = {
  parents: "父母",
  spouses: "配偶",
  children: "子女",
  siblings: "兄弟姐妹",
} as const;

const CLASS_NAME = {
  section: "relation-section",
  list: "relation-list",
  row: "kin-row",
  prefix: "kin-prefix",
  name: "kin-name",
  tag: "tag",
  empty: "no-rel",
  label: "label",
  value: "value",
} as const;

const EMPTY_KIN = "暂无已登记的关系";
const NAME_FALLBACK = "详情";

declare const personIdBrand: unique symbol;
declare const rankTextBrand: unique symbol;
declare const displayNameBrand: unique symbol;

type PersonId = string & { readonly [personIdBrand]: true };

type RankText = string & { readonly [rankTextBrand]: true };

type DisplayName = string & { readonly [displayNameBrand]: true };

export type RawPerson = {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly gender?: unknown;
  readonly courtesy_name?: unknown;
  readonly birth_year?: unknown;
  readonly death_year?: unknown;
  readonly birth_order?: unknown;
  readonly birth_order_text?: unknown;
  readonly generation?: unknown;
};

export type RawRel = {
  readonly type?: unknown;
  readonly parent?: unknown;
  readonly child?: unknown;
  readonly person1?: unknown;
  readonly person2?: unknown;
};

export type RawGraph = {
  readonly persons?: unknown;
  readonly relationships?: unknown;
};

export type PanelHost = {
  readonly panel: HTMLElement;
  readonly readGraph: () => RawGraph;
};

export type PanelController = {
  open(personId: string): void;
  close(): void;
};

export class PanelShellError extends Error {
  readonly missing: readonly string[];

  constructor(missing: readonly string[]) {
    super(`detail panel shell missing: ${missing.join(", ")}`);
    this.name = "PanelShellError";
    this.missing = missing;
  }
}

type DisplayedGender = "男" | "女";

type IndexedPerson = {
  readonly id: PersonId;
  readonly name: DisplayName;
  readonly gender: DisplayedGender;
  readonly courtesyName?: DisplayName;
  readonly birthYear?: number;
  readonly deathYear?: number;
  readonly birthOrder?: number;
  readonly rankText?: RankText;
  readonly generation?: number;
};

type ParentChildRel = {
  readonly type: "parent_child";
  readonly parent: PersonId;
  readonly child: PersonId;
};

type SpouseRel = {
  readonly type: "spouse";
  readonly person1: PersonId;
  readonly person2: PersonId;
};

type IndexedRel = ParentChildRel | SpouseRel;

type Genealogy = {
  readonly byId: ReadonlyMap<string, IndexedPerson>;
  readonly rels: readonly IndexedRel[];
};

type KinLink = {
  readonly personId: PersonId;
  readonly name: DisplayName;
};

type ParentRow = { readonly role: "parent"; readonly link: KinLink };
type SpouseRow = { readonly role: "spouse"; readonly link: KinLink };
type SiblingRow = { readonly role: "sibling"; readonly link: KinLink };

type ChildPrefix =
  | { readonly kind: "rank"; readonly text: RankText }
  | { readonly kind: "mark" };

type ChildRow = {
  readonly role: "child";
  readonly link: KinLink;
  readonly prefix: ChildPrefix;
};

type PlainRow = ParentRow | SpouseRow | SiblingRow;

type KinSections = {
  readonly parents: readonly ParentRow[];
  readonly spouses: readonly SpouseRow[];
  readonly children: readonly ChildRow[];
  readonly siblings: readonly SiblingRow[];
};

type Fact =
  | { readonly kind: "courtesy"; readonly text: DisplayName }
  | { readonly kind: "gender"; readonly text: DisplayedGender }
  | { readonly kind: "life"; readonly text: string }
  | { readonly kind: "rank"; readonly text: RankText }
  | { readonly kind: "generation"; readonly text: string };

type PersonCard = {
  readonly personId: PersonId;
  readonly name: DisplayName;
  readonly facts: readonly Fact[];
  readonly kin: KinSections;
};

type ShellNodes = {
  readonly panel: HTMLElement;
  readonly name: HTMLElement;
  readonly close: HTMLElement;
  readonly grid: HTMLElement;
  readonly relations: HTMLElement;
};

const mounted = new WeakMap<HTMLElement, PanelController>();

type Covers<Union extends string, List extends readonly Union[]> =
  Exclude<Union, List[number]> extends never ? true : never;

const factOrderCovers: Covers<Fact["kind"], typeof FACT_ORDER> = true;
const factLabelCovers: Exclude<Fact["kind"], keyof typeof FACT_LABEL> extends never ? true : never = true;
const kinOrderCovers: Covers<keyof KinSections, typeof KIN_ORDER> = true;
const sectionTitleCovers: Exclude<keyof KinSections, keyof typeof SECTION_TITLE> extends never ? true : never = true;

void factOrderCovers;
void factLabelCovers;
void kinOrderCovers;
void sectionTitleCovers;

/**
 * Bind one drawer. A second call on the same element returns the existing
 * controller, so the document click listener is registered only once.
 * An incomplete shell throws before that element is remembered.
 */
export function mount(host: PanelHost): PanelController {
  const existing = mounted.get(host.panel);
  if (existing) return existing;

  const shell = assertShell(host.panel);
  const controller = createController(host, shell);
  host.panel.setAttribute("role", "dialog");
  host.panel.setAttribute("aria-labelledby", "panel-name");
  shell.name.tabIndex = -1;
  mounted.set(host.panel, controller);
  return controller;
}

declare global {
  var PersonPanel: { mount: typeof mount } | undefined;
}

globalThis.PersonPanel = { mount };

function assertShell(panel: HTMLElement): ShellNodes {
  const missing: string[] = [];
  const name = takeShellNode(panel, "panel-name", missing);
  const close = takeShellNode(panel, "panel-close", missing);
  const grid = takeShellNode(panel, "detail-grid", missing);
  const relations = takeShellNode(panel, "relations-container", missing);
  if (!name || !close || !grid || !relations) throw new PanelShellError(missing);
  return { panel, name, close, grid, relations };
}

function takeShellNode(panel: HTMLElement, id: string, missing: string[]): HTMLElement | null {
  const node = panel.querySelector("#" + id);
  if (node instanceof HTMLElement) return node;
  missing.push(id);
  return null;
}

function createController(host: PanelHost, shell: ShellNodes): PanelController {
  let suppressDismiss = false;
  let shownId: string | null = null;
  let renderedFacts = "";
  let renderedKin = "";

  function open(personId: string): void {
    suppressDismiss = true;
    queueMicrotask(() => {
      suppressDismiss = false;
    });

    const card = buildCard(personId, parseGraph(host.readGraph()));
    if (!card) return;

    const body = shell.panel.querySelector(".panel-body");
    const scrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
    const sameOpen = shell.panel.classList.contains("open") && shownId === personId;

    shell.name.textContent = card.name;
    renderedFacts = replaceHtml(shell.grid, renderFacts(card.facts), renderedFacts);
    renderedKin = replaceHtml(shell.relations, renderKin(card.kin), renderedKin);
    shell.panel.classList.add("open");
    shownId = personId;

    if (sameOpen) {
      if (body instanceof HTMLElement && body.scrollTop !== scrollTop) body.scrollTop = scrollTop;
      return;
    }

    if (body instanceof HTMLElement) body.scrollTop = 0;
    shell.name.focus();
  }

  function close(): void {
    shell.panel.classList.remove("open");
  }

  function onClick(event: MouseEvent): void {
    if (suppressDismiss) return;
    const target = event.target;
    if (!(target instanceof Element)) return;

    const kin = target.closest("button." + CLASS_NAME.row);
    if (kin && shell.panel.contains(kin)) {
      const personId = kin.getAttribute("data-person-id");
      if (personId) open(personId);
      return;
    }

    const closeButton = target.closest("#panel-close");
    if (closeButton && shell.panel.contains(closeButton)) {
      close();
      return;
    }

    const svg = target.closest("svg");
    const tree = document.getElementById("tree-container");
    if (svg && tree?.contains(svg) && !shell.panel.contains(svg)) close();
  }

  document.addEventListener("click", onClick);
  return { open, close };
}

function replaceHtml(node: HTMLElement, html: string, previous: string): string {
  if (html !== previous) node.innerHTML = html;
  return html;
}

function parseGraph(raw: RawGraph): Genealogy {
  const byId = indexPersons(asList(raw.persons));
  return { byId, rels: indexRels(asList(raw.relationships), byId) };
}

function asList(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function indexPersons(list: readonly unknown[]): Map<string, IndexedPerson> {
  const byId = new Map<string, IndexedPerson>();
  for (const item of list) {
    const person = indexPerson(item);
    if (!person || byId.has(person.id)) continue;
    byId.set(person.id, person);
  }
  return byId;
}

function indexPerson(item: unknown): IndexedPerson | null {
  if (!isRecord(item)) return null;
  const raw = item as RawPerson;
  if (typeof raw.id !== "string" || raw.id.length === 0) return null;
  const courtesyName = optionalDisplayName(raw.courtesy_name);
  const birthYear = finiteNumber(raw.birth_year);
  const deathYear = finiteNumber(raw.death_year);
  const birthOrder = finiteNumber(raw.birth_order);
  const rank = rankText(raw.birth_order_text);
  const generation = positiveInteger(raw.generation);
  return {
    id: raw.id as PersonId,
    name: displayName(raw.name),
    gender: raw.gender === "male" ? "男" : "女",
    ...(courtesyName ? { courtesyName } : {}),
    ...(birthYear !== undefined ? { birthYear } : {}),
    ...(deathYear !== undefined ? { deathYear } : {}),
    ...(birthOrder !== undefined ? { birthOrder } : {}),
    ...(rank ? { rankText: rank as RankText } : {}),
    ...(generation !== undefined ? { generation } : {}),
  };
}

function indexRels(list: readonly unknown[], byId: ReadonlyMap<string, IndexedPerson>): IndexedRel[] {
  const rels: IndexedRel[] = [];
  for (const item of list) {
    const rel = indexRel(item, byId);
    if (rel) rels.push(rel);
  }
  return rels;
}

function indexRel(item: unknown, byId: ReadonlyMap<string, IndexedPerson>): IndexedRel | null {
  if (!isRecord(item)) return null;
  const raw = item as RawRel;
  if (raw.type === "parent_child") {
    if (!knownId(raw.parent, byId) || !knownId(raw.child, byId) || raw.parent === raw.child) return null;
    return { type: "parent_child", parent: raw.parent, child: raw.child };
  }
  if (raw.type === "spouse") {
    if (!knownId(raw.person1, byId) || !knownId(raw.person2, byId) || raw.person1 === raw.person2) return null;
    return { type: "spouse", person1: raw.person1, person2: raw.person2 };
  }
  return null;
}

function knownId(value: unknown, byId: ReadonlyMap<string, IndexedPerson>): value is PersonId {
  return typeof value === "string" && value.length > 0 && byId.has(value);
}

function isRecord(value: unknown): value is object {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function displayName(value: unknown): DisplayName {
  const text = typeof value === "string" ? value.trim() : "";
  return (text || NAME_FALLBACK) as DisplayName;
}

function optionalDisplayName(value: unknown): DisplayName | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text ? (text as DisplayName) : undefined;
}

function buildCard(personId: string, graph: Genealogy): PersonCard | null {
  const person = graph.byId.get(personId);
  if (!person) return null;
  return {
    personId: person.id,
    name: person.name,
    facts: buildFacts(person),
    kin: kinSections(person, graph),
  };
}

function buildFacts(person: IndexedPerson): Fact[] {
  const facts: Fact[] = [];
  for (const kind of FACT_ORDER) {
    if (kind === "courtesy" && person.courtesyName) facts.push({ kind, text: person.courtesyName });
    else if (kind === "gender") facts.push({ kind, text: person.gender });
    else if (kind === "life") {
      const text = lifeText(person);
      if (text) facts.push({ kind, text });
    } else if (kind === "rank" && person.rankText) facts.push({ kind, text: person.rankText });
    else if (kind === "generation" && person.generation !== undefined) {
      facts.push({ kind, text: `第${person.generation}世` });
    }
  }
  return facts;
}

function lifeText(person: IndexedPerson): string | undefined {
  if (!person.birthYear && !person.deathYear) return undefined;
  let life = "";
  if (person.birthYear) life += String(person.birthYear);
  life += " - ";
  if (person.deathYear) life += String(person.deathYear);
  if (!person.deathYear && person.birthYear) life += "\u2014";
  return life;
}

function kinSections(person: IndexedPerson, graph: Genealogy): KinSections {
  const parents = parentRows(person, graph);
  return {
    parents,
    spouses: spouseRows(person, graph),
    children: childRows(person, graph),
    siblings: siblingRows(person, parents, graph),
  };
}

function parentRows(person: IndexedPerson, graph: Genealogy): ParentRow[] {
  const rows: ParentRow[] = [];
  const seen = new Set<string>();
  for (const rel of graph.rels) {
    if (rel.type !== "parent_child" || rel.child !== person.id || seen.has(rel.parent)) continue;
    seen.add(rel.parent);
    const parent = graph.byId.get(rel.parent);
    if (!parent) continue;
    rows.push({ role: "parent", link: toLink(parent) });
  }
  return rows;
}

function spouseRows(person: IndexedPerson, graph: Genealogy): SpouseRow[] {
  const rows: SpouseRow[] = [];
  const seen = new Set<string>();
  for (const rel of graph.rels) {
    if (rel.type !== "spouse") continue;
    const otherId = rel.person1 === person.id ? rel.person2 : rel.person2 === person.id ? rel.person1 : null;
    if (!otherId || seen.has(otherId)) continue;
    seen.add(otherId);
    const other = graph.byId.get(otherId);
    if (!other) continue;
    rows.push({ role: "spouse", link: toLink(other) });
  }
  return rows;
}

function childRows(person: IndexedPerson, graph: Genealogy): ChildRow[] {
  const children: IndexedPerson[] = [];
  const seen = new Set<string>();
  for (const rel of graph.rels) {
    if (rel.type !== "parent_child" || rel.parent !== person.id || seen.has(rel.child)) continue;
    seen.add(rel.child);
    const child = graph.byId.get(rel.child);
    if (!child) continue;
    children.push(child);
  }
  children.sort(compareBirthOrder);
  return children.map(toChildRow);
}

function siblingRows(
  person: IndexedPerson,
  parents: readonly ParentRow[],
  graph: Genealogy,
): SiblingRow[] {
  const rows: SiblingRow[] = [];
  const seen = new Set<string>();
  for (const parent of parents) {
    for (const rel of graph.rels) {
      if (rel.type !== "parent_child" || rel.parent !== parent.link.personId) continue;
      if (rel.child === person.id || seen.has(rel.child)) continue;
      const sibling = graph.byId.get(rel.child);
      if (!sibling) continue;
      seen.add(rel.child);
      rows.push({ role: "sibling", link: toLink(sibling) });
    }
  }
  return rows;
}

function toLink(person: IndexedPerson): KinLink {
  return { personId: person.id, name: person.name };
}

function toChildRow(person: IndexedPerson): ChildRow {
  return {
    role: "child",
    link: toLink(person),
    prefix: person.rankText ? { kind: "rank", text: person.rankText } : { kind: "mark" },
  };
}

function renderFacts(facts: readonly Fact[]): string {
  let html = "";
  for (const fact of facts) {
    const label = escapeHtml(FACT_LABEL[fact.kind]);
    const value = fact.kind === "rank"
      ? `<span class="${CLASS_NAME.tag}">${escapeHtml(fact.text)}</span>`
      : escapeHtml(fact.text);
    html += `<div class="${CLASS_NAME.label}">${label}</div><div class="${CLASS_NAME.value}">${value}</div>`;
  }
  return html;
}

function renderKin(kin: KinSections): string {
  const parts: string[] = [];
  for (const key of KIN_ORDER) {
    const rows = kin[key];
    if (rows.length === 0) continue;
    const items = rows.map((row) => (row.role === "child" ? renderChildRow(row) : renderPlainRow(row))).join("");
    parts.push(
      `<div class="${CLASS_NAME.section}"><h4>${escapeHtml(SECTION_TITLE[key])}</h4><ul class="${CLASS_NAME.list}">${items}</ul></div>`,
    );
  }
  if (parts.length === 0) {
    return `<div class="${CLASS_NAME.section}"><p class="${CLASS_NAME.empty}">${escapeHtml(EMPTY_KIN)}</p></div>`;
  }
  return parts.join("");
}

function renderPlainRow(row: PlainRow): string {
  return `<li>${renderButton(row.link)}</li>`;
}

function renderChildRow(row: ChildRow): string {
  return `<li>${renderButton(row.link, row.prefix)}</li>`;
}

function renderButton(link: KinLink, prefix?: ChildPrefix): string {
  return `<button type="button" class="${CLASS_NAME.row}" data-person-id="${escapeHtml(link.personId)}">${renderPrefix(prefix)}<span class="${CLASS_NAME.name}">${escapeHtml(link.name)}</span></button>`;
}

function renderPrefix(prefix: ChildPrefix | undefined): string {
  if (!prefix) return "";
  if (prefix.kind === "rank") {
    return `<span class="${CLASS_NAME.prefix}" data-prefix="rank">${escapeHtml(prefix.text)}</span>`;
  }
  return `<span class="${CLASS_NAME.prefix}" data-prefix="mark" aria-hidden="true"></span>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
