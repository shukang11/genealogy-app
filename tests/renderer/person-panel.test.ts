import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { mount, PanelShellError, type RawGraph } from "../../src/renderer/person-panel";
// 运行时是 happy-dom 的节点 / 事件类，类型也用同一套（见 dom-types.ts）。
import type {
  Element,
  Event,
  HTMLElement,
  HTMLButtonElement,
  HTMLImageElement,
  KeyboardEvent,
  MouseEvent,
  ParentNode,
} from "./dom-types";

const SHELL = `
  <div class="panel-header">
    <h3 id="panel-name">详情</h3>
    <button id="panel-close" type="button" aria-label="关闭">×</button>
  </div>
  <div class="panel-body">
    <div id="detail-grid"></div>
    <div id="relations-container"></div>
  </div>
`;

let dom: Window;

function install(window: Window): void {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
  });
}

function click(target: Element): void {
  target.dispatchEvent(new dom.MouseEvent("click", { bubbles: true, cancelable: true }));
}

function key(name: string): void {
  dom.document.dispatchEvent(new dom.KeyboardEvent("keydown", { key: name, bubbles: true }));
}

async function settle(): Promise<void> {
  await Promise.resolve();
}

function family(): RawGraph {
  return {
    persons: [
      {
        id: "gen01_shourong_001",
        name: "守荣",
        gender: "male",
        courtesy_name: "继先",
        birth_year: 1600,
        death_year: 1670,
        birth_order_text: "始祖",
        generation: 1,
      },
      { id: "gen01_wang_001", name: "王氏", gender: "female", birth_year: 1605 },
      { id: "gen02_wenqi_001", name: "文起", gender: "male", birth_order: 2, birth_order_text: "次子" },
      { id: "gen02_wenmo_001", name: "文末", gender: "male", birth_order: 0, birth_order_text: "   " },
      {
        id: "gen02_wensheng_001",
        name: "文昇",
        gender: "male",
        birth_order: 1,
        birth_order_text: "长子",
        birth_year: 1630,
      },
    ],
    relationships: [
      { type: "spouse", person1: "gen01_shourong_001", person2: "gen01_wang_001" },
      { type: "parent_child", parent: "gen01_shourong_001", child: "gen02_wenqi_001" },
      { type: "parent_child", parent: "gen01_shourong_001", child: "gen02_wenmo_001" },
      { type: "parent_child", parent: "gen01_shourong_001", child: "gen02_wensheng_001" },
      {
        type: "adoption_out",
        biological_parent: "gen01_shourong_001",
        adoptive_parent: "gen01_wang_001",
        adoptive_child: "gen02_wensheng_001",
      },
    ],
  };
}

function mountPanel(graph: RawGraph = family()) {
  const panel = dom.document.createElement("div");
  panel.id = "detail-panel";
  panel.innerHTML = SHELL;
  dom.document.body.appendChild(panel);
  const controller = mount({ panel: asHostPanel(panel), readGraph: () => graph });
  return { panel, controller, graph };
}

/**
 * 把 happy-dom 的元素桥到 `src/` 认的 `lib.dom` 类型上。
 *
 * `mount()` 的 `PanelHost.panel` 声明的是全局 `HTMLElement`（源码不引 happy-dom），而这里
 * 拿到的是 happy-dom 的节点：运行时就是同一个对象，只差类型结构（happy-dom 无布局属性）。
 * 断言收在这一个函数里，免得每个 `mount()` 调用点各写一次。
 */
function asHostPanel(panel: HTMLElement): Parameters<typeof mount>[0]["panel"] {
  return panel as unknown as Parameters<typeof mount>[0]["panel"];
}

function section(panel: ParentNode, title: string): HTMLElement {
  const heading = [...panel.querySelectorAll("h4")].find((node) => node.textContent === title);
  const block = heading?.parentElement;
  if (!(block instanceof dom.HTMLElement)) throw new Error(`missing section ${title}`);
  return block;
}

function buttons(block: ParentNode): HTMLButtonElement[] {
  return [...block.querySelectorAll("button.kin-row")] as HTMLButtonElement[];
}

function nameOf(button: Element): string {
  return button.querySelector(".kin-name")?.textContent ?? "";
}

describe("person panel", () => {
  beforeEach(() => {
    dom = new Window();
    install(dom);
  });

  afterEach(async () => {
    await dom.happyDOM.abort();
  });

  test("shows a child's birth_order_text in a button prefix before the name", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");

    const child = buttons(section(panel, "子女")).find((button) => nameOf(button) === "文昇");
    expect(child).toBeTruthy();
    expect(child?.tagName).toBe("BUTTON");
    expect(child?.getAttribute("type")).toBe("button");
    expect(child?.hasAttribute("href")).toBe(false);
    expect(child?.querySelector(".kin-prefix")?.textContent).toBe("长子");
    expect(child?.querySelector(".kin-prefix")?.getAttribute("data-prefix")).toBe("rank");
    expect(child!.innerHTML.indexOf("kin-prefix")).toBeLessThan(child!.innerHTML.indexOf("kin-name"));
  });

  test("sorts children by birth_order rather than input order", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    expect(buttons(section(panel, "子女")).map(nameOf)).toEqual(["文末", "文昇", "文起"]);
  });

  test("a blank birth_order_text is an empty mark, and a parent row has no prefix", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");

    const blank = buttons(section(panel, "子女")).find((button) => nameOf(button) === "文末");
    const mark = blank?.querySelector(".kin-prefix");
    expect(mark?.getAttribute("data-prefix")).toBe("mark");
    expect(mark?.textContent).toBe("");
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(blank?.textContent).not.toContain("长子");

    const spouse = buttons(section(panel, "配偶"))[0];
    expect(nameOf(spouse!)).toBe("王氏");
    expect(spouse?.querySelector(".kin-prefix")).toBeNull();

    controller.open("gen02_wensheng_001");
    const parent = buttons(section(panel, "父母"))[0];
    expect(nameOf(parent!)).toBe("守荣");
    expect(parent?.querySelector(".kin-prefix")).toBeNull();
    expect(buttons(section(panel, "兄弟姐妹")).map(nameOf)).toEqual(["文起", "文末"]);
    for (const sibling of buttons(section(panel, "兄弟姐妹"))) {
      expect(sibling.querySelector(".kin-prefix")).toBeNull();
    }
  });

  test("clicking a child button shows that child", async () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    await settle();
    const child = buttons(section(panel, "子女")).find((button) => nameOf(button) === "文昇");
    click(child!.querySelector(".kin-name")!);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("文昇");
  });

  test("clicking the close button removes open and leaves the card", async () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    await settle();
    click(panel.querySelector("#panel-close")!);
    expect(panel.classList.contains("open")).toBe(false);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });

  test("模态语义：aria-modal、aria-hidden 与 panel-open 标记随开合变化", async () => {
    const { panel, controller } = mountPanel();
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.getAttribute("aria-modal")).toBe("true");

    controller.open("gen01_shourong_001");
    expect(panel.getAttribute("aria-hidden")).toBe("false");
    expect(dom.document.body.classList.contains("panel-open")).toBe(true);

    await settle();
    key("Escape");
    expect(panel.classList.contains("open")).toBe(false);
    expect(panel.getAttribute("aria-hidden")).toBe("true");
    expect(dom.document.body.classList.contains("panel-open")).toBe(false);
  });

  test("关闭后焦点归还触发元素", async () => {
    const { panel, controller } = mountPanel();
    const trigger = dom.document.createElement("button");
    trigger.textContent = "打开";
    dom.document.body.appendChild(trigger);
    trigger.focus();

    controller.open("gen01_shourong_001");
    expect(dom.document.activeElement === panel.querySelector("#panel-name")).toBe(true);

    controller.close();
    expect(dom.document.activeElement === trigger).toBe(true);
  });

  test("an unknown id leaves the open card alone", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    controller.open("missing");
    expect(panel.classList.contains("open")).toBe(true);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });

  test("opening the same person again keeps focus on a kin button and the scroll position", () => {
    const graph = family();
    const { panel, controller } = mountPanel(graph);
    controller.open("gen01_shourong_001");
    const button = buttons(section(panel, "子女")).find((row) => nameOf(row) === "文昇")!;
    button.focus();
    const body = panel.querySelector(".panel-body") as HTMLElement;
    body.scrollTop = 48;

    const father = (graph.persons as Array<{ id: string; courtesy_name?: string }>).find(
      (person) => person.id === "gen01_shourong_001",
    )!;
    father.courtesy_name = "新字";
    controller.open("gen01_shourong_001");

    expect(dom.document.activeElement).toBe(button);
    expect(body.scrollTop).toBe(48);
    expect(panel.querySelector("#detail-grid")?.textContent).toContain("新字");
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });

  test("opening a different person focuses the name and scrolls the body to the top", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    const body = panel.querySelector(".panel-body") as HTMLElement;
    body.scrollTop = 48;
    controller.open("gen02_wensheng_001");
    expect(dom.document.activeElement === panel.querySelector("#panel-name")).toBe(true);
    expect(body.scrollTop).toBe(0);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("文昇");
  });

  test("draws life dates, gender, and rank without the id or a repeated name row", () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    const grid = panel.querySelector("#detail-grid");
    expect(grid?.textContent).toContain("继先");
    expect(grid?.textContent).toContain("男");
    expect(grid?.textContent).toContain("1600 - 1670");
    expect(grid?.querySelector(".tag")?.textContent).toBe("始祖");
    expect(grid?.textContent).toContain("第1世");
    expect(grid?.textContent).not.toContain("姓名");
    expect(panel.textContent).not.toContain("gen01_shourong_001");
    expect(panel.textContent).not.toContain("出嗣");

    controller.open("gen02_wensheng_001");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain(`1630 - \u2014`);
    controller.open("gen01_wang_001");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain("女");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain(`1605 - \u2014`);
  });

  test("escapes names, facts, and rank text", async () => {
    const graph: RawGraph = {
      persons: [
        { id: `a"b`, name: `A & B <C> "D'E`, gender: "male", birth_order_text: "长<子" },
        { id: "child", name: "子", gender: "female", birth_order_text: `次"女` },
      ],
      relationships: [{ type: "parent_child", parent: `a"b`, child: "child" }],
    };
    const { panel, controller } = mountPanel(graph);
    controller.open("child");
    const parent = buttons(section(panel, "父母"))[0]!;
    const parentName = parent.querySelector(".kin-name");
    expect(parentName?.textContent).toBe(`A & B <C> "D'E`);
    expect(parentName?.childElementCount).toBe(0);
    expect(parent.innerHTML).toContain("&amp;");
    expect(parent.innerHTML).toContain("&lt;");
    expect(parent.innerHTML).toContain("&gt;");
    expect(parent.getAttribute("data-person-id")).toBe(`a"b`);
    expect(parent.outerHTML).toContain("&quot;");

    await settle();
    click(parent);
    expect(panel.querySelector("#panel-name")?.textContent).toBe(`A & B <C> "D'E`);
    expect(panel.querySelector("#detail-grid .tag")?.textContent).toBe("长<子");
    expect(panel.querySelector("#detail-grid .tag")?.innerHTML).toContain("&lt;");
    const child = buttons(section(panel, "子女"))[0]!;
    expect(child.querySelector(".kin-prefix")?.textContent).toBe(`次"女`);
    expect(child.querySelector(".kin-prefix")?.childElementCount).toBe(0);
  });

  test("clicks outside the drawer close it (desktop outside-click exit)", async () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    await settle();
    const zoom = dom.document.createElement("button");
    zoom.textContent = "放大";
    dom.document.body.appendChild(zoom);
    click(zoom);
    expect(panel.classList.contains("open")).toBe(false);
    // 关闭后内部点击不会把抽屉重新打开
    click(panel.querySelector("#panel-name")!);
    expect(panel.classList.contains("open")).toBe(false);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });

  test("an empty kin list says there are no registered relations", () => {
    const { panel, controller } = mountPanel({
      persons: [{ id: "solo", name: "独", gender: "male" }],
      relationships: [],
    });
    controller.open("solo");
    expect(panel.textContent).toContain("暂无已登记的关系");
    expect(panel.querySelector("h4")).toBeNull();
  });

  test("a second mount returns the same controller and does not add another listener", () => {
    const panel = dom.document.createElement("div");
    panel.innerHTML = SHELL;
    dom.document.body.appendChild(panel);
    let clicks = 0;
    const original = dom.document.addEventListener.bind(dom.document);
    // 参数原样借用原方法的签名：happy-dom 的 listener 类型不是全局 EventListener。
    dom.document.addEventListener = ((...args: Parameters<typeof original>) => {
      if (args[0] === "click") clicks += 1;
      return original(...args);
    }) as typeof dom.document.addEventListener;

    const host = { panel: asHostPanel(panel), readGraph: () => family() };
    const first = mount(host);
    const second = mount(host);
    expect(second).toBe(first);
    expect(clicks).toBe(1);
    dom.document.addEventListener = original;
  });

  test("an incomplete shell throws and is not remembered", () => {
    const bare = dom.document.createElement("div");
    expect(() => mount({ panel: asHostPanel(bare), readGraph: () => ({}) })).toThrow(PanelShellError);
    try {
      mount({ panel: asHostPanel(bare), readGraph: () => ({}) });
    } catch (error) {
      expect(error).toBeInstanceOf(PanelShellError);
      expect((error as PanelShellError).missing).toEqual([
        "panel-name",
        "panel-close",
        "detail-grid",
        "relations-container",
      ]);
    }

    bare.innerHTML = SHELL;
    const controller = mount({
      panel: asHostPanel(bare),
      readGraph: () => ({ persons: [{ id: "a", name: "甲", gender: "male" }] }),
    });
    controller.open("a");
    expect(bare.querySelector("#panel-name")?.textContent).toBe("甲");
    expect(bare.getAttribute("role")).toBe("dialog");
    expect(bare.getAttribute("aria-labelledby")).toBe("panel-name");
  });

  test("a kin button with an empty id does not change the card", async () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    await settle();
    const fake = dom.document.createElement("button");
    fake.className = "kin-row";
    fake.setAttribute("data-person-id", "");
    panel.querySelector("#relations-container")!.appendChild(fake);
    click(fake);
    expect(panel.classList.contains("open")).toBe(true);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });
});

test("checked-in person-panel.js matches an unminified browser build", async () => {
  const root = join(import.meta.dir, "../..");
  const dir = mkdtempSync(join(tmpdir(), "person-panel-"));
  const outfile = join(dir, "person-panel.js");
  const entry = join(root, "src/renderer/person-panel.ts");
  // 唯一副本：仓库根 assets/ 是导出站静态资产的单一真源。
  const shipped = join(root, "assets/js/person-panel.js");
  try {
    const proc = Bun.spawn({
      cmd: [
        process.execPath,
        "build",
        "--target=browser",
        "--format=iife",
        `--outfile=${outfile}`,
        entry,
      ],
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(code, `${stdout}\n${stderr}`).toBe(0);
    const built = readFileSync(outfile, "utf8");
    expect(readFileSync(shipped, "utf8"), `${shipped} 与 TS 源码重建结果不一致，重新 bun build 后再提交`).toBe(built);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ── 补齐字段：生卒原话、生平、照片、出嗣、外嫁、世名字辈 ── */

/** 五人夹具：p1 文本生卒 + 生平 + 照片；p2 只有数字年份且世代靠元数据；p3/p4 外嫁；p5 多图。 */
function richGraph(): RawGraph {
  return {
    persons: [
      {
        id: "p1",
        name: "德昌",
        gender: "male",
        generation: 1,
        birth_text: "明永乐年间",
        death_text: "明成化年间",
        birth_year: 1403,
        death_year: 1487,
        story: "行三\n迁居徽州",
        photos: ["photos/p1.jpg"],
      },
      { id: "p2", name: "德明", gender: "male", birth_year: 1430, courtesy_name: "守正" },
      { id: "p3", name: "德秀", gender: "female", married_to: "程门" },
      { id: "p4", name: "德芳", gender: "female", married_to: "汪氏" },
      { id: "p5", name: "德远", gender: "male", photos: ["photos/p5-a.jpg", "photos/p5-b.jpg"] },
    ],
    relationships: [
      { type: "parent_child", parent: "p1", child: "p2" },
      { type: "adoption_out", biological_parent: "p1", adoptive_parent: "p2", adoptive_child: "p3" },
    ],
    generations: [
      { number: 1, name: "始祖", char: "光", persons: [{ id: "p1" }] },
      { number: 2, name: "第2世", char: "德", persons: [{ id: "p2" }, { id: "p3" }] },
    ],
  };
}

describe("person panel · 补齐漏显字段", () => {
  beforeEach(() => {
    dom = new Window();
    install(dom);
  });

  afterEach(async () => {
    await dom.happyDOM.abort();
  });

  test("生卒优先展示谱面文本，该侧缺文本才回退数字年份", () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p1");
    const text = panel.querySelector("#detail-grid")?.textContent ?? "";
    expect(text).toContain("明永乐年间 - 明成化年间");
    expect(text).not.toContain("1403");

    controller.open("p2");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain(`1430 - \u2014`);
  });

  test("生平 / 备注独立成块并保留换行，无内容时不渲染", () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p1");
    const story = panel.querySelector(".panel-story") as HTMLElement;
    expect(story.hidden).toBe(false);
    expect(story.querySelector("h4")?.textContent).toBe("生平");
    expect(story.querySelector(".story-text")?.textContent).toBe("行三\n迁居徽州");
    // 区块在基本信息之后、关系之前，不挤进 facts 网格。
    expect(story.previousElementSibling === panel.querySelector("#detail-grid")).toBe(true);
    expect(story.nextElementSibling === panel.querySelector("#relations-container")).toBe(true);

    controller.open("p2");
    expect((panel.querySelector(".panel-story") as HTMLElement).hidden).toBe(true);
    expect(panel.textContent).not.toContain("迁居徽州");
  });

  test("照片在抽屉内容顶部展示，加载失败隐藏，无照片不占位", () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p1");
    const block = panel.querySelector(".person-photos") as HTMLElement;
    const body = panel.querySelector(".panel-body") as HTMLElement;
    expect(block.hidden).toBe(false);
    expect(body.firstElementChild).toBe(block);
    const img = block.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("photos/p1.jpg");
    expect(img.getAttribute("alt")).toBe("德昌 照片");

    img.dispatchEvent(new dom.Event("error"));
    expect(img.hidden).toBe(true);
    expect(block.hidden).toBe(true);

    controller.open("p2");
    expect((panel.querySelector(".person-photos") as HTMLElement).hidden).toBe(true);
    expect(panel.querySelector(".person-photos img")).toBeNull();

    controller.open("p5");
    const many = panel.querySelectorAll(".person-photos img");
    expect(many.length).toBe(2);
    expect(many[1]!.getAttribute("alt")).toBe("德远 照片 2");
  });

  test("嗣父 / 嗣子都是可点击跳转的关系行", async () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p3");
    const adoptiveParents = buttons(section(panel, "嗣父"));
    expect(adoptiveParents.map(nameOf)).toEqual(["德明"]);
    expect(adoptiveParents[0]!.getAttribute("data-person-id")).toBe("p2");

    await settle();
    click(adoptiveParents[0]!);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("德明");

    const adoptiveChildren = buttons(section(panel, "嗣子"));
    expect(adoptiveChildren.map(nameOf)).toEqual(["德秀"]);

    await settle();
    click(adoptiveChildren[0]!);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("德秀");
    // 出嗣是独立关系，不会混进「父母 / 子女」两栏。
    const titles = [...panel.querySelectorAll("h4")].map((node) => node.textContent);
    expect(titles).not.toContain("父母");
    expect(titles).not.toContain("子女");
  });

  test("外嫁去向进基本信息，去掉开头重复的「适」", () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p3");
    const grid = panel.querySelector("#detail-grid") as HTMLElement;
    expect(grid.textContent).toContain("外嫁");
    expect(grid.textContent).toContain("程门");
    expect(grid.textContent).not.toContain("适 适");

    controller.open("p4");
    expect((panel.querySelector("#detail-grid") as HTMLElement).textContent).toContain("适 汪氏");

    controller.open("p2");
    expect((panel.querySelector("#detail-grid") as HTMLElement).textContent).not.toContain("外嫁");
  });

  test("世次补世名与字辈，未提供 generations 时回退第N世", () => {
    const { panel, controller } = mountPanel(richGraph());

    controller.open("p1");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain("第1世 · 始祖 · 光字辈");

    // p2 自身没有 generation 字段，靠 generations[].persons 的成员表补上。
    controller.open("p2");
    expect(panel.querySelector("#detail-grid")?.textContent).toContain("第2世 · 德字辈");

    const plain = mountPanel({ persons: [{ id: "x", name: "独", gender: "male", generation: 3 }], relationships: [] });
    plain.controller.open("x");
    const text = plain.panel.querySelector("#detail-grid")?.textContent ?? "";
    expect(text).toContain("第3世");
    expect(text).not.toContain("字辈");
  });
});

describe("detail-panel.css 动效契约", () => {
  const css = readFileSync(join(import.meta.dir, "../../assets/css/detail-panel.css"), "utf8");
  const base = css.match(/#detail-panel\s*\{([^}]*)\}/)?.[1] ?? "";
  const open = css.match(/#detail-panel\.open\s*\{([^}]*)\}/)?.[1] ?? "";
  const reduced = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  test("从右侧顺滑滑入：transform 260ms 减速曲线 + opacity 200ms ease + 阴影过渡", () => {
    expect(base).toContain("transform 260ms cubic-bezier(0.22, 1, 0.36, 1)");
    expect(base).toContain("opacity 200ms ease");
    expect(base).toContain("box-shadow 260ms");
    expect(base).toContain("transform: translateX(100%)");
    expect(open).toContain("transform: translateX(0)");
  });

  test("关闭用 visibility + pointer-events 收尾，不靠 display: none 硬切", () => {
    expect(base).toContain("visibility: hidden");
    expect(base).toContain("pointer-events: none");
    expect(base).not.toContain("display: none");
    expect(open).toContain("visibility: visible");
    expect(open).toContain("pointer-events: auto");
  });

  test("已打开时换人只淡内容，不动抽屉", () => {
    expect(css).toContain("#detail-panel.is-swapping .panel-body");
    expect(css).toContain("transition: opacity 180ms ease");
    // 换人时内容先瞬间隐掉、下一帧再淡入，抽屉本身不重播滑入。
    expect(css).toMatch(/\.is-swapping \.panel-body \{[^}]*opacity: 0/);
  });

  test("尊重 prefers-reduced-motion: reduce", () => {
    expect(reduced).toContain("#detail-panel");
    expect(reduced).toContain("transition: none");
    expect(reduced).toContain("is-swapping");
  });

  test("生平保留换行，照片有圆角与隐藏态", () => {
    expect(css).toContain("white-space: pre-wrap");
    expect(css).toMatch(/\.person-photo\s*\{[^}]*border-radius/);
    expect(css).toContain(".person-photos[hidden]");
    expect(css).toContain(".panel-story[hidden]");
  });

  test("桌面抽屉让开书眉（顶部贴顶栏底边，高度只吃剩余可视区）", () => {
    expect(base).toContain("top: var(--sa-topbar-h");
    expect(base).toContain("height: calc(100% - var(--sa-topbar-h");
    // 抽屉层级低于书眉：打开时搜索 / 缩放 / 密度都能继续点。
    expect(base).toContain("z-index: var(--sa-z-drawer)");
  });

  test("手机改为底部 Action Sheet：顶部拖拽条、78dvh 上限、遮罩与安全区", () => {
    expect(css).toContain(".panel-scrim");
    expect(css).toContain(".panel-scrim.is-visible");
    expect(css).toMatch(/@media \(max-width: 820px\)/);
    expect(css).toContain("max-height: 78dvh");
    expect(css).toContain("var(--sa-radius-sheet)");
    expect(css).toContain("#detail-panel .panel-handle");
    expect(css).toMatch(/#detail-panel\.open \{[^}]*transform: translateX\(0\)/);
    expect(css).toContain("env(safe-area-inset-bottom)");
  });

  test("抽屉正文与关系行补齐样式的类名都在（kin-name / detail-empty）", () => {
    expect(css).toContain("#detail-panel .kin-name");
    expect(css).toContain("#detail-panel .detail-empty");
  });
});

/* ── 女儿婚配附注：外嫁去向 / 族内已婚 / 不加副标 ── */

/** 一个父亲 + 五个子女：外嫁女、族内已婚女（单配 / 双配）、未婚女、有配偶的儿子。 */
function marriageGraph(): RawGraph {
  return {
    persons: [
      { id: "father", name: "本族父", gender: "male" },
      { id: "out1", name: "外嫁长女", gender: "female", birth_order: 0, birth_order_text: "长女", married_to: "适適 程门" },
      { id: "in1", name: "族内次女", gender: "女", birth_order: 1, birth_order_text: "次女" },
      { id: "husband1", name: "王生", gender: "male" },
      { id: "in2", name: "再配三女", gender: "female", birth_order: 2, birth_order_text: "三女" },
      { id: "husband2", name: "李生", gender: "male" },
      { id: "husband3", name: "赵生", gender: "male" },
      { id: "single", name: "未嫁四女", gender: "female", birth_order: 3, birth_order_text: "四女" },
      { id: "son", name: "长子", gender: "male", birth_order: 4, birth_order_text: "长子" },
      { id: "sonwife", name: "儿妇", gender: "female", married_to: "某门" },
    ],
    relationships: [
      { type: "parent_child", parent: "father", child: "out1" },
      { type: "parent_child", parent: "father", child: "in1" },
      { type: "parent_child", parent: "father", child: "in2" },
      { type: "parent_child", parent: "father", child: "single" },
      { type: "parent_child", parent: "father", child: "son" },
      { type: "spouse", person1: "in1", person2: "husband1" },
      { type: "spouse", person1: "in2", person2: "husband2" },
      { type: "spouse", person1: "in2", person2: "husband3" },
      { type: "spouse", person1: "son", person2: "sonwife" },
    ],
  };
}

/** 按姓名取「子女」行。 */
function childRow(panel: HTMLElement, name: string): HTMLButtonElement {
  const row = buttons(section(panel, "子女")).find((button) => nameOf(button) === name);
  if (!row) throw new Error(`missing child row ${name}`);
  return row;
}

describe("person panel · 女儿婚配附注", () => {
  beforeEach(() => {
    dom = new Window();
    install(dom);
  });

  afterEach(async () => {
    await dom.happyDOM.abort();
  });

  test("外嫁女儿在姓名后附「· 适 X」，并吃掉原文开头重复的「适 / 適」", () => {
    const { panel, controller } = mountPanel(marriageGraph());
    controller.open("father");

    const row = childRow(panel, "外嫁长女");
    const note = row.querySelector(".kin-note");
    expect(note).toBeTruthy();
    expect(note?.textContent).toBe("· 适 程门");
    expect(row.textContent).not.toContain("适 适");
    // 副标是姓名的兄弟节点，姓名节点仍然只放姓名。
    expect(row.querySelector(".kin-name")?.textContent).toBe("外嫁长女");
    expect(row.innerHTML.indexOf("kin-name")).toBeLessThan(row.innerHTML.indexOf("kin-note"));
  });

  test("无外嫁去向但有配偶的女儿附「· 已婚（配 X）」，多配用顿号拼接", () => {
    const { panel, controller } = mountPanel(marriageGraph());
    controller.open("father");

    expect(childRow(panel, "族内次女").querySelector(".kin-note")?.textContent).toBe("· 已婚（配 王生）");
    expect(childRow(panel, "再配三女").querySelector(".kin-note")?.textContent).toBe("· 已婚（配 李生、赵生）");
  });

  test("无婚配记录的女儿保持原样，男性子女不误加副标", () => {
    const { panel, controller } = mountPanel(marriageGraph());
    controller.open("father");

    const single = childRow(panel, "未嫁四女");
    expect(single.querySelector(".kin-note")).toBeNull();
    expect(single.textContent).not.toContain("适");
    expect(single.textContent).not.toContain("已婚");

    // 儿子有 spouse 边，但这条副标只讲女儿，不加。
    const son = childRow(panel, "长子");
    expect(son.querySelector(".kin-note")).toBeNull();
    expect(son.textContent).not.toContain("已婚");
  });

  test("点击带副标的女儿仍跳转到她的详情", async () => {
    const { panel, controller } = mountPanel(marriageGraph());
    controller.open("father");
    await settle();

    const row = childRow(panel, "外嫁长女");
    click(row.querySelector(".kin-note")!);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("外嫁长女");
    // 女儿详情自己没有「子女」栏，也就没有残留副标。
    expect(panel.querySelector("#relations-container .kin-note")).toBeNull();
  });

  test("副标文本按 HTML 转义", () => {
    const { panel, controller } = mountPanel({
      persons: [
        { id: "p", name: "父", gender: "male" },
        { id: "c", name: "女", gender: "female", married_to: "李<门>" },
      ],
      relationships: [{ type: "parent_child", parent: "p", child: "c" }],
    });
    controller.open("p");

    const note = childRow(panel, "女").querySelector(".kin-note");
    expect(note?.textContent).toBe("· 适 李<门>");
    expect(note?.innerHTML).toContain("&lt;");
    expect(note?.childElementCount).toBe(0);
  });

  test("副标用弱色小字，只用 tokens.css 里声明过的变量", () => {
    const css = readFileSync(join(import.meta.dir, "../../assets/css/detail-panel.css"), "utf8");
    const tokens = readFileSync(join(import.meta.dir, "../../assets/css/tokens.css"), "utf8");
    const rule = css.match(/#detail-panel \.kin-note\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("color: var(--sa-text-muted)");
    // 次级信息字号下限 0.75rem：12px 以下不再承载信息。
    expect(rule).toContain("font-size: var(--sa-text-sm)");
    for (const m of rule.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
      expect(tokens).toContain(`${m[1]}:`);
    }
  });
});
