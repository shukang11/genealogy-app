/// <reference lib="dom" />

import { compareBirthOrder, rankText } from "./birth-order";

const SHELL_IDS = ["panel-name", "panel-close", "detail-grid", "relations-container"] as const;
const FACT_ORDER = ["courtesy", "gender", "life", "married", "rank", "generation"] as const;
const KIN_ORDER = ["parents", "adoptiveParents", "spouses", "children", "adoptiveChildren", "siblings"] as const;
const FACT_LABEL = {
  courtesy: "字",
  gender: "性别",
  life: "生卒",
  married: "外嫁",
  rank: "排行",
  generation: "世次",
} as const;
const SECTION_TITLE = {
  parents: "父母",
  adoptiveParents: "嗣父",
  spouses: "配偶",
  children: "子女",
  adoptiveChildren: "嗣子",
  siblings: "兄弟姐妹",
} as const;
const CLASS_NAME = {
  section: "relation-section",
  list: "relation-list",
  row: "kin-row",
  prefix: "kin-prefix",
  name: "kin-name",
  note: "kin-note",
  tag: "tag",
  empty: "no-rel",
  label: "label",
  value: "value",
} as const;
/** 可选区块的 class：外壳里没有这两个节点，首次渲染时插进去（页面模板不必改）。 */
const PHOTOS_CLASS = "person-photos";
const STORY_CLASS = "panel-story";
const STORY_TITLE = "生平";
const EMPTY_KIN = "暂无已登记的关系";
const NAME_FALLBACK = "详情";

/** 语义化原语：id / 排行原话 / 展示名都是字符串，只为读代码时不分心。 */
type PersonId = string;
type RankText = string;
type DisplayName = string;

export type RawPerson = {
  readonly id?: unknown; readonly name?: unknown; readonly gender?: unknown; readonly courtesy_name?: unknown; readonly birth_year?: unknown;
  readonly death_year?: unknown; readonly birth_text?: unknown; readonly death_text?: unknown; readonly birth_order?: unknown;
  readonly birth_order_text?: unknown; readonly generation?: unknown; readonly story?: unknown; readonly photos?: unknown;
  readonly married_to?: unknown;
};

export type RawRel = {
  readonly type?: unknown; readonly parent?: unknown; readonly child?: unknown; readonly person1?: unknown; readonly person2?: unknown;
  readonly biological_parent?: unknown; readonly adoptive_parent?: unknown; readonly adoptive_child?: unknown;
};

/** 世代元数据：世名与字派用字（`window.familyData.generations` 的投影）。 */
export type RawGeneration = {
  readonly number?: unknown; readonly name?: unknown; readonly char?: unknown; readonly persons?: unknown;
};

export type RawGraph = {
  readonly persons?: unknown; readonly relationships?: unknown; readonly generations?: unknown;
};

export type PanelHost = { readonly panel: HTMLElement; readonly readGraph: () => RawGraph };

/**
 * `trigger` 是触发本次打开的事件（卡片点击等）。带上它，document 上的「点外部关闭」
 * 才能区分「打开抽屉的那一下」与「随后真正点到外部的那些」——靠微任务时序推测会在
 * 真实浏览器里翻车（监听器之间会跑微任务检查点）。
 */
export type PanelController = { open(personId: string, trigger?: Event): void; close(): void };

export class PanelShellError extends Error {
  readonly missing: readonly string[];

  constructor(missing: readonly string[]) {
    super(`detail panel shell missing: ${missing.join(", ")}`);
    this.name = "PanelShellError";
    this.missing = missing;
  }
}

type IndexedPerson = {
  readonly id: PersonId; readonly name: DisplayName; readonly gender: "男" | "女"; readonly courtesyName?: DisplayName;
  readonly birthYear?: number; readonly deathYear?: number; readonly birthText?: string; readonly deathText?: string;
  readonly birthOrder?: number; readonly rankText?: RankText; readonly generation?: number;
  readonly story?: string; readonly photos: readonly string[]; readonly marriedTo?: string;
};

type ParentChildRel = { readonly type: "parent_child"; readonly parent: PersonId; readonly child: PersonId };
type SpouseRel = { readonly type: "spouse"; readonly person1: PersonId; readonly person2: PersonId };
/** 出嗣 / 过继：嗣父 —— 嗣子。生父可有可无（纯过继时省字段）。 */
type AdoptionRel = { readonly type: "adoption_out"; readonly adoptiveParent: PersonId; readonly adoptiveChild: PersonId };
type IndexedRel = ParentChildRel | SpouseRel | AdoptionRel;
type GenerationMeta = { readonly name?: DisplayName; readonly char?: string };
type GenerationIndex = {
  readonly meta: ReadonlyMap<number, GenerationMeta>;
  /** 世代元数据里列出的人 → 世代号：person 自身缺 `generation` 时的兜底。 */
  readonly ofPerson: ReadonlyMap<string, number>;
};
type Genealogy = {
  readonly byId: ReadonlyMap<string, IndexedPerson>;
  readonly rels: readonly IndexedRel[];
  readonly generations: ReadonlyMap<number, GenerationMeta>;
};
type KinLink = { readonly personId: PersonId; readonly name: DisplayName };
type ParentRow = { readonly role: "parent"; readonly link: KinLink };
type AdoptiveParentRow = { readonly role: "adoptive_parent"; readonly link: KinLink };
type SpouseRow = { readonly role: "spouse"; readonly link: KinLink };
type SiblingRow = { readonly role: "sibling"; readonly link: KinLink };
type AdoptiveChildRow = { readonly role: "adoptive_child"; readonly link: KinLink };
type ChildPrefix = { readonly kind: "rank"; readonly text: RankText } | { readonly kind: "mark" };
/** 女儿婚配副标（「· 适 X」/「· 已婚（配 X）」）；无婚配记录时省略。 */
type ChildNote = string;
type ChildRow = {
  readonly role: "child"; readonly link: KinLink; readonly prefix: ChildPrefix; readonly note?: ChildNote;
};
type PlainRow = ParentRow | AdoptiveParentRow | SpouseRow | SiblingRow | AdoptiveChildRow;
type KinSections = {
  readonly parents: readonly ParentRow[];
  readonly adoptiveParents: readonly AdoptiveParentRow[];
  readonly spouses: readonly SpouseRow[];
  readonly children: readonly ChildRow[];
  readonly adoptiveChildren: readonly AdoptiveChildRow[];
  readonly siblings: readonly SiblingRow[];
};
type Fact =
  | { readonly kind: "courtesy"; readonly text: DisplayName } | { readonly kind: "gender"; readonly text: "男" | "女" }
  | { readonly kind: "life"; readonly text: string } | { readonly kind: "married"; readonly text: string }
  | { readonly kind: "rank"; readonly text: RankText } | { readonly kind: "generation"; readonly text: string };
type PersonCard = {
  readonly personId: PersonId; readonly name: DisplayName; readonly facts: readonly Fact[];
  readonly kin: KinSections; readonly story?: string; readonly photos: readonly string[];
};
type ShellNodes = { readonly panel: HTMLElement; readonly name: HTMLElement; readonly close: HTMLElement; readonly grid: HTMLElement; readonly relations: HTMLElement };

const mounted = new WeakMap<HTMLElement, PanelController>();

/** 编译期覆盖检查：表与联合类型漏一项就编译不过（运行时只是几个 true）。 */
type Covers<Union extends string, List extends readonly Union[]> = Exclude<Union, List[number]> extends never ? true : never;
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
  // 模态语义：抽屉 / 底部 Action Sheet 打开时背景不可交互，关闭后焦点回归触发者。
  host.panel.setAttribute("aria-modal", "true");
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
  let shownId: string | null = null;
  /** 打开抽屉的那次点击事件：同一个事件不得再被当成「点外部」而立刻关掉。 */
  let openedBy: Event | null = null;
  /** 打开前的焦点所在元素：关闭时归还，键盘用户不会掉回文档开头。 */
  let lastFocus: HTMLElement | null = null;
  let renderedFacts = "";
  let renderedKin = "";
  let renderedStory = "";
  let renderedPhotos = "";

  function open(personId: string, trigger?: Event): void {
    if (trigger) openedBy = trigger;

    const card = buildCard(personId, parseGraph(host.readGraph()));
    if (!card) return;

    const body = shell.panel.querySelector(".panel-body");
    const scrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
    const wasOpen = shell.panel.classList.contains("open");
    const sameOpen = wasOpen && shownId === personId;

    if (!wasOpen) {
      const active = shell.panel.ownerDocument.activeElement;
      lastFocus = active instanceof HTMLElement && !shell.panel.contains(active) ? active : null;
    }

    shell.name.textContent = card.name;
    renderedFacts = replaceHtml(shell.grid, renderFacts(card.facts), renderedFacts);
    renderedKin = replaceHtml(shell.relations, renderKin(card.kin), renderedKin);
    renderedStory = renderStory(storySlot(shell.panel, shell.grid), card.story, renderedStory);
    renderedPhotos = renderPhotos(photosSlot(shell.panel), card.photos, card.name, renderedPhotos);
    shell.panel.classList.add("open");
    shell.panel.setAttribute("aria-hidden", "false");
    // `panel-open` 挂在 body 上：聚焦条据此让位，窄屏遮罩据此显隐。
    panelDocument().body?.classList.add("panel-open");
    scrim()?.classList.add("is-visible");
    shownId = personId;

    // 同一人重开：只换内容，保留焦点与滚动位置，抽屉本身不动。
    if (sameOpen) {
      if (body instanceof HTMLElement && body.scrollTop !== scrollTop) body.scrollTop = scrollTop;
      return;
    }

    // 已打开时换人：抽屉不重播滑入，只让内容淡一下，避免整块位移造成的抖动。
    if (wasOpen) pulseSwap(shell.panel);
    if (body instanceof HTMLElement) body.scrollTop = 0;
    shell.name.focus();
  }

  function close(): void {
    if (!shell.panel.classList.contains("open")) return;
    shell.panel.classList.remove("open");
    shell.panel.setAttribute("aria-hidden", "true");
    panelDocument().body?.classList.remove("panel-open");
    scrim()?.classList.remove("is-visible");
    const target = lastFocus;
    lastFocus = null;
    if (target && target.isConnected) target.focus();
  }

  /** 遮罩只在窄屏由 CSS 显形；这里找的是同一份 DOM，桌面开关无副作用。 */
  function scrim(): HTMLElement | null {
    const node = panelDocument().getElementById("panel-scrim");
    return node instanceof HTMLElement ? node : null;
  }

  function panelDocument(): Document {
    return shell.panel.ownerDocument;
  }

  function onClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const kin = target.closest("button." + CLASS_NAME.row);
    if (kin && shell.panel.contains(kin)) {
      const personId = kin.getAttribute("data-person-id");
      if (personId) open(personId, event);
      return;
    }

    const closeButton = target.closest("#panel-close");
    if (closeButton && shell.panel.contains(closeButton)) {
      close();
      return;
    }

    // 点抽屉外部（窄屏即遮罩）关闭；打开抽屉的那一次点击不算「外部」。
    if (!shell.panel.classList.contains("open")) return;
    if (event === openedBy) return;
    if (target.closest("#detail-panel")) return;
    close();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (!shell.panel.classList.contains("open")) return;
    close();
  }

  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKeydown);
  return { open, close };
}

/**
 * 内容切换的淡出淡入：只闪一下 `is-swapping`，让 CSS 把 `.panel-body` 的
 * opacity 压到半透明再回来。抽屉本身的 transform / 阴影不参与，所以不抖。
 */
function pulseSwap(panel: HTMLElement): void {
  panel.classList.add("is-swapping");
  const view = panel.ownerDocument.defaultView;
  const raf = view && typeof view.requestAnimationFrame === "function" ? view.requestAnimationFrame.bind(view) : null;
  const done = (): void => {
    panel.classList.remove("is-swapping");
  };
  if (!raf) {
    done();
    return;
  }
  raf(() => raf(done));
}

function replaceHtml(node: HTMLElement, html: string, previous: string): string {
  if (html !== previous) node.innerHTML = html;
  return html;
}

/** 照片区块：外壳里没有，首次用到时插到 `.panel-body` 顶部（无照片时常驻空、不占位）。 */
function photosSlot(panel: HTMLElement): HTMLElement {
  const existing = panel.querySelector("." + PHOTOS_CLASS);
  if (existing instanceof HTMLElement) return existing;

  const node = panel.ownerDocument.createElement("div");
  node.className = PHOTOS_CLASS;
  node.hidden = true;
  // 图裂时隐藏该图；全部裂了连区块一起收掉。委托监听一次即可，内容重建不丢。
  node.addEventListener("error", onPhotoError, true);
  const body = panel.querySelector(".panel-body");
  const parent = body instanceof HTMLElement ? body : panel;
  parent.insertBefore(node, parent.firstChild);
  return node;
}

function onPhotoError(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLElement) || target.tagName !== "IMG") return;
  target.hidden = true;
  const block = target.parentElement;
  if (!block) return;
  const images = [...block.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.tagName === "IMG");
  if (images.every((image) => image.hidden)) block.hidden = true;
}

/** 生平 / 备注区块：外壳里没有，插在 `#detail-grid` 之后；没内容时隐藏。 */
function storySlot(panel: HTMLElement, grid: HTMLElement): HTMLElement {
  const existing = panel.querySelector("." + STORY_CLASS);
  if (existing instanceof HTMLElement) return existing;

  const node = panel.ownerDocument.createElement("div");
  node.className = STORY_CLASS;
  node.hidden = true;
  const parent = grid.parentElement ?? panel;
  parent.insertBefore(node, grid.nextSibling);
  return node;
}

function parseGraph(raw: RawGraph): Genealogy {
  const generations = indexGenerations(raw.generations);
  const byId = indexPersons(asList(raw.persons), generations);
  return { byId, rels: indexRels(asList(raw.relationships), byId), generations: generations.meta };
}

function asList(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/** 世名本身已经写成「第X世」时不再重复；字派用字原样保留。 */
function indexGenerations(value: unknown): GenerationIndex {
  const meta = new Map<number, GenerationMeta>();
  const ofPerson = new Map<string, number>();
  for (const item of asList(value)) {
    if (!isRecord(item)) continue;
    const raw = item as RawGeneration;
    const number = positiveInteger(raw.number);
    if (number === undefined) continue;

    const name = optionalDisplayName(raw.name);
    const char = optionalText(raw.char);
    const shownName = name && /^第.+世$/.test(name) ? undefined : name;
    if (shownName || char) meta.set(number, { ...(shownName ? { name: shownName } : {}), ...(char ? { char } : {}) });

    for (const person of asList(raw.persons)) {
      if (!isRecord(person)) continue;
      const id = (person as { id?: unknown }).id;
      if (typeof id === "string" && id.length > 0 && !ofPerson.has(id)) ofPerson.set(id, number);
    }
  }
  return { meta, ofPerson };
}

function indexPersons(list: readonly unknown[], generations: GenerationIndex): Map<string, IndexedPerson> {
  const byId = new Map<string, IndexedPerson>();
  for (const item of list) {
    const person = indexPerson(item, generations);
    if (!person || byId.has(person.id)) continue;
    byId.set(person.id, person);
  }
  return byId;
}

function indexPerson(item: unknown, generations: GenerationIndex): IndexedPerson | null {
  if (!isRecord(item)) return null;
  const raw = item as RawPerson;
  if (typeof raw.id !== "string" || raw.id.length === 0) return null;
  const id = raw.id as PersonId;
  const courtesyName = optionalDisplayName(raw.courtesy_name);
  const birthYear = finiteNumber(raw.birth_year);
  const deathYear = finiteNumber(raw.death_year);
  const birthText = optionalText(raw.birth_text);
  const deathText = optionalText(raw.death_text);
  const birthOrder = finiteNumber(raw.birth_order);
  const rank = rankText(raw.birth_order_text);
  const generation = positiveInteger(raw.generation) ?? generations.ofPerson.get(id);
  const story = optionalText(raw.story);
  const marriedTo = optionalText(raw.married_to);
  return {
    id,
    name: displayName(raw.name),
    gender: raw.gender === "male" ? "男" : "女",
    ...(courtesyName ? { courtesyName } : {}),
    ...(birthYear !== undefined ? { birthYear } : {}),
    ...(deathYear !== undefined ? { deathYear } : {}),
    ...(birthText ? { birthText } : {}),
    ...(deathText ? { deathText } : {}),
    ...(birthOrder !== undefined ? { birthOrder } : {}),
    ...(rank ? { rankText: rank as RankText } : {}),
    ...(generation !== undefined ? { generation } : {}),
    ...(story ? { story } : {}),
    ...(marriedTo ? { marriedTo } : {}),
    photos: photoList(raw.photos),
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
  if (raw.type === "adoption_out") {
    if (!knownId(raw.adoptive_parent, byId) || !knownId(raw.adoptive_child, byId) || raw.adoptive_parent === raw.adoptive_child) {
      return null;
    }
    return { type: "adoption_out", adoptiveParent: raw.adoptive_parent, adoptiveChild: raw.adoptive_child };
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

/** 自由文本（生平、生卒原话）：只去首尾空白，保留中间换行。 */
function optionalText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text ? text : undefined;
}

/** 照片：接受数组或单值字符串；空串与重复项丢掉。 */
function photoList(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const photos: string[] = [];
  for (const item of list) {
    const src = optionalText(item);
    if (src && !photos.includes(src)) photos.push(src);
  }
  return photos;
}

function buildCard(personId: string, graph: Genealogy): PersonCard | null {
  const person = graph.byId.get(personId);
  if (!person) return null;
  return {
    personId: person.id,
    name: person.name,
    facts: buildFacts(person, graph),
    kin: kinSections(person, graph),
    ...(person.story ? { story: person.story } : {}),
    photos: person.photos,
  };
}

function buildFacts(person: IndexedPerson, graph: Genealogy): Fact[] {
  const facts: Fact[] = [];
  for (const kind of FACT_ORDER) {
    if (kind === "courtesy" && person.courtesyName) facts.push({ kind, text: person.courtesyName });
    else if (kind === "gender") facts.push({ kind, text: person.gender });
    else if (kind === "life") {
      const text = lifeText(person);
      if (text) facts.push({ kind, text });
    } else if (kind === "married" && person.marriedTo) {
      const text = marriedToText(person.marriedTo);
      if (text) facts.push({ kind, text });
    }
    else if (kind === "rank" && person.rankText) facts.push({ kind, text: person.rankText });
    else if (kind === "generation") {
      const text = generationText(person, graph);
      if (text) facts.push({ kind, text });
    }
  }
  return facts;
}

/**
 * 生卒：谱面原话优先（「明永乐年间」比推出来的年份更可信），
 * 该侧没有原话时才回退数字年份。两侧都缺就不出这一行。
 */
function lifeText(person: IndexedPerson): string | undefined {
  const born = person.birthText ?? (person.birthYear !== undefined ? String(person.birthYear) : undefined);
  const died = person.deathText ?? (person.deathYear !== undefined ? String(person.deathYear) : undefined);
  if (!born && !died) return undefined;
  if (born && died) return `${born} - ${died}`;
  if (born) return `${born} - \u2014`;
  return `\u2014 - ${died}`;
}

/** 外嫁：统一成「适 某人」，并吃掉原文开头重复的「适 / 適」。 */
function marriedToText(value: string): string {
  const target = value.trim().replace(/^(?:[适適]\s*)+/, "").trim();
  return target ? `适 ${target}` : "";
}

/** 世次：有元数据就补世名与字辈（「第3世 · 德字辈」），否则回退「第N世」。 */
function generationText(person: IndexedPerson, graph: Genealogy): string | undefined {
  const number = person.generation;
  if (number === undefined) return undefined;
  const meta = graph.generations.get(number);
  const parts = [`第${number}世`];
  if (meta?.name) parts.push(meta.name);
  if (meta?.char) parts.push(`${meta.char}字辈`);
  return parts.join(" · ");
}

function kinSections(person: IndexedPerson, graph: Genealogy): KinSections {
  const parents = parentRows(person, graph);
  return {
    parents,
    adoptiveParents: adoptiveParentRows(person, graph),
    spouses: spouseRows(person, graph),
    children: childRows(person, graph),
    adoptiveChildren: adoptiveChildRows(person, graph),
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

/** 嗣父：出嗣边里本人是嗣子的那些。 */
function adoptiveParentRows(person: IndexedPerson, graph: Genealogy): AdoptiveParentRow[] {
  const rows: AdoptiveParentRow[] = [];
  const seen = new Set<string>();
  for (const rel of graph.rels) {
    if (rel.type !== "adoption_out" || rel.adoptiveChild !== person.id || seen.has(rel.adoptiveParent)) continue;
    seen.add(rel.adoptiveParent);
    const parent = graph.byId.get(rel.adoptiveParent);
    if (!parent) continue;
    rows.push({ role: "adoptive_parent", link: toLink(parent) });
  }
  return rows;
}

/** 嗣子：出嗣边里本人是嗣父的那些。 */
function adoptiveChildRows(person: IndexedPerson, graph: Genealogy): AdoptiveChildRow[] {
  const rows: AdoptiveChildRow[] = [];
  const seen = new Set<string>();
  for (const rel of graph.rels) {
    if (rel.type !== "adoption_out" || rel.adoptiveParent !== person.id || seen.has(rel.adoptiveChild)) continue;
    seen.add(rel.adoptiveChild);
    const child = graph.byId.get(rel.adoptiveChild);
    if (!child) continue;
    rows.push({ role: "adoptive_child", link: toLink(child) });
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
  return children.map((child) => toChildRow(child, graph));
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

function toChildRow(person: IndexedPerson, graph: Genealogy): ChildRow {
  const note = daughterMarriageNote(person, graph);
  return {
    role: "child",
    link: toLink(person),
    prefix: person.rankText ? { kind: "rank", text: person.rankText } : { kind: "mark" },
    ...(note ? { note } : {}),
  };
}

/**
 * 女儿的婚配附注：外嫁去向（`married_to`）优先，否则回退关系表里的配偶。
 *
 * 只对女儿生效 —— 儿子那行的配偶已在「配偶」栏里单独成行，重复标注只是噪音；
 * 「已婚」措辞也只在族内成婚（有 spouse 边但没写外嫁去向）时用，避免两种来源混淆。
 */
function daughterMarriageNote(person: IndexedPerson, graph: Genealogy): ChildNote | undefined {
  if (person.gender !== "女") return undefined;
  const marriedTo = person.marriedTo ? marriedToText(person.marriedTo) : "";
  if (marriedTo) return `· ${marriedTo}`;
  const spouses = spouseRows(person, graph).map((row) => row.link.name);
  if (spouses.length === 0) return undefined;
  return `· 已婚（配 ${spouses.join("、")}）`;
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
  return `<li>${renderButton(row.link, row.prefix, row.note)}</li>`;
}

function renderButton(link: KinLink, prefix?: ChildPrefix, note?: ChildNote): string {
  return `<button type="button" class="${CLASS_NAME.row}" data-person-id="${escapeHtml(link.personId)}">${renderPrefix(prefix)}<span class="${CLASS_NAME.name}">${escapeHtml(link.name)}</span>${renderNote(note)}</button>`;
}

/** 副标是「轻量弱色」的纯文本，不进 `.kin-name`，所以姓名与副标各自可取。 */
function renderNote(note: ChildNote | undefined): string {
  return note ? `<span class="${CLASS_NAME.note}">${escapeHtml(note)}</span>` : "";
}

function renderPrefix(prefix: ChildPrefix | undefined): string {
  if (!prefix) return "";
  if (prefix.kind === "rank") {
    return `<span class="${CLASS_NAME.prefix}" data-prefix="rank">${escapeHtml(prefix.text)}</span>`;
  }
  return `<span class="${CLASS_NAME.prefix}" data-prefix="mark" aria-hidden="true"></span>`;
}

function renderStory(node: HTMLElement, story: string | undefined, previous: string): string {
  if (!story) {
    node.hidden = true;
    if (previous !== "") node.innerHTML = "";
    return "";
  }
  const html = `<h4>${STORY_TITLE}</h4><p class="story-text">${escapeHtml(story)}</p>`;
  node.hidden = false;
  if (html !== previous) node.innerHTML = html;
  return html;
}

function renderPhotos(node: HTMLElement, photos: readonly string[], name: DisplayName, previous: string): string {
  if (photos.length === 0) {
    node.hidden = true;
    if (previous !== "") node.innerHTML = "";
    return "";
  }
  const html = photos
    .map((src, index) => {
      const alt = photos.length > 1 ? `${name} 照片 ${index + 1}` : `${name} 照片`;
      return `<img class="person-photo" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"/>`;
    })
    .join("");
  if (html === previous) return html;
  node.hidden = false;
  node.innerHTML = html;
  return html;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
