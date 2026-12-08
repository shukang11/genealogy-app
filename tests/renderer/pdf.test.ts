/**
 * `renderPdfTemplate` —— 封面 + 世系录打印模板。
 *
 * 覆盖封面内容、名录版式、生卒、排序与恶意输入。
 */

import { describe, expect, test } from "bun:test";
import { renderPdfTemplate } from "../../src/renderer/pdf";
import type { Family, Generation, Person } from "../../src/core";

function person(id: string, name: string, extra: Partial<Person> = {}): Person {
  return { id, name, sex: "m", ...extra };
}

/**
 * 两世夹具：g2b 是 g2a 的哥哥，排行由 `c` 里出现的次序给出（右为长）。
 */
function sample(overrides: Partial<Family> = {}): Family {
  return {
    name: "测试家族",
    version: "1.0",
    g: [
      {
        n: 1,
        name: "第一世",
        p: [
          person("g1a", "甲", { born: "1900", died: "1970", zi: "字甲", rank: "长" }),
          person("g1b", "乙", { born: "1930" }),
        ],
      },
      {
        n: 2,
        name: "第二世",
        p: [person("g2a", "丙"), person("g2b", "丁")],
        c: { g1a: ["g2b", "g2a"] },
      },
    ],
    ...overrides,
  };
}

describe("renderPdfTemplate — 封面", () => {
  test("渲染项目名、规模与生成时间", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain(">测试家族<");
    expect(html).toContain("2 世 · 4 人");
    expect(html).not.toContain("版本 1.0");
    expect(html).not.toContain("page-footer");
    expect(html).toContain("生成于 ");
  });

  test("封面谱题优先用 title，缺省回退项目名", () => {
    expect(renderPdfTemplate(sample())).toContain("<h1>测试家族</h1>");

    const withTitle = renderPdfTemplate({ ...sample(), name: "demo_project", title: "张氏族谱" });
    expect(withTitle).toContain("<h1>张氏族谱</h1>");
    expect(withTitle).not.toContain("<h1>demo_project</h1>");
  });

  test("没有 title / version 时不写这些字段", () => {
    const html = renderPdfTemplate({ name: "家族", g: [] });
    expect(html).toContain(">家族<");
    expect(html).not.toContain("版本");
    expect(html).not.toContain('class="desc"');
  });
});

describe("renderPdfTemplate — 名录", () => {
  test("名录标题与去重后的世代标题", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain("族人名录");
    expect(html).toContain(">第一世<");
    expect(html).toContain(">第二世<");
    expect(html).not.toContain("第1世 · 第一世");
    expect(html).not.toContain("第2世 · 第二世");
  });

  test("非序数世名加「第N世 · 」前缀（如始祖）", () => {
    const html = renderPdfTemplate({
      name: "测试家族",
      g: [{ n: 1, name: "始祖", p: [person("g1a", "甲")] }],
    });
    expect(html).toContain("第1世 · 始祖");
  });

  test("生卒格式", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain("1900 - 1970");
    expect(html).toContain("1930 - 今");
  });

  test("同一世内按排行排", () => {
    const html = renderPdfTemplate(sample());
    expect(html.indexOf(">丁<")).toBeGreaterThan(-1);
    expect(html.indexOf(">丙<")).toBeGreaterThan(html.indexOf(">丁<"));
  });

  test("渲染字", () => {
    expect(renderPdfTemplate(sample())).toContain("字甲");
  });

  test("配偶与子女列在本人名下，子女不重复写履历", () => {
    const family: Family = {
      name: "测试家族",
      g: [
        {
          n: 1,
          name: "第一世",
          p: [
            person("father", "守荣", { rank: "始祖" }),
            { id: "wife", name: "王氏", sex: "f" },
            { id: "wife2", name: "李氏", sex: "f" },
          ],
          m: [["father", "wife", "wife2"]],
          c: { father: ["son", "daughter"] },
        },
        {
          n: 2,
          name: "第二世",
          p: [
            person("son", "文昇", { rank: "长子", born: "1630", died: "1690" }),
            {
              id: "daughter",
              name: "张氏",
              sex: "f",
              rank: "长女",
            },
          ],
          o: { daughter: "赵氏" },
        },
      ],
    };
    const html = renderPdfTemplate(family);

    const fatherAt = html.indexOf(">守荣<");
    const sonBlock = html.indexOf(">文昇<");
    expect(fatherAt).toBeGreaterThan(-1);
    expect(html.indexOf(">配<")).toBeGreaterThan(fatherAt);
    expect(html.indexOf(">又配<")).toBeGreaterThan(html.indexOf(">配<"));
    expect(html).toContain("长子 文昇");
    expect(html).toContain("长女 张氏（适 赵氏）");
    // 子女只列名；生卒留在下一世他自己的块里
    expect(html.indexOf("1630 - 1690")).toBeGreaterThan(sonBlock);
    expect(html.slice(fatherAt, sonBlock)).not.toContain("1630 - 1690");
  });

  test("生父写「出嗣」，嗣父写「嗣 / 兼祧」", () => {
    const family: Family = {
      name: "测试家族",
      g: [
        {
          n: 1,
          name: "第一世",
          p: [
            person("a-bio", "生父"),
            person("b-ad1", "嗣父甲"),
            person("c-ad2", "嗣父乙"),
          ],
          c: { "a-bio": ["child"] },
          a: { "b-ad1": ["child"], "c-ad2": ["child"] },
        },
        { n: 2, name: "第二世", p: [person("child", "文起", { rank: "次子" })] },
      ],
    };
    const html = renderPdfTemplate(family);

    expect(html).toContain("次子 文起（出嗣 嗣父甲、嗣父乙）");
    expect(html).toContain("次子 文起（嗣，兼祧）");
    const bioAt = html.indexOf(">生父<");
    const ad1At = html.indexOf(">嗣父甲<");
    expect(html.indexOf("出嗣 嗣父甲")).toBeGreaterThan(bioAt);
    expect(html.indexOf("出嗣 嗣父甲")).toBeLessThan(ad1At);
  });

  test("没有关系的人只留一行标题", () => {
    const html = renderPdfTemplate({
      name: "测试家族",
      g: [{ n: 1, name: "第一世", p: [person("solo", "独人")], m: [["solo", "missing"]] }],
    });
    expect(html).toContain(">独人<");
    expect(html).not.toContain(">配<");
    expect(html).not.toContain(">子女<");
  });
});

describe("renderPdfTemplate — 边界", () => {
  test("空世代给出空档提示", () => {
    const html = renderPdfTemplate({ name: "测试家族", g: [] });
    expect(html).toContain("暂无族人数据。");
  });

  test("注入脚本的人名被转义", () => {
    const html = renderPdfTemplate({
      name: "测试家族",
      g: [{ n: 1, name: "第一世", p: [person("x1", "<script>alert(1)</script>")] }],
    });
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
