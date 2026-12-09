import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
// 运行时是 happy-dom 的节点 / 事件类，类型也用同一套（见 dom-types.ts）。
import type { Element, Event, HTMLElement, HTMLInputElement, KeyboardEvent, MouseEvent } from "./dom-types";

/**
 * 融合版世代名录的聚焦交互（方案 A）：单击卡片向上连完整祖先链、向下连直系子女。
 *
 * happy-dom 没有排版引擎，所以这里把 `getBoundingClientRect` 换成固定坐标，
 * 让 SVG 连线真的按「父卡底边中点 → 子卡顶边中点」算出来再断言。
 */

const APP_JS = readFileSync(join(import.meta.dir, "../../assets/js/app.js"), "utf8");

const SHELL = `
  <main class="main" data-state="loading"></main>
  <div id="gen-main-container"></div>
  <div id="generation-jump"></div>
  <div id="lineage-focus-bar" hidden>
    <span id="lineage-focus-summary"></span>
    <button id="lineage-focus-open" type="button">查看详情</button>
    <button id="lineage-focus-clear" type="button">清除</button>
  </div>
  <input id="search-input" />
  <div id="zoom-controls">
    <button id="zoom-out" type="button">−</button>
    <button id="zoom-reset" type="button">100%</button>
    <button id="zoom-in" type="button">+</button>
    <button id="zoom-fit" type="button">总览</button>
  </div>
  <button id="density-toggle" type="button" aria-pressed="false">
    <span class="density-toggle-label">详览</span>
  </button>
  <div id="detail-panel">
    <div class="panel-header"><h3 id="panel-name">详情</h3>
      <button id="panel-close" type="button" aria-label="关闭">×</button></div>
    <div class="panel-body"><div id="detail-grid"></div><div id="relations-container"></div></div>
  </div>
`;

type Pos = { x: number; y: number };

let window: Window;
let opened: string[] = [];
let positions: Record<string, Pos> = {};
/** 卡片实测高度（默认 120）：卡片按内容自然高，锚点必须按各自的真实高度算。 */
let heights: Record<string, number> = {};

function fixture() {
  const person = (id: string, name: string, gender: string, extra: Record<string, unknown> = {}) => ({
    id,
    name,
    gender,
    ...extra,
  });
  return {
    project: { name: "夹具" },
    generations: [
      { number: 1, name: "始祖", persons: [person("1-guangzu", "光祖", "male")] },
      {
        number: 2,
        name: "第二世",
        persons: [
          person("2-wensheng", "文昇", "male"),
          person("2-wenqi", "文起", "male"),
          person("2-wei", "魏氏", "female"),
          person("2-zhao", "赵氏", "female"),
        ],
      },
      {
        number: 3,
        name: "第三世",
        persons: [
          person("3-shougui", "守贵", "male"),
          person("3-shourong", "守荣", "male"),
        ],
      },
    ],
    allPersons: [
      person("1-guangzu", "光祖", "male"),
      person("2-wensheng", "文昇", "male"),
      person("2-wenqi", "文起", "male"),
      person("2-wei", "魏氏", "female"),
      person("2-zhao", "赵氏", "female"),
      person("3-shougui", "守贵", "male"),
      person("3-shourong", "守荣", "male"),
    ],
    allRelationships: [
      { type: "spouse", person1: "2-wensheng", person2: "2-wei" },
      { type: "spouse", person1: "2-wensheng", person2: "2-zhao" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wensheng" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wenqi" },
      { type: "parent_child", parent: "2-wensheng", child: "3-shougui" },
      { type: "parent_child", parent: "2-wensheng", child: "3-shourong" },
      { type: "adoption_out", biological_parent: "2-wensheng", adoptive_parent: "2-wenqi", adoptive_child: "3-shourong" },
    ],
    totalPersons: 7,
    totalGenerations: 3,
    totalRelationships: 7,
  };
}

function rect(x: number, y: number, width: number, height: number) {
  return {
    x,
    y,
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    width,
    height,
    toJSON() {
      return this;
    },
  };
}

/** 详览卡 222px、紧凑卡 140px —— 与 generation.css 的 `[data-mode]` 宽度一致。 */
function widthOf(unit: Element | null): number {
  return unit?.getAttribute("data-mode") === "compact" ? 140 : 222;
}

/**
 * 当前缩放比例：从内容板的 inline transform 读。真实的浏览器里卡片矩形是**视觉像素**
 * （已经被 scale 缩过），桩也要跟着缩，否则验不出「锚点要除以 zoom」这一层。
 */
function currentScale(target: Window): number {
  const element = target.document.querySelector("#gen-main-container .gen-board") as HTMLElement | null;
  const match = /scale\(([\d.]+)\)/.exec(element?.style.transform ?? "");
  return match ? Number(match[1]) : 1;
}

function installRects(target: Window): void {
  const proto = target.Element.prototype as unknown as {
    getBoundingClientRect: () => ReturnType<typeof rect>;
  };
  proto.getBoundingClientRect = function (this: Element) {
    if (this.id === "gen-main-container") return rect(0, 0, 1200, 900);
    const unit = this.closest(".family-unit");
    const id = unit?.getAttribute("data-id") || "";
    const position = unit ? positions[id] : undefined;
    if (position) {
      // 卡片按未缩放的自然坐标播种，这里缩成 visual 像素，模拟 transform: scale()。
      const scale = currentScale(target);
      return rect(position.x * scale, position.y * scale, widthOf(unit) * scale, (heights[id] ?? 120) * scale);
    }
    return rect(0, 0, 0, 0);
  };
}

/**
 * 模拟排版引擎：`.person-card` 的自然高度（`height: auto` 时的 offsetHeight）。
 * happy-dom 没有布局，统一详览卡高度的逻辑必须靠这个桩才能验。
 */
function installNaturalHeights(target: Window, natural: Record<string, number>): void {
  Object.defineProperty(target.HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      if (!this.classList.contains("person-card")) return 0;
      const id = this.closest(".family-unit")?.getAttribute("data-id") ?? "";
      return natural[id] ?? 0;
    },
  });
}

function boot(
  data: unknown = fixture(),
  seed: Record<string, Pos> = {},
  seedHeights: Record<string, number> = {},
  naturalHeights: Record<string, number> = {},
): void {
  window = new Window({ url: "http://localhost/" });
  window.document.body.innerHTML = SHELL;
  (window as unknown as Record<string, unknown>).familyData = data;
  (window as unknown as Record<string, unknown>).PersonPanel = {
    mount: (host: { panel: HTMLElement }) => {
      host.panel.classList.add("mounted");
      return { open: (id: string) => opened.push(id), close: () => undefined };
    },
  };
  opened = [];
  heights = { ...seedHeights };
  positions = {
    "1-guangzu": { x: 100, y: 0 },
    "2-wensheng": { x: 400, y: 200 },
    "2-wenqi": { x: 700, y: 200 },
    "3-shougui": { x: 100, y: 400 },
    "3-shourong": { x: 400, y: 400 },
    ...seed,
  };
  installRects(window);
  if (Object.keys(naturalHeights).length) installNaturalHeights(window, naturalHeights);
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    PersonPanel: (window as unknown as Record<string, unknown>).PersonPanel,
  });
  new Function(APP_JS)();
}

/** 单世 10 张主卡：超过 8 张的紧凑阈值。 */
function crowdedFixture() {
  const ranks = ["长子", "次子", "三子", "四子", "五子", "六子", "七子", "八子", "九子", "十子"];
  const persons = ranks.map((rank, index) => ({
    id: `2-k${index + 1}`,
    name: `守${index + 1}`,
    gender: "male",
    birth_order: index + 1,
    birth_order_text: rank,
  }));
  const root = { id: "1-root", name: "始祖", gender: "male" };
  return {
    project: { name: "大户" },
    generations: [
      { number: 1, name: "始祖", persons: [root] },
      { number: 2, name: "第二世", persons },
    ],
    allPersons: [root, ...persons],
    allRelationships: persons.map((person) => ({ type: "parent_child", parent: "1-root", child: person.id })),
    totalPersons: 11,
    totalGenerations: 2,
    totalRelationships: 10,
  };
}

function crowdedPositions(): Record<string, Pos> {
  const seed: Record<string, Pos> = { "1-root": { x: 100, y: 0 } };
  for (let index = 0; index < 10; index++) seed[`2-k${index + 1}`] = { x: 100 + index * 160, y: 200 };
  return seed;
}

/** 五世直链 + 一支旁枝：专门验证「整支后代子树」会跨代递归到底，而不是只取直接子女。 */
function deepFixture() {
  const person = (id: string, name: string) => ({ id, name, gender: "male" as const });
  const p1 = person("1-root", "始祖");
  const p2a = person("2-a", "长房");
  const p2b = person("2-b", "次房");
  const p3a = person("3-a", "长孙");
  const p3b = person("3-b", "次孙");
  const p4a = person("4-a", "曾孙");
  const p5a = person("5-a", "玄孙");
  return {
    project: { name: "深链" },
    generations: [
      { number: 1, name: "第一世", persons: [p1] },
      { number: 2, name: "第二世", persons: [p2a, p2b] },
      { number: 3, name: "第三世", persons: [p3a, p3b] },
      { number: 4, name: "第四世", persons: [p4a] },
      { number: 5, name: "第五世", persons: [p5a] },
    ],
    allPersons: [p1, p2a, p2b, p3a, p3b, p4a, p5a],
    allRelationships: [
      { type: "parent_child", parent: "1-root", child: "2-a" },
      { type: "parent_child", parent: "1-root", child: "2-b" },
      { type: "parent_child", parent: "2-a", child: "3-a" },
      { type: "parent_child", parent: "2-b", child: "3-b" },
      { type: "parent_child", parent: "3-a", child: "4-a" },
      { type: "parent_child", parent: "4-a", child: "5-a" },
      // 转录常见脏数据：重复的同一对父子只应算一条边。
      { type: "parent_child", parent: "1-root", child: "2-a" },
    ],
    totalPersons: 7,
    totalGenerations: 5,
    totalRelationships: 7,
  };
}

function deepPositions(): Record<string, Pos> {
  return {
    "1-root": { x: 100, y: 0 },
    "2-a": { x: 400, y: 200 },
    "2-b": { x: 700, y: 200 },
    "3-a": { x: 400, y: 400 },
    "3-b": { x: 700, y: 400 },
    "4-a": { x: 400, y: 600 },
    "5-a": { x: 400, y: 800 },
  };
}

/** 在深链尾部接一条反向过继：4-a 把 5-a 过继给…反过来，5-a 收养 1-root，形成环。 */
function cyclicFixture() {
  const data = deepFixture();
  (data.allRelationships as Record<string, string>[]).push({
    type: "adoption_out",
    biological_parent: "2-a",
    adoptive_parent: "5-a",
    adoptive_child: "1-root",
  });
  return data;
}

function unit(id: string): HTMLElement {
  const found = window.document.querySelector(`#gen-main-container .family-unit[data-id="${id}"]`);
  if (!found) throw new Error(`找不到 ${id} 的卡片`);
  return found as HTMLElement;
}

function click(target: Element, detail = 1): void {
  target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, detail }));
}

/**
 * 聚焦入口：卡片右上角的「系」钮。单击卡片本身已改为「打开详情」，
 * 血缘聚焦不再叠在同一个手势上。
 */
function focusUnit(id: string): void {
  const button = unit(id).querySelector(".card-focus");
  if (!button) throw new Error(`${id} 的卡片缺少聚焦按钮`);
  click(button);
}

/** 单击卡片 = 打开该人详情。 */
function openUnit(id: string): void {
  click(unit(id).querySelector(".person-card")!);
}

function key(keyName: string): void {
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: keyName, bubbles: true }));
}

/** 连线层的 `<path>`；happy-dom 里只有通用 `Element`（无排版相关的 SVG 接口）。 */
function paths(): Element[] {
  return [...window.document.querySelectorAll("svg.lineage-overlay path")];
}

function bar(): HTMLElement {
  return window.document.getElementById("lineage-focus-bar") as HTMLElement;
}

function container(): HTMLElement {
  return window.document.getElementById("gen-main-container") as HTMLElement;
}

function toggleButton(): HTMLElement {
  return window.document.getElementById("density-toggle") as HTMLElement;
}

function zoomButton(id: string): HTMLElement {
  return window.document.getElementById(id) as HTMLElement;
}

function boardEl(): HTMLElement {
  return container().querySelector(".gen-board") as HTMLElement;
}

function stageEl(): HTMLElement {
  return container().querySelector(".gen-stage") as HTMLElement;
}

function zoomLabel(): string | null {
  return zoomButton("zoom-reset").textContent;
}

function modeOf(id: string): string | null {
  return unit(id).getAttribute("data-mode");
}

function lineage(): Record<string, (value?: unknown) => unknown> {
  return (window as unknown as Record<string, unknown>).GenealogyLineage as Record<
    string,
    (value?: unknown) => unknown
  >;
}

async function waitBoot(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 800));
}

afterEach(async () => {
  await window?.happyDOM.abort();
});

describe("单击聚焦与血脉连线", () => {
  test("单击祖先：高亮完整祖先链，无关卡片柔化", async () => {
    boot();
    await waitBoot();

    focusUnit("3-shourong");

    expect(unit("3-shourong").classList.contains("is-focus")).toBe(true);
    expect(unit("2-wensheng").classList.contains("is-ancestor")).toBe(true);
    expect(unit("2-wenqi").classList.contains("is-ancestor")).toBe(true);
    expect(unit("1-guangzu").classList.contains("is-ancestor")).toBe(true);
    expect(unit("3-shougui").classList.contains("is-ancestor")).toBe(false);
    expect(window.document.getElementById("gen-main-container")!.classList.contains("lineage-active")).toBe(true);

    expect(bar().hidden).toBe(false);
    expect(bar().querySelector("#lineage-focus-summary")?.textContent).toBe(
      "已聚焦：守荣（第3世） · 追溯 2 代祖先 · 0 位后代",
    );
  });

  test("祖先线从父卡底边中点出发、到子卡顶边中点；嗣父边用虚线", async () => {
    boot();
    await waitBoot();

    focusUnit("3-shourong");

    const links = paths();
    // 文昇→守荣、文起→守荣、光祖→文昇、光祖→文起
    expect(links.length).toBe(4);

    const bio = links.find((path) => path.getAttribute("d") === "M 511 320 C 511 360, 511 360, 511 400");
    expect(bio, links.map((p) => p.getAttribute("d")).join("\n")).toBeDefined();
    expect(bio!.getAttribute("class")).toContain("lineage-link-ancestor");
    expect(bio!.getAttribute("class")).not.toContain("adoptive");

    const adoptive = links.filter((path) => path.getAttribute("class")?.includes("lineage-link-adoptive"));
    expect(adoptive.length).toBe(1); // 只有文起→守荣是嗣父边；光祖与文起是生父子
  });

  test("选中父辈时向下连直系子女", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");

    expect(unit("2-wensheng").classList.contains("is-focus")).toBe(true);
    expect(unit("2-wensheng").classList.contains("is-ancestor")).toBe(false);
    expect(unit("1-guangzu").classList.contains("is-ancestor")).toBe(true);
    expect(unit("3-shougui").classList.contains("is-descendant")).toBe(true);
    expect(unit("3-shourong").classList.contains("is-descendant")).toBe(true);

    expect(bar().querySelector("#lineage-focus-summary")?.textContent).toBe(
      "已聚焦：文昇（第2世） · 追溯 1 代祖先 · 2 位后代",
    );
    // 光祖→文昇 一条祖先线；文昇→守贵、文昇→守荣 两条子女线
    expect(paths().length).toBe(3);
    expect(paths().filter((p) => p.getAttribute("class")?.includes("lineage-link-descendant")).length).toBe(2);
  });

  test("再次点击同一聚焦钮退出聚焦", async () => {
    boot();
    await waitBoot();

    const button = unit("3-shourong").querySelector(".card-focus")!;
    click(button);
    expect(unit("3-shourong").classList.contains("is-focus")).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    click(button);
    expect(unit("3-shourong").classList.contains("is-focus")).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(bar().hidden).toBe(true);
    expect(paths().length).toBe(0);
  });

  test("Esc 退出聚焦", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    key("Escape");

    expect(unit("2-wensheng").classList.contains("is-focus")).toBe(false);
    expect(bar().hidden).toBe(true);
    expect(window.document.getElementById("gen-main-container")!.classList.contains("lineage-active")).toBe(false);
  });

  test("「清除」按钮退出聚焦，点击空白同样退出", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    click(window.document.getElementById("lineage-focus-clear")!);
    expect(bar().hidden).toBe(true);

    focusUnit("2-wensheng");
    const blank = window.document.createElement("div");
    window.document.body.appendChild(blank);
    click(blank);
    expect(bar().hidden).toBe(true);
  });

  test("窗口 resize 后按新坐标重绘，连线不错位", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    // 光祖底边中点 (211, 120) → 文昇顶边中点 (511, 200)
    expect(paths().map((path) => path.getAttribute("d"))).toContain(
      "M 211 120 C 211 160, 511 160, 511 200",
    );

    positions["2-wensheng"] = { x: 400, y: 300 };
    window.dispatchEvent(new window.Event("resize"));

    expect(paths().map((path) => path.getAttribute("d"))).toContain(
      "M 211 120 C 211 210, 511 210, 511 300",
    );
  });
});

describe("详情抽屉入口", () => {
  test("单击卡片直接打开该人详情（不再需要双击）", async () => {
    boot();
    await waitBoot();
    openUnit("3-shourong");
    expect(opened).toEqual(["3-shourong"]);
  });

  test("紧凑态单击卡片同样能打开详情", async () => {
    boot(crowdedFixture(), crowdedPositions());
    await waitBoot();

    expect(modeOf("2-k1")).toBe("compact");
    openUnit("2-k1");
    expect(opened).toEqual(["2-k1"]);
  });

  test("右上角聚焦钮只管血缘聚焦，不打开详情", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wenqi");
    expect(opened).toEqual([]);
    expect(unit("2-wenqi").classList.contains("is-focus")).toBe(true);
  });

  test("紧凑态也保留聚焦钮（手机紧凑态唯一入口）", async () => {
    boot(crowdedFixture(), crowdedPositions());
    await waitBoot();

    const button = unit("2-k2").querySelector(".card-focus") as HTMLElement;
    expect(button).not.toBeNull();
    click(button);
    expect(opened).toEqual([]);
    expect(unit("2-k2").classList.contains("is-focus")).toBe(true);
  });

  test("配偶名可点开配偶详情，且不打断当前聚焦", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    const spouse = unit("2-wensheng").querySelectorAll(".spouse-name");
    expect(spouse.length).toBe(2);
    click(spouse[1]!);
    expect(opened).toEqual(["2-zhao"]);
    expect(unit("2-wensheng").classList.contains("is-focus")).toBe(true);
  });

  test("聚焦条「查看详情」打开当前焦点人物", async () => {
    boot();
    await waitBoot();

    focusUnit("3-shourong");
    click(window.document.getElementById("lineage-focus-open")!);
    expect(opened).toEqual(["3-shourong"]);
  });
});

describe("双态卡片（详览 / 紧凑）", () => {
  test("单世主卡数 > 8 默认紧凑，小家族默认详览", async () => {
    boot(crowdedFixture(), crowdedPositions());
    await waitBoot();

    expect(container().getAttribute("data-density")).toBe("compact");
    const second = container().querySelector('.gen-section[data-generation="2"]')!;
    const units = [...second.querySelectorAll(".family-unit")];
    expect(units.length).toBe(10);
    expect(units.every((unit) => unit.getAttribute("data-mode") === "compact")).toBe(true);
    expect(toggleButton().getAttribute("aria-pressed")).toBe("true");
    expect(toggleButton().querySelector(".density-toggle-label")?.textContent).toBe("紧凑");
  });

  test("顶部开关随时手动切换详览 / 紧凑", async () => {
    boot();
    await waitBoot();

    expect(container().getAttribute("data-density")).toBe("detail");
    expect(modeOf("2-wensheng")).toBe("detail");

    click(toggleButton());
    expect(container().getAttribute("data-density")).toBe("compact");
    expect(modeOf("2-wensheng")).toBe("compact");
    expect(modeOf("3-shougui")).toBe("compact");
    expect(toggleButton().getAttribute("aria-pressed")).toBe("true");

    click(toggleButton());
    expect(container().getAttribute("data-density")).toBe("detail");
    expect(modeOf("2-wensheng")).toBe("detail");
    expect(toggleButton().getAttribute("aria-pressed")).toBe("false");
  });

  test("紧凑态聚焦：本人 + 完整祖先链 + 直系子女展开为详览，其余保持紧凑", async () => {
    boot();
    await waitBoot();

    lineage().setDensity("compact");
    expect(modeOf("2-wensheng")).toBe("compact");

    focusUnit("2-wensheng");

    expect(modeOf("2-wensheng")).toBe("detail"); // 本人
    expect(modeOf("1-guangzu")).toBe("detail"); // 祖先
    expect(modeOf("3-shougui")).toBe("detail"); // 直系子女
    expect(modeOf("3-shourong")).toBe("detail");
    expect(modeOf("2-wenqi")).toBe("compact"); // 无关

    // 展开后宽度立刻参与测量：详览 222 → 中点 x+111（若仍按紧凑 140 量会是 170 / 470）
    expect(paths().map((path) => path.getAttribute("d"))).toContain(
      "M 211 120 C 211 160, 511 160, 511 200",
    );
    expect(paths().map((path) => path.getAttribute("d"))).toContain(
      "M 511 320 C 511 360, 211 360, 211 400",
    );

    key("Escape");
    expect(modeOf("2-wensheng")).toBe("compact");
    expect(modeOf("1-guangzu")).toBe("compact");
    expect(paths().length).toBe(0);
  });

  test("聚焦中切换到紧凑：相关卡仍保持展开，无关卡收紧", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    expect(paths().length).toBe(3);

    click(toggleButton());
    expect(modeOf("2-wensheng")).toBe("detail");
    expect(modeOf("1-guangzu")).toBe("detail");
    expect(modeOf("2-wenqi")).toBe("compact");
    expect(paths().length).toBe(3);
  });

  test("详览 222px / 紧凑 140px，宽度不做过渡（SVG 才能即刻精准）", () => {
    const css = readFileSync(join(import.meta.dir, "../../assets/css/generation.css"), "utf8");
    const detail = css.match(/\.family-unit\s*\{[^}]*\}/)?.[0] ?? "";
    const compact = css.match(/\.family-unit\[data-mode="compact"\]\s*\{[^}]*\}/)?.[0] ?? "";
    expect(detail).toContain("width: 222px");
    expect(compact).toContain("width: 140px");
    expect(detail).not.toMatch(/transition:[^;]*width/);
    expect(css).toMatch(/\.family-unit\[data-mode="compact"\] \.card-body/);
    expect(css).toMatch(/\.family-unit\[data-mode="compact"\] \.card-children/);
    // 紧凑态保留全部配偶名（只隐去「配」标签，分隔点要留着）
    expect(css).toContain('.family-unit[data-mode="compact"] .spouse-label');
    expect(css).not.toContain('.family-unit[data-mode="compact"] .spouse-sep');
  });

  test("卡片按内容自然撑开：min-height 兜底、紧凑 68px，子女栏不设裁切", () => {
    const css = readFileSync(join(import.meta.dir, "../../assets/css/generation.css"), "utf8");
    const unit = css.match(/\.family-unit\s*\{[^}]*\}/)?.[0] ?? "";
    const compact = css.match(/\.family-unit\[data-mode="compact"\]\s*\{[^}]*\}/)?.[0] ?? "";
    const card = css.match(/\.person-card\s*\{[^}]*\}/)?.[0] ?? "";
    const children = css.match(/\.card-children\s*\{[^}]*\}/)?.[0] ?? "";

    // 详览卡不再写全站统一高度（那正是下半截空洞的来源），只留一个紧凑的 min-height 地板。
    expect(unit).not.toMatch(/(^|[^-])height:/);
    expect(compact).toContain("height: 68px");
    expect(card).toContain("min-height: 76px");
    expect(card).toContain("height: 100%");
    expect(card).toContain("flex-direction: column");
    expect(card).toContain("overflow: hidden");
    // 子女栏必须完整可见：不得再用 max-height / overflow 截断；flex 收缩系数为 0，
    // 空间不够时也不该被压矮（卡高由脚本保证）。
    expect(children).not.toContain("max-height");
    expect(children).not.toContain("overflow");
    expect(children).not.toContain("-webkit-line-clamp");
    expect(children).toMatch(/flex:\s*0 0 auto/);
    // 生卒固定 1 行：长文本省略号收尾，不参与撑高。
    const life = css.match(/\.person-life\s*\{[^}]*\}/)?.[0] ?? "";
    expect(life).toContain("white-space: nowrap");
    expect(life).toContain("text-overflow: ellipsis");
    // 备注摘要与头像不上卡（详细备注只在右侧抽屉）。
    expect(css).not.toContain(".person-note");
    expect(css).not.toContain(".person-avatar");
    expect(css).not.toContain("-webkit-line-clamp");
    // 窄屏只改宽度（单列竖排），不在这里改卡片高度。
    const narrow = css.match(/@media \(max-width: 820px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(narrow).not.toBe("");
    expect(narrow).toContain(".family-unit,");
    expect(narrow).toContain("width: 100%");
    const narrowUnit = narrow.match(/\.family-unit,\s*\n\s*\.family-unit\[data-mode="compact"\]\s*\{[^}]*\}/)?.[0] ?? "";
    expect(narrowUnit).toContain("width: 100%");
    expect(narrowUnit).not.toMatch(/(^|[^-])height:/);
  });

  test("典籍视觉契约：书眉高于抽屉、无上浮与厚阴影、子女项不挂分隔点", () => {
    const css = readFileSync(join(import.meta.dir, "../../assets/css/generation.css"), "utf8");
    const topbar = css.match(/\.app-topbar\s*\{[^}]*\}/)?.[0] ?? "";
    const card = css.match(/\.person-card\s*\{[^}]*\}/)?.[0] ?? "";

    // 书眉层级高于抽屉（--sa-z-topbar > --sa-z-drawer），且不再用毛玻璃/厚阴影。
    expect(topbar).toContain("z-index: var(--sa-z-topbar)");
    expect(topbar).not.toContain("backdrop-filter");
    expect(css).not.toContain("backdrop-filter");
    // 卡片不上浮、不投影，hover 只加深墨框 + 姓名转朱。
    expect(css).not.toContain("translateY(-2px)");
    expect(card).not.toContain("box-shadow");
    expect(css).toContain(".person-card:hover .person-name");
    // 子女项改用 flex gap 分隔，不再用伪元素挂「·」（否则换行会行首孤点）。
    expect(css).not.toContain(".child-item + .child-item::before");
    expect(css).toContain(".child-adopted");
    expect(css).toContain(".child-name");
    // 聚焦层次：本人朱、祖先墨、后代赭。
    expect(css).toMatch(/\.is-focus \.person-card \{[^}]*border-color: var\(--sa-primary\)/);
    expect(css).toMatch(/\.is-ancestor \.person-card \{[^}]*border-color: var\(--sa-ink-soft\)/);
    expect(css).toMatch(/\.is-descendant \.person-card \{[^}]*border-color: var\(--sa-ochre\)/);
    // 不再有男蓝 / 女粉。
    expect(css).not.toContain("--sa-chart-male");
    expect(css).not.toContain("--sa-chart-female");
    // 窄屏：搜索撑满、世代跳转单行横滑、世代轨吸顶、触控热区。
    const narrow = css.match(/@media \(max-width: 820px\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(narrow).toContain("flex: 1 1 100%");
    expect(narrow).toContain("overflow-x: auto");
    expect(narrow).toContain("flex-wrap: nowrap");
    expect(narrow).toContain("position: sticky");
    expect(narrow).toContain("top: 0");
    expect(narrow).toContain("var(--sa-tap-target)");
    expect(narrow).toContain("env(safe-area-inset-bottom)");
  });

  test("锚点按各自真实高度量：详览底边 = 顶边 + 卡高", async () => {
    boot(fixture(), {}, { "1-guangzu": 168, "2-wensheng": 168, "3-shougui": 168, "3-shourong": 168 });
    await waitBoot();

    lineage().setDensity("compact");
    focusUnit("2-wensheng");

    // 展开后 1-guangzu / 2-wensheng 都是详览卡（168）：底边中点 y = 168 / 368。
    expect(paths().map((p) => p.getAttribute("d"))).toContain(
      "M 211 168 C 211 186, 511 182, 511 200",
    );
    expect(paths().map((p) => p.getAttribute("d"))).toContain(
      "M 511 368 C 511 386, 211 382, 211 400",
    );
  });
});

describe("向下递归整支后代子树", () => {
  test("聚焦始祖：整支后代子树高亮，并画出跨到最末一代的全部连线", async () => {
    boot(deepFixture(), deepPositions());
    await waitBoot();

    focusUnit("1-root");

    expect(unit("1-root").classList.contains("is-focus")).toBe(true);
    for (const id of ["2-a", "2-b", "3-a", "3-b", "4-a", "5-a"]) {
      expect(unit(id).classList.contains("is-descendant")).toBe(true);
    }
    // 祖先 0 条 + 后代 6 条（含 3-a→4-a、4-a→5-a 这种隔了两代以上的边）
    expect(paths().length).toBe(6);
    expect(paths().filter((p) => p.getAttribute("class")?.includes("lineage-link-descendant")).length).toBe(6);
    expect(paths().map((p) => p.getAttribute("d"))).toContain("M 511 520 C 511 560, 511 560, 511 600");
    expect(bar().querySelector("#lineage-focus-summary")?.textContent).toBe(
      "已聚焦：始祖（第1世） · 追溯 0 代祖先 · 6 位后代",
    );
  });

  test("聚焦中间代：祖先链与整支后代同时高亮，聚焦栏分开计数", async () => {
    boot(deepFixture(), deepPositions());
    await waitBoot();

    focusUnit("3-a");

    expect(unit("2-a").classList.contains("is-ancestor")).toBe(true);
    expect(unit("1-root").classList.contains("is-ancestor")).toBe(true);
    expect(unit("4-a").classList.contains("is-descendant")).toBe(true);
    expect(unit("5-a").classList.contains("is-descendant")).toBe(true);
    expect(unit("3-b").classList.contains("is-descendant")).toBe(false);
    expect(bar().querySelector("#lineage-focus-summary")?.textContent).toBe(
      "已聚焦：长孙（第3世） · 追溯 2 代祖先 · 2 位后代",
    );
    // 2 条祖先边 + 2 条后代边
    expect(paths().filter((p) => p.getAttribute("class")?.includes("lineage-link-ancestor")).length).toBe(2);
    expect(paths().filter((p) => p.getAttribute("class")?.includes("lineage-link-descendant")).length).toBe(2);
  });

  test("重复的父子行与「既亲又嗣」的同一孩子只算一条边", async () => {
    boot();
    await waitBoot();

    focusUnit("1-guangzu");

    const focus = lineage().getFocus() as {
      descendants: { id: string; parent: string; adoptive: boolean }[];
    };
    const keys = focus.descendants.map((entry) => `${entry.parent}|${entry.id}|${entry.adoptive ? 1 : 0}`);
    expect(new Set(keys).size).toBe(keys.length);
    // 守荣同时是文昇的亲生子与文起的嗣子：两条父→子边，但节点只展开一次。
    expect(
      focus.descendants
        .filter((entry) => entry.id === "3-shourong")
        .map((entry) => entry.parent)
        .sort(),
    ).toEqual(["2-wenqi", "2-wensheng"]);
    expect(bar().querySelector("#lineage-focus-summary")?.textContent).toBe(
      "已聚焦：光祖（第1世） · 追溯 0 代祖先 · 4 位后代",
    );
  });

  test("环保护：visited 让祖先与后代递归都收敛，节点与边不重复", async () => {
    boot(cyclicFixture(), deepPositions());
    await waitBoot();

    focusUnit("3-a");

    const focus = lineage().getFocus() as {
      descendants: { id: string; parent: string; adoptive: boolean }[];
      edges: { from: string; to: string; adoptive: boolean }[];
    };
    const descendantIds = focus.descendants.map((entry) => entry.id);
    expect(new Set(descendantIds).size).toBe(descendantIds.length);
    const edgeKeys = focus.edges.map((edge) => `${edge.from}|${edge.to}|${edge.adoptive ? 1 : 0}`);
    expect(new Set(edgeKeys).size).toBe(edgeKeys.length);
    expect(bar().hidden).toBe(false);

    // 纯函数面同样收敛：不会在环里无限展开。
    const api = lineage() as unknown as {
      traceDescendants: (id: string) => { id: string }[];
      traceAncestors: (id: string) => { id: string }[];
    };
    const subtree = api.traceDescendants("3-a");
    const ancestors = api.traceAncestors("3-a");
    expect(subtree.length).toBeLessThan(20);
    expect(new Set(subtree.map((entry) => entry.id)).size).toBe(subtree.length);
    expect(new Set(ancestors.map((entry) => entry.id)).size).toBe(ancestors.length);
  });

  test("紧凑态聚焦：整支后代子树都展开为详览大卡，无关卡收紧", async () => {
    boot(deepFixture(), deepPositions());
    await waitBoot();

    lineage().setDensity("compact");
    focusUnit("2-a");

    expect(modeOf("2-a")).toBe("detail"); // 本人
    expect(modeOf("1-root")).toBe("detail"); // 祖先
    for (const id of ["3-a", "4-a", "5-a"]) expect(modeOf(id)).toBe("detail");
    expect(modeOf("2-b")).toBe("compact"); // 旁枝无关
    expect(modeOf("3-b")).toBe("compact");

    key("Escape");
    expect(modeOf("3-a")).toBe("compact");
    expect(paths().length).toBe(0);
  });
});

describe("连线层与横向滚动", () => {
  test("svg.lineage-overlay 挂在内容板内，按未缩放自然尺寸绘制", async () => {
    boot();
    await waitBoot();

    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 2400 });
    Object.defineProperty(boardEl(), "offsetHeight", { configurable: true, value: 1500 });

    focusUnit("2-wensheng");

    const svg = container().querySelector("svg.lineage-overlay")!;
    expect(svg.parentElement).toBe(boardEl());
    expect(svg.getAttribute("width")).toBe("2400");
    expect(svg.getAttribute("height")).toBe("1500");
    expect(svg.getAttribute("viewBox")).toBe("0 0 2400 1500");
  });

  test("横向滚动不改连线坐标：连线用内容板自然坐标，跟着内容一起滚", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    const atRest = paths().map((path) => path.getAttribute("d"));
    expect(atRest).toContain("M 211 120 C 211 160, 511 160, 511 200");

    // 卡片与内容板一起位移，两矩形的差不变 → 不需要再补 scrollLeft。
    container().scrollLeft = 120;
    container().dispatchEvent(new window.Event("scroll"));
    expect(paths().map((path) => path.getAttribute("d"))).toEqual(atRest);
  });
});

describe("整体缩放", () => {
  test("工具栏 − / + 改比例、比例按钮显示百分比且点回 100%", async () => {
    boot();
    await waitBoot();

    expect(zoomLabel()).toBe("100%");
    expect(container().getAttribute("data-zoom")).toBe("100");
    expect(boardEl().style.transform).toBe("scale(1)");

    click(zoomButton("zoom-in"));
    expect(zoomLabel()).toBe("110%");
    expect(container().getAttribute("data-zoom")).toBe("110");
    expect(boardEl().style.transform).toBe("scale(1.1)");

    click(zoomButton("zoom-out"));
    click(zoomButton("zoom-out"));
    expect(zoomLabel()).toBe("90%");

    click(zoomButton("zoom-reset"));
    expect(zoomLabel()).toBe("100%");
    expect(boardEl().style.transform).toBe("scale(1)");
  });

  test("缩放范围锁在 40%–150%", async () => {
    boot();
    await waitBoot();

    for (let i = 0; i < 10; i++) click(zoomButton("zoom-in"));
    expect(zoomLabel()).toBe("150%");
    expect(lineage().getZoom()).toBe(1.5);

    for (let i = 0; i < 20; i++) click(zoomButton("zoom-out"));
    expect(zoomLabel()).toBe("40%");
    expect(lineage().getZoom()).toBe(0.4);
  });

  test("总览：按视口宽度自适应，并夹在 40%–150%", async () => {
    boot();
    await waitBoot();

    Object.defineProperty(container(), "clientWidth", { configurable: true, value: 1200 });
    // 内容比视口宽得多 → 算出来低于 40%，被下限夹住
    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 4800 });
    click(zoomButton("zoom-fit"));
    expect(lineage().getZoom()).toBe(0.4);
    expect(zoomLabel()).toBe("40%");

    // 1200 / 1600 = 75%
    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 1600 });
    click(zoomButton("zoom-fit"));
    expect(lineage().getZoom()).toBe(0.75);
    expect(zoomLabel()).toBe("75%");
  });

  test("外层包装显式宽高 = 自然尺寸 × zoom（缩不留白、放大可滚）", async () => {
    boot();
    await waitBoot();

    Object.defineProperty(container(), "clientWidth", { configurable: true, value: 1200 });
    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 2400 });
    Object.defineProperty(boardEl(), "offsetHeight", { configurable: true, value: 1500 });

    lineage().setZoom(1);
    expect(stageEl().style.width).toBe("2400px");
    expect(stageEl().style.height).toBe("1500px");

    lineage().setZoom(0.6);
    expect(stageEl().style.width).toBe("1440px");
    expect(stageEl().style.height).toBe("900px");

    lineage().setZoom(1.5);
    expect(stageEl().style.width).toBe("3600px");
    expect(stageEl().style.height).toBe("2250px");
  });

  test("连线层不会把内容板越缩越宽：自然尺寸只认 offsetWidth", async () => {
    boot();
    await waitBoot();

    Object.defineProperty(container(), "clientWidth", { configurable: true, value: 1200 });
    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 2400 });
    Object.defineProperty(boardEl(), "offsetHeight", { configurable: true, value: 1500 });
    // 真实浏览器里，绝对定位的连线层会把内容板的 scrollWidth 撑大 —— 拿它当自然宽
    // 就会「缩一次宽一次」（棘轮）。这里照着这个行为设桩。
    Object.defineProperty(boardEl(), "scrollWidth", {
      configurable: true,
      get() {
        const svg = boardEl().querySelector("svg.lineage-overlay");
        return Math.max(2400, Number(svg?.getAttribute("width") ?? 0));
      },
    });

    focusUnit("2-wensheng"); // 生成连线层
    lineage().setZoom(0.4);
    lineage().setZoom(1);

    expect(stageEl().style.width).toBe("2400px");
    expect(stageEl().style.height).toBe("1500px");
  });

  test("搜索隐藏世代后外层包装跟着收紧，不留空白滚动区", async () => {
    boot();
    await waitBoot();

    Object.defineProperty(boardEl(), "offsetWidth", { configurable: true, value: 1200 });
    // 自然高 = 可见世代数 × 300（模拟真实排版）
    Object.defineProperty(boardEl(), "offsetHeight", {
      configurable: true,
      get() {
        const visible = [...boardEl().querySelectorAll(".gen-section")].filter(
          (section) => (section as HTMLElement).style.display !== "none",
        );
        return visible.length * 300;
      },
    });

    lineage().setZoom(1);
    expect(stageEl().style.height).toBe("900px"); // 三世都在

    const input = window.document.getElementById("search-input") as HTMLInputElement;
    input.value = "守荣";
    input.dispatchEvent(new window.Event("input", { bubbles: true }));

    expect(stageEl().style.height).toBe("300px"); // 只剩第三世
  });

  test("非 100% 缩放时锚点除以 zoom：连线始终落在卡片真实顶 / 底边中点", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    const at100 = paths().map((path) => path.getAttribute("d"));
    expect(at100).toContain("M 211 120 C 211 160, 511 160, 511 200");

    for (const zoom of [0.6, 1.2]) {
      lineage().setZoom(zoom);
      expect(zoomLabel()).toBe(`${Math.round(zoom * 100)}%`);
      // 桩把卡片矩形缩成 visual 像素（× zoom）；若漏了 ` / zoom`，端点会整体缩到
      // 0.6 倍（如 211 → 127），与卡片真实的顶 / 底边中点错位。
      expect(paths().map((path) => path.getAttribute("d"))).toEqual(at100);
    }

    // 回归 100% 后依然一致
    lineage().setZoom(1);
    expect(paths().map((path) => path.getAttribute("d"))).toEqual(at100);
  });

  test("缩放变更后自动重绘：聚焦中的连线跟着新比例重新量", async () => {
    boot();
    await waitBoot();

    focusUnit("2-wensheng");
    const before = paths().length;
    expect(before).toBe(3);

    click(zoomButton("zoom-in"));
    expect(paths().length).toBe(3);
    // 缩放属于画布操作，不该打断当前聚焦
    expect(unit("2-wensheng").classList.contains("is-focus")).toBe(true);
    expect(bar().hidden).toBe(false);
  });

  test("Ctrl / Meta + 滚轮缩放，普通滚轮不动比例", async () => {
    boot();
    await waitBoot();

    const wheel = (deltaY: number, modifiers: { ctrlKey?: boolean; metaKey?: boolean } = {}) => {
      // happy-dom 的 WheelEvent 不透传修饰键，用 MouseEvent 派发同名 wheel 事件。
      const event = new window.MouseEvent("wheel", { bubbles: true, cancelable: true, ...modifiers });
      Object.defineProperty(event, "deltaY", { value: deltaY, configurable: true });
      container().dispatchEvent(event);
      return event;
    };

    wheel(-1, { ctrlKey: true });
    expect(zoomLabel()).toBe("110%");

    wheel(1, { metaKey: true });
    expect(zoomLabel()).toBe("100%");

    wheel(-1);
    expect(zoomLabel()).toBe("100%");
    expect(lineage().getZoom()).toBe(1);
  });
});

describe("详览卡自然高度与子女栏无截断", () => {
  test("不再写入全站统一卡高：每张详览卡按自己的内容撑开", async () => {
    // 模拟真实排版：文昇三子女需要 236px，其余卡 200 / 176。
    boot(fixture(), {}, {}, {
      "1-guangzu": 200,
      "2-wensheng": 236,
      "3-shougui": 176,
      "3-shourong": 176,
    });
    await waitBoot();

    // 稀疏卡不再被最费的那张卡拉高 → 下半截不会留空洞。
    expect(container().style.getPropertyValue("--unit-detail-h")).toBe("");
    expect(unit("2-wensheng").getAttribute("style")).toBeNull();
    expect(unit("3-shougui").getAttribute("style")).toBeNull();

    const detail = [...container().querySelectorAll('.family-unit[data-mode="detail"]')];
    expect(detail.length).toBeGreaterThan(0);
    expect(container().getAttribute("data-density")).toBe("detail");
    expect(detail.every((el) => el.getAttribute("data-mode") === "detail")).toBe(true);
  });

  test("多子女卡的子女栏全部可见：所有子女都进 DOM，最高卡也放得下", async () => {
    const data = fixture();
    // 给文昇再接 5 个子女（共 7 个），验证大子女栏不被裁。
    const extra = Array.from({ length: 5 }, (_, index) => ({
      id: `3-extra-${index + 1}`,
      name: `守${index + 3}`,
      gender: "male",
      birth_order: 3 + index,
      birth_order_text: `${index + 3}子`,
    }));
    (data.generations[2]!.persons as Record<string, unknown>[]).push(...extra);
    (data.allPersons as Record<string, unknown>[]).push(...extra);
    for (const child of extra) {
      (data.allRelationships as Record<string, unknown>[]).push({
        type: "parent_child",
        parent: "2-wensheng",
        child: child.id,
      });
    }

    boot(data, {}, {}, { "2-wensheng": 288 });
    await waitBoot();

    const items = [...unit("2-wensheng").querySelectorAll(".card-children .child-item")];
    expect(items.length).toBe(7);
    const names = items.map((el) => el.querySelector(".child-name")?.textContent);
    for (const child of extra) expect(names).toContain(child.name);
    expect(names).toContain("守贵");
    expect(names).toContain("守荣");
    // 每个带排行的子女都带自己的排行前缀
    expect(items.map((el) => el.querySelector(".child-rank")?.textContent)).toEqual([
      "3子",
      "4子",
      "5子",
      "6子",
      "7子",
      undefined,
      undefined,
    ]);
    // 子女栏完整可见（不再有 3.2em 截断），也不需要脚本统一写卡高。
    expect(container().style.getPropertyValue("--unit-detail-h")).toBe("");
    expect(unit("2-wensheng").querySelector(".card-children")?.hasAttribute("style")).toBe(false);
  });

  test("密度切换不改卡高：高度始终由内容 + CSS min-height 决定", async () => {
    boot(crowdedFixture(), crowdedPositions(), {}, { "2-k1": 320 });
    await waitBoot();

    expect(container().getAttribute("data-density")).toBe("compact");
    expect(container().style.getPropertyValue("--unit-detail-h")).toBe("");

    lineage().setDensity("detail");
    expect(container().style.getPropertyValue("--unit-detail-h")).toBe("");
    expect(unit("2-k1").getAttribute("style")).toBeNull();
  });
});

describe("纯函数面", () => {
  test("curvePath 从起点平滑走到终点", () => {
    boot();
    const api = (window as unknown as Record<string, unknown>).GenealogyLineage as {
      curvePath: (a: { x: number; y: number }, b: { x: number; y: number }) => string;
    };
    expect(api.curvePath({ x: 10, y: 20 }, { x: 30, y: 80 })).toBe(
      "M 10 20 C 10 50, 30 50, 30 80",
    );
  });
});
