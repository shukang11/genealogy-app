/**
 * `renderGenerationTemplate` —— 融合版世代名录（唯一交互模板）。
 *
 * 覆盖依赖引用、标题、规模、世代跳转、聚焦条、空/大数据与 HTML 转义。
 * 已下线的 modern（D3 世系图）不得再出现在成品里。
 */

import { describe, expect, test } from "bun:test";
import { renderGenerationTemplate } from "../../src/renderer/index";
import type { Family, Generation, Person } from "../../src/core";

function person(id: string, name: string, sex: "m" | "f" = "m"): Person {
  return { id, name, sex };
}

/** 第 n 世，带 `count` 个人。 */
function generation(n: number, name: string, count: number, char?: string): Generation {
  const p = Array.from({ length: count }, (_, i) => person(`${n}-${i + 1}`, `${name}人物${i + 1}`));
  return { n, name, ...(char ? { char } : {}), p };
}

function sample(overrides: Partial<Family> = {}): Family {
  return {
    name: "测试家族",
    g: [generation(1, "第一世", 3)],
    ...overrides,
  };
}

describe("renderGenerationTemplate — 核心输出", () => {
  test("含 generation.css", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).toMatch(/<link[^>]*href="[^"]*generation\.css"/);
  });

  test("不再引用 D3 / tree-metrics / 独立世系图容器", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).not.toContain("d3.min.js");
    expect(html).not.toContain("tree-metrics.js");
    expect(html).not.toContain('id="tree-container"');
  });

  test("顶栏带缩放控件：缩小 / 比例 / 放大 / 总览", () => {
    const html = renderGenerationTemplate(sample());
    // 精简控件：−、比例（点回 100%）、+、总览；id 是 app.js 的绑定点。
    expect(html).toContain('id="zoom-controls"');
    for (const id of ["zoom-out", "zoom-reset", "zoom-in", "zoom-fit"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toMatch(/id="zoom-reset"[^>]*>100%</);
    expect(html).toMatch(/id="zoom-fit"[^>]*>总览</);
  });

  test("标题含项目名与「世代名录」", () => {
    const html = renderGenerationTemplate(sample({ name: "张氏宗族" }));
    expect(html).toContain("<title>张氏宗族 - 世代名录</title>");
    expect(html).toContain("张氏宗族");
  });

  test("渲染人数与世代数", () => {
    const family: Family = {
      name: "测试家族",
      g: [generation(1, "第一世", 3), generation(2, "第二世", 4), { n: 3, name: "第三世", p: [] }],
    };
    const html = renderGenerationTemplate(family);
    expect(html).toContain("7 位族人");
    expect(html).toContain("3 个世代");
  });
});

describe("renderGenerationTemplate — 世代跳转与聚焦条", () => {
  test("每一世一枚跳转按钮，含世号、字辈与人数", () => {
    const html = renderGenerationTemplate({
      name: "跳转",
      g: [generation(1, "始祖", 2, "光"), generation(2, "第二世", 3, "文")],
    });
    expect(html).toContain('id="generation-jump"');
    expect(html).toContain('data-generation="1"');
    expect(html).toContain('data-generation="2"');
    expect(html).toContain("字辈 光");
    expect(html).toContain("字辈 文");
    expect(html).toContain("2 人");
    expect(html).toContain("3 人");
  });

  test("聚焦条默认隐藏，按钮与摘要节点齐全", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).toContain('id="lineage-focus-bar"');
    expect(html).toContain('id="lineage-focus-summary"');
    expect(html).toContain('id="lineage-focus-open"');
    expect(html).toContain('id="lineage-focus-clear"');
    expect(html).toMatch(/id="lineage-focus-bar"[^>]*hidden/);
  });
});

describe("renderGenerationTemplate — 边界数据", () => {
  test("空世代数组产出完整文档", () => {
    const html = renderGenerationTemplate({ name: "测试家族", g: [] });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<html");
    expect(html).toContain("</html>");
    expect(html).toContain("0 位族人");
    expect(html).toContain("0 个世代");
  });

  test("20 世全部进嵌入 JSON", () => {
    const g = Array.from({ length: 20 }, (_, i) => generation(i + 1, `第${i + 1}世`, 2));
    const html = renderGenerationTemplate({ name: "测试家族", g });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("40 位族人");
    expect(html).toContain("20 个世代");
    for (let i = 0; i < 20; i++) expect(html).toContain(`第${i + 1}世`);
  });

  test("项目名里的特殊字符正确转义", () => {
    const html = renderGenerationTemplate({ name: 'Test & Family <"Special">', g: [] });
    expect(html).toContain("Test &amp; Family");
    expect(html).toContain("&lt;&quot;Special&quot;&gt;");
  });
});

describe("renderGenerationTemplate — 结构完整性", () => {
  test("DOCTYPE 与 HTML5 骨架", () => {
    const html = renderGenerationTemplate(sample());
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain("<head>");
    expect(html).toContain("</head>");
    expect(html).toContain("<body");
    expect(html).toContain("</body>");
    expect(html).toContain("</html>");
  });

  test("window.familyData 注入与 templateName = fused", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).toContain('window.templateName = "fused"');
    expect(html).toContain("window.familyData");
  });

  test("搜索、名录容器与抽屉的表单字段齐全", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).toContain('id="search-input"');
    expect(html).toContain('id="gen-main-container"');
    expect(html).toContain('id="detail-panel"');
    expect(html).toContain('class="detail-panel"');
    expect(html).toContain('href="./assets/css/tokens.css"');
    expect(html).toContain('href="./assets/css/detail-panel.css"');
    expect(html.indexOf("./assets/css/detail-panel.css")).toBeGreaterThan(html.indexOf("./assets/css/tokens.css"));
    expect(html).toContain('src="./assets/js/person-panel.js"');
    expect(html.indexOf("./assets/js/person-panel.js")).toBeLessThan(html.indexOf("./assets/js/app.js"));
    expect(html).not.toContain("w-96");
    expect(html).toContain('id="detail-panel-content"');
  });

  test("提供 app.js 的 DOM 钩子", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).toContain('id="panel-name"');
    expect(html).toContain('id="panel-close"');
    expect(html).toContain('id="detail-grid"');
    expect(html).toContain('id="relations-container"');
    expect(html).toContain('class="main');
    expect(html).toContain('data-state="loading"');
  });

  test("只加载本地资产，不指向 CDN", () => {
    const html = renderGenerationTemplate(sample());
    expect(html).not.toMatch(/(?:src|href)="https?:\/\//);
    // person-panel / app 两个外链脚本
    expect(html.match(/<script src=/g)?.length).toBe(2);
  });
});
