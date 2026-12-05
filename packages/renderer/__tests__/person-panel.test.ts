import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { mount, PanelShellError, type RawGraph } from "../src/person-panel";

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
  const controller = mount({ panel, readGraph: () => graph });
  return { panel, controller, graph };
}

function section(panel: ParentNode, title: string): HTMLElement {
  const heading = [...panel.querySelectorAll("h4")].find((node) => node.textContent === title);
  const block = heading?.parentElement;
  if (!(block instanceof HTMLElement)) throw new Error(`missing section ${title}`);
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
    expect(dom.document.activeElement).toBe(panel.querySelector("#panel-name"));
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

  test("clicks outside the drawer and the tree do nothing", async () => {
    const { panel, controller } = mountPanel();
    controller.open("gen01_shourong_001");
    await settle();
    const zoom = dom.document.createElement("button");
    zoom.textContent = "放大";
    dom.document.body.appendChild(zoom);
    click(zoom);
    click(panel.querySelector("#panel-name")!);
    expect(panel.classList.contains("open")).toBe(true);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");
  });

  test("a tree svg closes the drawer, but the click that opened it does not", async () => {
    const { panel, controller } = mountPanel();
    const tree = dom.document.createElement("div");
    tree.id = "tree-container";
    tree.innerHTML = "<svg id='tree-svg'><g id='node'></g></svg>";
    dom.document.body.appendChild(tree);

    controller.open("gen01_shourong_001");
    await settle();
    click(tree.querySelector("#tree-svg")!);
    expect(panel.classList.contains("open")).toBe(false);

    const node = tree.querySelector("#node")!;
    node.addEventListener("click", () => controller.open("gen01_shourong_001"));
    click(node);
    expect(panel.classList.contains("open")).toBe(true);
    expect(panel.querySelector("#panel-name")?.textContent).toBe("守荣");

    await settle();
    click(tree.querySelector("#tree-svg")!);
    expect(panel.classList.contains("open")).toBe(false);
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
    dom.document.addEventListener = ((type: string, listener: EventListener, options?: boolean | AddEventListenerOptions) => {
      if (type === "click") clicks += 1;
      return original(type, listener, options);
    }) as typeof dom.document.addEventListener;

    const host = { panel, readGraph: () => family() };
    const first = mount(host);
    const second = mount(host);
    expect(second).toBe(first);
    expect(clicks).toBe(1);
    dom.document.addEventListener = original;
  });

  test("an incomplete shell throws and is not remembered", () => {
    const bare = dom.document.createElement("div");
    expect(() => mount({ panel: bare, readGraph: () => ({}) })).toThrow(PanelShellError);
    try {
      mount({ panel: bare, readGraph: () => ({}) });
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
      panel: bare,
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
  const root = join(import.meta.dir, "../../..");
  const dir = mkdtempSync(join(tmpdir(), "person-panel-"));
  const outfile = join(dir, "person-panel.js");
  const entry = join(root, "packages/renderer/src/person-panel.ts");
  // 两份副本：导出站发出的那份，以及原型 standalone 打开用的那份。
  const shipped = [
    join(root, "packages/renderer/assets/js/person-panel.js"),
    join(root, "prototypes/shared/assets/js/person-panel.js"),
  ];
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
    for (const path of shipped) {
      expect(readFileSync(path, "utf8"), `${path} 与 TS 源码重建结果不一致，重新 bun build 后再提交`).toBe(built);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
