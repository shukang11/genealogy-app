import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

/**
 * 世代视图的排布规则（跑真实的 app.js，不重写逻辑）。
 *
 * 规则：**娶入的配氏不占独立一格**，她的信息跟在丈夫的卡片里；
 * 同一世先按父辈分组，组内按排行。旧行为把配氏当「无父的人」排在该世最前面，
 * 于是出现「魏氏、陈氏 在 文昇、文起 前面」这种读不出来的顺序。
 */

const APP_JS = readFileSync(join(import.meta.dir, "../assets/js/app.js"), "utf8");

const SHELL = `
  <main class="main" data-state="loading"></main>
  <div id="gen-main-container"></div>
  <div id="detail-panel">
    <div class="panel-header"><h3 id="panel-name">详情</h3>
      <button id="panel-close" type="button" aria-label="关闭">×</button></div>
    <div class="panel-body"><div id="detail-grid"></div><div id="relations-container"></div></div>
  </div>
`;

let window: Window;

function boot(familyData: unknown, templateName: "generation" | "modern"): void {
  window = new Window({ url: "http://localhost/" });
  window.document.body.innerHTML = SHELL;
  (window as unknown as Record<string, unknown>).familyData = familyData;
  (window as unknown as Record<string, unknown>).templateName = templateName;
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

/** 两世夹具：配氏在数组里排在她丈夫之前（转录落盘的真实次序）。 */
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
      {
        number: 1,
        name: "始祖",
        persons: [person("1-wang", "王氏", "female"), person("1-guangzu", "光祖", "male")],
      },
      {
        number: 2,
        name: "第二世",
        persons: [
          person("2-wei", "魏氏", "female"),
          person("2-chen", "陈氏", "female"),
          person("2-wenqi", "文起", "male", { birth_order: 2, birth_order_text: "次子" }),
          person("2-wensheng", "文昇", "male", { birth_order: 1, birth_order_text: "长子" }),
        ],
      },
    ],
    allPersons: [
      person("1-wang", "王氏", "female"),
      person("1-guangzu", "光祖", "male"),
      person("2-wei", "魏氏", "female"),
      person("2-chen", "陈氏", "female"),
      person("2-wenqi", "文起", "male", { birth_order: 2, birth_order_text: "次子" }),
      person("2-wensheng", "文昇", "male", { birth_order: 1, birth_order_text: "长子" }),
    ],
    allRelationships: [
      { type: "spouse", person1: "1-guangzu", person2: "1-wang" },
      { type: "spouse", person1: "2-wensheng", person2: "2-wei" },
      { type: "spouse", person1: "2-wenqi", person2: "2-chen" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wensheng" },
      { type: "parent_child", parent: "1-guangzu", child: "2-wenqi" },
    ],
    totalPersons: 6,
    totalGenerations: 2,
    totalRelationships: 5,
  };
}

function units(): string[] {
  return [...window.document.querySelectorAll("#gen-main-container .family-unit")].map(
    (el) => (el.querySelector(".person-name")?.textContent ?? "").trim(),
  );
}

async function waitBoot(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 800));
}

describe("世代视图排布", () => {
  afterEach(async () => {
    await window?.happyDOM.abort();
  });

  test("配氏不占独立一格，跟在丈夫卡片里", async () => {
    boot(fixture(), "generation");
    await waitBoot();

    const names = units();
    // 每一格都是男丁；魏氏/陈氏/王氏 不作为独立格子出现
    expect(names).toEqual(["光祖", "文昇", "文起"]);

    const wensheng = [...window.document.querySelectorAll(".family-unit")].find(
      (el) => el.querySelector(".person-name")?.textContent === "文昇",
    )!;
    expect(pairOf(wensheng)).toBe("妻 魏氏");
  });

  test("同世按排行排，不按数据数组顺序", async () => {
    boot(fixture(), "generation");
    await waitBoot();
    // 数组里 文起 在 文昇 之前，显示要按长子、次子
    expect(units().slice(1)).toEqual(["文昇", "文起"]);
  });
});

function pairOf(el: Element): string {
  const label = el.querySelector(".spouse-label")?.textContent?.trim() ?? "";
  const name = el.querySelector(".spouse-name")?.textContent?.trim() ?? "";
  return `${label} ${name}`.trim();
}
