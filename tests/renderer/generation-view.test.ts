import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
// 运行时是 happy-dom 的节点类，类型也用同一套（见 dom-types.ts）。
import type { Element, Event, HTMLElement, HTMLInputElement } from "./dom-types";

/**
 * 融合版世代名录的排布规则（跑真实的 app.js，不重写逻辑）。
 *
 * 规则：**娶入的配氏不占独立一格**，她的信息跟在丈夫的卡片里；同一世先按父辈分组，
 * 组内按排行。旧行为把配氏当「无父的人」排在该世最前面，读不出房支关系。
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
  <div id="detail-panel">
    <div class="panel-header"><h3 id="panel-name">详情</h3>
      <button id="panel-close" type="button" aria-label="关闭">×</button></div>
    <div class="panel-body"><div id="detail-grid"></div><div id="relations-container"></div></div>
  </div>
`;

let window: Window;

function boot(familyData: unknown): void {
  window = new Window({ url: "http://localhost/" });
  window.document.body.innerHTML = SHELL;
  (window as unknown as Record<string, unknown>).familyData = familyData;
  // 抽屉由 person-panel.js 提供；这里只测排布，给个最小桩
  (window as unknown as Record<string, unknown>).PersonPanel = {
    mount: () => ({ open: () => undefined }),
  };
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

/** 三世夹具：配氏排在她丈夫之前；含多配、文本生卒、出嗣与外嫁。 */
function fixture() {
  const person = (id: string, name: string, gender: string, extra: Record<string, unknown> = {}) => ({
    id,
    name,
    gender,
    ...extra,
  });
  const p1wang = person("1-wang", "王氏", "female");
  const p1guangzu = person("1-guangzu", "光祖", "male", { birth_text: "明永乐年间" });
  const p2wei = person("2-wei", "魏氏", "female");
  const p2zhao = person("2-zhao", "赵氏", "female");
  const p2chen = person("2-chen", "陈氏", "female");
  const p2wenqi = person("2-wenqi", "文起", "male", { birth_order: 2, birth_order_text: "次子" });
  const p2wensheng = person("2-wensheng", "文昇", "male", {
    birth_order: 1,
    birth_order_text: "长子",
    birth_text: "宣德三年",
    story: "勤俭持家，重建祠堂。",
  });
  const p3shuzhen = person("3-shuzhen", "淑贞", "female", { birth_order: 3, birth_order_text: "长女" });
  const p3shougui = person("3-shougui", "守贵", "male", { birth_order: 1, birth_order_text: "长子" });
  const p3shourong = person("3-shourong", "守荣", "male", { birth_order: 2, birth_order_text: "次子" });
  const p3zheng = person("3-zheng", "郑氏", "female");
  return {
    project: { name: "夹具" },
    generations: [
      { number: 1, name: "始祖", char: "光", persons: [p1wang, p1guangzu] },
      { number: 2, name: "第二世", char: "文", persons: [p2wei, p2zhao, p2chen, p2wenqi, p2wensheng] },
      {
        number: 3,
        name: "第三世",
        persons: [p3zheng, p3shuzhen, p3shougui, p3shourong],
      },
    ],
    allPersons: [p1wang, p1guangzu, p2wei, p2zhao, p2chen, p2wenqi, p2wensheng, p3zheng, p3shuzhen, p3shougui, p3shourong],
    allRelationships: [
      { type: "spouse", person1: "1-guangzu", person2: "1-wang" },
      { type: "spouse", person1: "2-wensheng", person2: "2-wei" },
      { type: "spouse", person1: "2-wensheng", person2: "2-zhao" },
      { type: "spouse", person1: "2-wenqi", person2: "2-chen" },
      { type: "spouse", person1: "3-shougui", person2: "3-zheng" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wensheng" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wenqi" },
      { type: "parent_child", parent: "2-wensheng", child: "3-shougui" },
      { type: "parent_child", parent: "2-wensheng", child: "3-shourong" },
      { type: "parent_child", parent: "2-wensheng", child: "3-shuzhen" },
      { type: "adoption_out", biological_parent: "2-wensheng", adoptive_parent: "2-wenqi", adoptive_child: "3-shourong" },
    ],
    totalPersons: 11,
    totalGenerations: 3,
    totalRelationships: 11,
  };
}

function units(): Element[] {
  return [...window.document.querySelectorAll("#gen-main-container .family-unit")];
}

function names(): string[] {
  return units().map((el) => (el.querySelector(".person-name")?.textContent ?? "").trim());
}

function unitOf(name: string): Element {
  const found = units().find((el) => el.querySelector(".person-name")?.textContent === name);
  if (!found) throw new Error(`找不到 ${name} 的卡片`);
  return found;
}

async function waitBoot(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 800));
}

/** 直接子元素按选择器找（happy-dom 的 :scope 不总可靠）。 */
function directChild(parent: Element, selector: string): Element | null {
  return [...parent.children].find((el) => el.matches(selector)) ?? null;
}

/** 从样式表里取单条规则块，避免跨规则误匹配。 */
function rule(css: string, selector: string): string {
  const escaped = selector.replace(/\./g, "\\.");
  return new RegExp(escaped + "\\s*\\{[^}]*\\}").exec(css)?.[0] ?? "";
}

describe("世代名录排布", () => {
  afterEach(async () => {
    await window?.happyDOM.abort();
  });

  test("按世分区：单行排布，左列世代标签写出世号、世名、字辈与人数", async () => {
    boot(fixture());
    await waitBoot();

    const sections = [...window.document.querySelectorAll("#gen-main-container .gen-section")];
    expect(sections.map((el) => el.getAttribute("data-generation"))).toEqual(["1", "2", "3"]);

    const second = sections[1]!;
    expect(second.querySelector(".gen-number")?.textContent).toBe("第2世");
    expect(second.querySelector(".gen-name")?.textContent).toBe("第二世");
    expect(second.querySelector(".gen-char")?.textContent).toContain("文");
    expect(second.querySelector(".gen-count")?.textContent).toBe("5 人");

    // 一世一行：.gen-row 的左右两栏是 sticky 标签 + 单行卡片带
    const row = directChild(second, ".gen-row")!;
    expect(row).not.toBeNull();
    expect(directChild(row, ".gen-rail")).not.toBeNull();
    expect(directChild(row, ".gen-track")).not.toBeNull();
  });

  test("单行横向展开：本世代所有卡片都在同一行，房支分组保留", async () => {
    boot(fixture());
    await waitBoot();

    for (const section of [...window.document.querySelectorAll("#gen-main-container .gen-section")]) {
      const row = directChild(section as Element, ".gen-row")!;
      const track = directChild(row, ".gen-track")!;
      const inRow = [...track.querySelectorAll(".family-unit")];
      const inSection = [...section.querySelectorAll(".family-unit")];
      expect(inRow.length).toBe(inSection.length);
      // 同父房支仍是轻分组框，只是改成并排而非换行
      for (const group of [...track.children]) {
        expect(group.classList.contains("sibling-group")).toBe(true);
        const body = directChild(group, ".sibling-group-body")!;
        expect(body).not.toBeNull();
        expect([...body.children].every((card) => card.classList.contains("family-unit"))).toBe(true);
      }
    }

    // 排布契约写在样式里：画布横向滚动、卡片带 / 房支组内都不换行、左列 sticky
    const css = readFileSync(join(import.meta.dir, "../../assets/css/generation.css"), "utf8");
    expect(rule(css, ".gen-main")).toContain("overflow: auto");
    expect(rule(css, ".gen-track")).toContain("flex-wrap: nowrap");
    expect(rule(css, ".sibling-group-body")).toContain("flex-wrap: nowrap");
    expect(rule(css, ".gen-rail")).toContain("position: sticky");
    expect(rule(css, ".gen-rail")).toContain("left: 0");
  });

  test("小家族默认详览态：单世主卡不超过 8 张", async () => {
    boot(fixture());
    await waitBoot();

    const container = window.document.getElementById("gen-main-container")!;
    expect(container.getAttribute("data-density")).toBe("detail");
    expect(units().every((unit) => unit.getAttribute("data-mode") === "detail")).toBe(true);
  });

  test("配氏不占独立一格，跟在丈夫卡片里", async () => {
    boot(fixture());
    await waitBoot();

    expect(names()).toEqual(["光祖", "文昇", "文起", "守贵", "守荣", "淑贞"]);

    const spouseNames = [...unitOf("文昇").querySelectorAll(".spouse-name")].map((el) => el.textContent?.trim());
    expect(spouseNames).toEqual(["魏氏", "赵氏"]);
  });

  test("同世按排行排，不按数据数组顺序", async () => {
    boot(fixture());
    await waitBoot();
    expect(names().slice(1, 3)).toEqual(["文昇", "文起"]);
  });

  test("同父兄弟姐妹落在同一个分组容器里", async () => {
    boot(fixture());
    await waitBoot();

    const group = window.document.querySelector('.sibling-group[data-parent="1-guangzu"]')!;
    expect(group).not.toBeNull();
    expect(group.querySelector(".sibling-group-name")?.textContent).toBe("光祖 房");
    const grouped = [...group.querySelectorAll(".person-name")].map((el) => el.textContent);
    expect(grouped).toEqual(["文昇", "文起"]);
  });

  test("卡片只有四层：标题行 / 1 行生卒 / 配偶栏 / 子女栏，备注与照片不上卡", async () => {
    const data = fixture();
    (data.allPersons.find((p) => p.id === "2-wensheng") as Record<string, unknown>).photos = ["resources/wensheng.jpg"];
    (data.generations[1]!.persons.find((p) => p.id === "2-wensheng") as Record<string, unknown>).photos = [
      "resources/wensheng.jpg",
    ];
    boot(data);
    await waitBoot();

    const wensheng = unitOf("文昇");
    // 备注（story）只属于右侧详情抽屉，卡片上不得出现摘要，也不得把长文本带进 DOM。
    expect(wensheng.querySelector(".person-note")).toBeNull();
    expect(wensheng.textContent).not.toContain("重建祠堂");
    // 照片同样不上卡（保持四层结构，卡高不受图片影响）。
    expect(wensheng.querySelector(".person-avatar")).toBeNull();
    expect(wensheng.querySelector(".person-card")?.getAttribute("data-gender")).toBe("male");

    const layers = [...wensheng.querySelector(".person-card")!.children];
    expect(layers.map((el) => el.className)).toEqual([
      "card-head",
      "card-body",
      "card-spouses",
      "card-children",
    ]);
  });

  test("本人卡不再带排行徽章；排行只出现在父卡的子女栏", async () => {
    boot(fixture());
    await waitBoot();

    const wensheng = unitOf("文昇");    expect(wensheng.querySelector(".badge-rank")).toBeNull();
    expect(wensheng.querySelector(".badge")).toBeNull();
    expect(wensheng.querySelector(".person-life")?.textContent).toBe("宣德三年");

    // 排行在父卡子女栏里出现（光祖 的子女栏带「长子 / 次子」前缀）
    const children = [...unitOf("光祖").querySelectorAll(".card-children .child-item")];
    expect(children.map((el) => el.querySelector(".child-name")?.textContent)).toEqual(["文昇", "文起"]);
    expect(children.map((el) => el.querySelector(".child-rank")?.textContent)).toEqual(["长子", "次子"]);

    const css = readFileSync(join(import.meta.dir, "../../assets/css/generation.css"), "utf8");
    // 卡片不再有备注摘要 / 头像两套样式
    expect(css).not.toContain("-webkit-line-clamp");
    expect(css).not.toContain(".person-note");
    expect(css).not.toContain(".person-avatar");
    expect(css).not.toContain(".badge-rank");
  });

  test("「嗣」徽章只看关系，不看字；外嫁女儿标「适」", async () => {
    boot(fixture());
    await waitBoot();

    expect(unitOf("守荣").querySelector(".badge-adopted")?.textContent).toBe("嗣");
    expect(unitOf("文起").querySelector(".badge-adopted")).toBeNull();
    // 夹具里淑贞没有 married_to；补一条外嫁数据后徽章才出现
    expect(unitOf("淑贞").querySelector(".badge-married-out")).toBeNull();
  });

  test("外嫁徽章由 married_to 驱动", async () => {
    const data = fixture();
    (data.generations[2]!.persons.find((p) => p.id === "3-shuzhen") as Record<string, unknown>).married_to =
      "毛门王守义";
    (data.allPersons.find((p) => p.id === "3-shuzhen") as Record<string, unknown>).married_to = "毛门王守义";
    boot(data);
    await waitBoot();
    expect(unitOf("淑贞").querySelector(".badge-married-out")?.textContent).toBe("适 毛门王守义");
  });

  test("子女栏：每个子女带排行前缀，按排行排，嗣子额外标注", async () => {
    boot(fixture());
    await waitBoot();

    const wensheng = unitOf("文昇");
    const items = [...wensheng.querySelectorAll(".card-children .child-item")];
    expect(items.map((el) => el.querySelector(".child-name")?.textContent)).toEqual(["守贵", "守荣", "淑贞"]);
    expect(items.map((el) => el.querySelector(".child-rank")?.textContent)).toEqual(["长子", "次子", "长女"]);
    expect(wensheng.querySelector(".card-children-label")?.textContent).toBe("子女");
    expect(wensheng.querySelector(".card-children")?.textContent).toContain("长子");

    // 嗣子：在嗣父文起的子女栏里标注「嗣」（亲生父亲那边不标）
    const adopted = [...unitOf("文起").querySelectorAll(".card-children .child-item")];
    expect(adopted.map((el) => el.querySelector(".child-name")?.textContent)).toEqual(["守荣"]);
    expect(adopted[0]!.querySelector(".child-adopted")?.textContent).toBe("嗣");
    expect(items[1]!.querySelector(".child-adopted")).toBeNull();

    // 没有 birth_order_text 的人，子女栏只写姓名
    expect(unitOf("淑贞").querySelector(".card-children")).toBeNull();
  });

  test("没有排行文本的子女只显示姓名，不硬凑排行", async () => {
    const data = fixture();
    for (const target of [data.generations[2]!.persons, data.allPersons]) {
      for (const person of target as Record<string, unknown>[]) {
        if (person.id === "3-shougui") {
          delete person.birth_order_text;
          delete person.birth_order;
        }
      }
    }
    boot(data);
    await waitBoot();

    const items = [...unitOf("文昇").querySelectorAll(".card-children .child-item")];
    const byName = (name: string) => items.find((el) => el.querySelector(".child-name")?.textContent === name)!;
    // 没排行的坠到末尾（按排行兜底排序），但只写姓名、不硬凑「长子」
    expect(items.map((el) => el.querySelector(".child-name")?.textContent)).toEqual(["守荣", "淑贞", "守贵"]);
    expect(byName("守贵").querySelector(".child-rank")).toBeNull();
    expect(byName("守荣").querySelector(".child-rank")?.textContent).toBe("次子");
  });

  test("搜索按姓名过滤，并隐藏空分组与空世代", async () => {
    boot(fixture());
    await waitBoot();

    const input = window.document.getElementById("search-input") as HTMLInputElement;
    input.value = "守荣";
    input.dispatchEvent(new window.Event("input", { bubbles: true }));

    const visible = units().filter((el) => (el as HTMLElement).style.display !== "none");
    expect(visible.map((el) => el.querySelector(".person-name")?.textContent)).toEqual(["守荣"]);
    const sections = [...window.document.querySelectorAll("#gen-main-container .gen-section")] as HTMLElement[];
    expect(sections[0]!.style.display).toBe("none");
    expect(sections[2]!.style.display).toBe("");
  });
});
