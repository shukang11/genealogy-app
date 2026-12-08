/**
 * Renderer 路由与输出形状。
 *
 * 交互模板只有一套（融合版世代名录）；旧的 `modern` 名称仍可传入，但统一回落到
 * 同一份 HTML。`pdf` 仍是独立打印模板。这里守模板分派、HTML 骨架与 JSON 契约。
 */

import { describe, expect, test } from "bun:test";
import { templateRenderer } from "../../src/renderer/index";
import type { Family } from "../../src/core";

const FAMILY: Family = {
  name: "张氏族谱",
  g: [
    {
      n: 1,
      name: "第一世",
      p: [
        { id: "gen01_zhangsan_001", name: "张三", sex: "m", born: "1900" },
        { id: "gen01_lishi_001", name: "李氏", sex: "f" },
      ],
      m: [["gen01_zhangsan_001", "gen01_lishi_001"]],
    },
    { n: 2, name: "第二世", p: [], c: {} },
  ],
};

const MINIMAL: Family = { name: "空项目", g: [] };

describe("templateRenderer.render() 模板分派", () => {
  test('"generation" → 融合版世代名录', () => {
    expect(templateRenderer.render("generation", FAMILY)).toContain("世代名录");
  });

  test('旧的 "modern" 统一回落到融合版，与 "generation" 字节一致', () => {
    expect(templateRenderer.render("modern", FAMILY)).toBe(
      templateRenderer.render("generation", FAMILY),
    );
  });

  test("未知模板名同样回落到融合版", () => {
    expect(templateRenderer.render("unknown", FAMILY)).toBe(
      templateRenderer.render("generation", FAMILY),
    );
  });

  test("任何交互模板名都不再产出「家谱可视化」", () => {
    for (const name of ["generation", "modern", "unknown"]) {
      expect(templateRenderer.render(name, FAMILY)).not.toContain("家谱可视化");
    }
  });

  test('"pdf" 走打印模板', () => {
    const html = templateRenderer.render("pdf", FAMILY);
    expect(html).toContain("族人名录");
    expect(html).not.toContain("世代名录");
  });
});

describe("HTML 输出结构", () => {
  test("包含 <html> / <head> / <body>", () => {
    const html = templateRenderer.render("generation", FAMILY);
    expect(html).toContain("<html");
    expect(html).toContain("<head>");
    expect(html).toContain("<body");
  });

  test("正文包含项目名", () => {
    expect(templateRenderer.render("generation", FAMILY)).toContain(FAMILY.name);
  });

  test("<title> 包含项目名", () => {
    expect(templateRenderer.render("generation", FAMILY)).toMatch(/<title>.*张氏族谱.*<\/title>/);
  });
});

describe("familyData JSON 嵌入", () => {
  test("JSON 含总数与项目名", () => {
    const html = templateRenderer.render("generation", FAMILY);
    expect(html).toContain('"totalPersons":2');
    expect(html).toContain('"totalGenerations":2');
    expect(html).toContain('"totalRelationships":1');
    expect(html).toContain('"name":"张氏族谱"');
  });

  test("JSON 的人名沿用导出页契约字段（gender / birth_year）", () => {
    const html = templateRenderer.render("generation", FAMILY);
    expect(html).toContain('"gender":"male"');
    expect(html).toContain('"birth_year":1900');
    expect(html).toContain('"type":"spouse"');
  });

  test("世代带字辈字段，供世标题与跳转栏使用", () => {
    const family: Family = {
      name: "字辈",
      g: [{ n: 1, name: "始祖", char: "光", p: [{ id: "1-a", name: "甲", sex: "m" }] }],
    };
    expect(templateRenderer.render("generation", family)).toContain('"char":"光"');
  });

  test("JSON 不含 undefined / NaN", () => {
    const html = templateRenderer.render("generation", FAMILY);
    expect(html).not.toContain("undefined");
    expect(html).not.toContain("NaN");
  });
});

describe("极简数据", () => {
  test("空项目不崩", () => {
    const html = templateRenderer.render("generation", MINIMAL);
    expect(html).toContain("<html");
    expect(html).toContain("空项目");
    expect(html).toContain('"totalPersons":0');
  });
});
