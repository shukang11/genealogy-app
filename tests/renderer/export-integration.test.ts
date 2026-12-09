/**
 * 导出集成：模板产出的 DOM + `window.familyData` 直接喂给真实的 `assets/js/app.js`。
 *
 * 这一条守的是「零回归红线」：导出页的 DOM 结构、class、id 与 JSON 形状必须仍然被
 * 既有脚本认出来。夹具覆盖多配、文本生卒、出嗣与「字 = 继先」但并未出嗣的干扰项。
 */

import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { renderGenerationTemplate } from "../../src/renderer/index";
import type { Family } from "../../src/core";
// 运行时是 happy-dom 的节点类，类型也用同一套（见 dom-types.ts）。
import type { Element } from "./dom-types";

const APP_JS = readFileSync(join(import.meta.dir, "../../assets/js/app.js"), "utf8");

/** 三世夹具：多配、文本生卒、出嗣，以及「字继先」但本人不出嗣的反例。 */
function fixture(): Family {
  return {
    name: "夹具",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-wang", name: "王氏", sex: "f" },
          { id: "1-guangzu", name: "光祖", sex: "m", born: "明永乐年间" },
        ],
        m: [["1-guangzu", "1-wang"]],
        c: { "1-guangzu": ["2-wensheng", "2-wenqi"] },
      },
      {
        n: 2,
        name: "第二世",
        p: [
          { id: "2-wei", name: "魏氏", sex: "f" },
          { id: "2-zhao", name: "赵氏", sex: "f" },
          { id: "2-chen", name: "陈氏", sex: "f" },
          { id: "2-wenqi", name: "文起", sex: "m", rank: "次子", zi: "继先" },
          { id: "2-wensheng", name: "文昇", sex: "m", rank: "长子" },
        ],
        m: [["2-wensheng", "2-wei", "2-zhao"], ["2-wenqi", "2-chen"]],
      },
      {
        n: 3,
        name: "第三世",
        p: [
          { id: "3-changshi", name: "常氏", sex: "f" },
          { id: "3-shougui", name: "守贵", sex: "m", rank: "长子" },
          { id: "3-shourong", name: "守荣", sex: "m", rank: "次子" },
        ],
        m: [["3-shougui", "3-changshi"]],
        c: { "2-wensheng": ["3-shougui", "3-shourong"] },
        a: { "2-wenqi": ["3-shourong"] },
      },
    ],
  };
}

let window: Window;

function boot(html: string): void {
  const main = html.match(/<main[\s\S]*?<\/main>/)?.[0];
  const data = html.match(/window\.familyData = ([\s\S]*?);\n    <\/script>/)?.[1];
  if (!main || !data) throw new Error("导出的 HTML 缺少 #main 或 window.familyData");

  window = new Window({ url: "http://localhost/" });
  window.document.body.innerHTML = main;
  (window as unknown as Record<string, unknown>).familyData = JSON.parse(data);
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

function unitNames(): string[] {
  return [...window.document.querySelectorAll("#gen-main-container .family-unit")].map(
    (el) => (el.querySelector(".person-name")?.textContent ?? "").trim(),
  );
}

function unitOf(name: string): Element {
  const found = [...window.document.querySelectorAll("#gen-main-container .family-unit")].find(
    (el) => el.querySelector(".person-name")?.textContent === name,
  );
  if (!found) throw new Error(`找不到 ${name} 的卡片`);
  return found;
}

async function waitBoot(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 800));
}

afterEach(async () => {
  await window?.happyDOM.abort();
});

describe("导出页与 app.js 的契约", () => {
  test("familyData 能驱动名录：配氏跟丈夫、排行决定次序", async () => {
    const html = renderGenerationTemplate(fixture());
    expect(html).not.toContain("undefined");
    expect(html).not.toContain("NaN");

    boot(html);
    await waitBoot();

    expect(unitNames()).toEqual(["光祖", "文昇", "文起", "守贵", "守荣"]);
    expect(window.document.querySelector(".main")?.getAttribute("data-state")).toBe("normal");
  });

  test("多配全部展示：文昇的配偶栏同时出现魏氏与赵氏", async () => {
    boot(renderGenerationTemplate(fixture()));
    await waitBoot();

    const wensheng = unitOf("文昇");
    const spouseNames = [...wensheng.querySelectorAll(".spouse-name")].map((el) => el.textContent?.trim());
    expect(spouseNames).toEqual(["魏氏", "赵氏"]);
    const labels = [...wensheng.querySelectorAll(".spouse-label")].map((el) => el.textContent?.trim());
    expect(labels).toEqual(["配", "配"]);
  });

  test("文本生卒原样展示", async () => {
    boot(renderGenerationTemplate(fixture()));
    await waitBoot();
    expect(unitOf("光祖").querySelector(".person-life")?.textContent).toBe("明永乐年间");
  });

  test("「嗣」徽章由出嗣关系驱动，不看字是否叫继先", async () => {
    boot(renderGenerationTemplate(fixture()));
    await waitBoot();

    expect(unitOf("守荣").querySelector(".badge-adopted")?.textContent).toBe("嗣");
    // 文起的字是「继先」，但本人没有被过继：历史硬编码不能再触发
    expect(unitOf("文起").querySelector(".badge-adopted")).toBeNull();
  });

  test("父卡子女栏带排行前缀，本人卡不再出排行徽章", async () => {
    boot(renderGenerationTemplate(fixture()));
    await waitBoot();

    const children = [...unitOf("光祖").querySelectorAll(".card-children .child-item")];
    expect(children.map((el) => el.querySelector(".child-rank")?.textContent)).toEqual(["长子", "次子"]);
    expect(children.map((el) => el.querySelector(".child-name")?.textContent)).toEqual(["文昇", "文起"]);

    // 本人卡标题行只剩姓名 / 字 / 特殊标记，排行不重复
    expect(unitOf("文昇").querySelector(".badge-rank")).toBeNull();
    expect(unitOf("文昇").querySelector(".person-zi")).toBeNull();
    expect(unitOf("文起").querySelector(".person-zi")?.textContent).toBe("字 继先");
  });

  test("生年文本被翻成页面认得的 birth_year", () => {
    const data = JSON.parse(
      renderGenerationTemplate(fixture()).match(/window\.familyData = ([\s\S]*?);\n    <\/script>/)![1]!,
    );
    const guangzu = data.allPersons.find((person: { id: string }) => person.id === "1-guangzu");
    expect(guangzu.birth_text).toBe("明永乐年间");
    expect(guangzu.gender).toBe("male");
    expect(data.allRelationships).toContainEqual({
      type: "parent_child",
      parent: "1-guangzu",
      child: "2-wensheng",
    });
  });
});
