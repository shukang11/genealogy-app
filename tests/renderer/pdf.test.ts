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
    expect(html).toContain("续修于 ");
    expect(html).not.toContain("生成于 ");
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
    expect(html).toContain("第一世 · 始祖");
  });

  test("生卒格式：双全写「生 — 卒」，缺卒年只写生年（与 HTML 口径一致，不补「今」）", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain("1900 — 1970");
    expect(html).toContain("1930");
    expect(html).not.toContain("— 今");
  });

  test("生卒优先写谱上原话，非年份也照写", () => {
    const html = renderPdfTemplate({
      name: "测试家族",
      g: [{ n: 1, name: "始祖", p: [person("g1", "光祖", { born: "明永乐年间" })] }],
    });
    expect(html).toContain("明永乐年间");
    expect(html).not.toContain("明永乐年间 — 今");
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
    expect(html).toMatch(/长子 <a class="pdf-link" href="#person-son">文昇<\/a>/);
    expect(html).toMatch(/长女 <a class="pdf-link" href="#person-daughter">张氏<\/a>（适 赵氏）/);
    // 子女只列名；生卒留在下一世他自己的块里
    expect(html.indexOf("1630 — 1690")).toBeGreaterThan(sonBlock);
    expect(html.slice(fatherAt, sonBlock)).not.toContain("1630 — 1690");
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

    expect(html).toMatch(
      /次子 <a class="pdf-link" href="#person-child">文起<\/a>（出嗣 <a class="pdf-link" href="#person-b-ad1">嗣父甲<\/a>、<a class="pdf-link" href="#person-c-ad2">嗣父乙<\/a>）/,
    );
    expect(html).toMatch(/次子 <a class="pdf-link" href="#person-child">文起<\/a>（嗣，兼祧）/);
    const bioAt = html.indexOf(">生父<");
    const ad1At = html.indexOf(">嗣父甲<");
    expect(html.indexOf("出嗣 <a class=\"pdf-link\" href=\"#person-b-ad1\">嗣父甲")).toBeGreaterThan(bioAt);
    expect(html.indexOf("出嗣 <a class=\"pdf-link\" href=\"#person-b-ad1\">嗣父甲")).toBeLessThan(ad1At);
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

describe("renderPdfTemplate — 典籍主题 v1", () => {
  /** 夫妻同条夹具：三男三配，一世之内两房。 */
  function coupled(): Family {
    return {
      name: "测试家族",
      title: "张氏族谱",
      g: [
        {
          n: 1,
          name: "始祖",
          char: "光",
          p: [
            person("f1", "光祖"),
            { id: "w1", name: "周氏", sex: "f" },
            person("f2", "光宗"),
            { id: "w2", name: "吴氏", sex: "f" },
          ],
          m: [["f1", "w1"], ["f2", "w2"]],
          c: { f1: ["s1", "s2"], f2: ["s3"] },
        },
        {
          n: 2,
          name: "第二世",
          p: [
            person("s1", "文昇", { rank: "长子" }),
            { id: "sw1", name: "魏氏", sex: "f" },
            person("s2", "文起", { rank: "次子" }),
            person("s3", "文远", { rank: "长子" }),
            { id: "sw3", name: "陈氏", sex: "f" },
          ],
          m: [["s1", "sw1"], ["s3", "sw3"]],
        },
      ],
    };
  }

  test("默认 classic 主题：内联 tokens.css 真源，保留朱墨色板、零填充色且不含图片", () => {
    const html = renderPdfTemplate(coupled());
    // :root 变量表原样进 <style>，所以 --sa-* 与 var(--sa-*) 都在
    expect(html).toContain("--sa-primary:           #8b2500");
    expect(html).toContain("var(--sa-primary)");
    expect(html).toContain("var(--sa-ink)");
    for (const cold of ["#2b2b2b", "#7a7a7a", "#666", "#999", "#444"]) {
      expect(html).not.toContain(cold);
    }
    expect(html).not.toContain("<img");
    // 卡片、出嗣标与封面印章均无背景填充色
    expect(html).toMatch(/\.person \{[\s\S]*?background: transparent;/);
    expect(html).toMatch(/\.badge-out \{[\s\S]*?background: transparent;/);
    expect(html).toMatch(/\.cover-seal \{[\s\S]*?background: transparent;/);
  });

  test("可选 print 主题：黑白打印友好、零填充色（仅细框）", () => {
    const html = renderPdfTemplate(coupled(), { theme: "print" });
    expect(html).toContain("--sa-ink: #111111;");
    expect(html).toContain("--sa-primary: #111111;");
    expect(html).toContain("--sa-wash-warm: transparent;");
    expect(html).toContain("--sa-wash-ochre: transparent;");
    expect(html).not.toContain("<img");
  });

  test("印刷根规则：纸面纯白、pt 字号、A4 装订版心", () => {
    const html = renderPdfTemplate(coupled());
    expect(html).toContain("@page {");
    expect(html).toContain("size: A4");
    expect(html).toContain("margin: 18mm 16mm 18mm 20mm");
    expect(html).toContain("--sa-surface: #ffffff");
    expect(html).toMatch(/--pdf-body: [\d.]+pt/);
  });

  test("页眉谱名与页脚页码走 @page margin box，封面页关掉", () => {
    const html = renderPdfTemplate(coupled());
    expect(html).toContain('content: "《张氏族谱》"');
    expect(html).toContain("counter(page)");
    expect(html).toContain("counter(pages)");
    expect(html).toContain("@page :first");
    expect(html).toContain("@top-left { content: none; }");
  });

  test("封面：双线书框 + 朱砂谱印 + 固定纸面高度（不用 100vh）", () => {
    const html = renderPdfTemplate(coupled());
    expect(html).toContain('class="cover-frame"');
    expect(html).toContain('class="cover-seal">谱<');
    expect(html).toContain("height: 256mm");
    expect(html).not.toMatch(/height:\s*100vh/);
  });

  test("卷首世次目录列出各世：世次 · 字辈 · 人数，并附凡例", () => {
    const html = renderPdfTemplate(coupled());
    expect(html).toContain("世次目录");
    expect(html).toContain("第一世 · 始祖");
    expect(html).toContain("第二世");
    expect(html).toContain("字辈 光");
    expect(html).toContain('class="toc-count">4 人<');
    expect(html).toContain("凡例");
  });

  test("娶入配氏随夫同条：卡片数等于立条人数，配氏不再单占一卡", () => {
    const html = renderPdfTemplate(coupled());
    const cards = html.match(/<article class="person"/g) ?? [];
    // 第二世 5 人里有 1 位娶入配氏不立条：3 条 + 第一世 2 条
    expect(cards.length).toBe(4 + 1);
    // 魏氏只出现一次，且落在丈夫所在的那一房里（下一房的眉题之前）
    expect(html.split("魏氏").length - 1).toBe(1);
    expect(html.indexOf("魏氏")).toBeGreaterThan(html.indexOf("光祖 房"));
    expect(html.indexOf("魏氏")).toBeLessThan(html.indexOf("光宗 房"));
  });

  test("房支分组：房眉题带父名与房内人数；默认单栏通栏 + 条目禁止跨页腰斩", () => {
    const html = renderPdfTemplate(coupled());
    expect(html).toContain("光祖 房");
    expect(html).toContain("光宗 房");
    expect(html).toContain("grid-template-columns: 1fr;");
    expect(html).toContain("gap: 3.5pt");
    expect(html).toContain(".room { margin-top: 10pt; }");
    expect(html).toContain(".room--keep { break-inside: avoid; page-break-inside: avoid; }");
    expect(html).toContain("break-inside: avoid");
    expect(html).toContain("page-break-inside: avoid");
    // 眉栏不留页底：断页前先躲
    expect(html).toContain("page-break-after: avoid");
    expect(html).not.toContain("border-left: 3px");
    expect(html).toContain('<div class="room-grid">');
    expect(html).not.toContain("room-grid--single");
  });

  test("「出嗣」在生父房、「嗣」在嗣父房，与网页标法一致", () => {
    const family: Family = {
      name: "测试家族",
      g: [
        { n: 1, name: "第一世", p: [person("bio", "生父"), person("ad", "嗣父")], c: { bio: ["kid"] }, a: { ad: ["kid"] } },
        { n: 2, name: "第二世", p: [person("kid", "文起", { rank: "次子" })] },
      ],
    };
    const html = renderPdfTemplate(family);
    expect(html).toContain('<span class="badge badge-out"><a class="pdf-link" href="#person-ad">出嗣 嗣父</a></span>');
    expect(html).toMatch(/次子 <a class="pdf-link" href="#person-kid">文起<\/a>（嗣）/);
    expect(html).toContain("生父 房");
  });

  test("谱题里的引号不会截断页眉 CSS 字符串", () => {
    const html = renderPdfTemplate({ name: 'a"b\\c', g: [] });
    expect(html).toContain('content: "《abc》"');
  });
});

describe("renderPdfTemplate — PDF 选项与版式", () => {
  test("B5 纸张与 large 字号：版心、封面高度与字号刻度同步", () => {
    const html = renderPdfTemplate(sample(), { paper: "B5", fontSize: "large" });
    expect(html).toContain("size: B5");
    expect(html).toContain("margin: 15mm 13mm 15mm 17mm");
    expect(html).toContain("height: 215mm");
    expect(html).not.toContain("height: 256mm");
    expect(html).toContain("--pdf-body: 11.5pt;");
    expect(html).toContain("--pdf-small: 9.5pt;");
    expect(html).toContain("--pdf-micro: 8.5pt;");
    expect(html).toContain("--pdf-name: 13pt;");
    expect(html).toContain("--pdf-gen: 14pt;");
  });

  test("自定义字体：注入 @font-face 400/700，body 字栈把 GenealogyPdfCustom 放在 var(--sa-font) 之前", () => {
    const html = renderPdfTemplate(sample(), {
      fontSrc: "data:font/ttf;base64,AAA",
      fontBoldSrc: "data:font/ttf;base64,BBB",
    });
    expect(html).toContain('@font-face');
    expect(html).toContain('font-family: "GenealogyPdfCustom";');
    expect(html).toContain("font-weight: 400;");
    expect(html).toContain("font-weight: 700;");
    expect(html).toContain('src: url("data:font/ttf;base64,AAA");');
    expect(html).toContain('src: url("data:font/ttf;base64,BBB");');
    expect(html).toContain('font-family: "GenealogyPdfCustom", var(--sa-font);');
    expect(renderPdfTemplate(sample())).not.toContain("@font-face");
  });

  test("封面字段：seal / subtitle / colophon 与默认值", () => {
    const html = renderPdfTemplate(sample(), {
      seal: "林",
      subtitle: "西河堂",
      colophon: "某氏重刊",
    });
    expect(html).toContain('<span class="cover-seal">林</span>');
    expect(html).toContain('<p class="cover-brand">西河堂</p>');
    expect(html).toContain('<p class="colophon">某氏重刊</p>');

    const defaults = renderPdfTemplate(sample());
    expect(defaults).toContain('<span class="cover-seal">谱</span>');
    expect(defaults).toContain('<p class="cover-brand">族谱</p>');
    expect(defaults).toContain('<p class="colophon">续修于 ');
  });

  test("房内版式固定为单栏通栏（不再提供两栏模式）", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain("grid-template-columns: 1fr;");
    expect(html).not.toContain("grid-template-columns: repeat(2, 1fr);");
  });

  test("小房支（≤3 人）加 room--keep；大房支不加", () => {
    const make = (kids: number): Family => ({
      name: "试卷",
      g: [
        {
          n: 1,
          p: [person("root", "父")],
          c: { root: Array.from({ length: kids }, (_, i) => `k${i + 1}`) },
        },
        {
          n: 2,
          p: Array.from({ length: kids }, (_, i) => person(`k${i + 1}`, `子${i + 1}`)),
        },
      ],
    });
    const small = renderPdfTemplate(make(3));
    expect((small.match(/class="room room--keep"/g) ?? []).length).toBe(2);
    const large = renderPdfTemplate(make(4));
    expect((large.match(/class="room room--keep"/g) ?? []).length).toBe(1);
    expect(large).toContain("page-break-after: avoid;");
    expect(large).toContain("page-break-inside: avoid;");
  });

  test("PDF 纯文字打印：即使族人配有 photo 也不渲染任何 img", () => {
    const family: Family = {
      name: "试卷",
      g: [
        { n: 1, p: [person("p1", "甲", { photo: "resources/a.png" })], c: { p1: ["p2"] } },
        { n: 2, p: [person("p2", "乙", { photo: "resources/b.png" })] },
      ],
    };
    const html = renderPdfTemplate(family);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("person-photo");
  });

  test("不渲染 note 长生平", () => {
    const html = renderPdfTemplate({
      name: "试卷",
      g: [{ n: 1, p: [person("p1", "甲", { note: "这段备注不应出现在 PDF" })] }],
    });
    expect(html).toContain("甲");
    expect(html).not.toContain("这段备注不应出现在 PDF");
  });

  test("内部跳转：世次/人物 id、四类锚点与零额外链接样式", () => {
    const family: Family = {
      name: "试卷",
      g: [
        {
          n: 1,
          p: [person("root", "甲"), person("adopt", "乙")],
          c: { root: ["kid"] },
          a: { adopt: ["kid"] },
        },
        { n: 2, p: [person("kid", "丙", { rank: "次子" })] },
      ],
    };
    const html = renderPdfTemplate(family);
    expect(html).toContain('id="gen-1"');
    expect(html).toContain('id="gen-2"');
    expect(html).toContain('id="person-root"');
    expect(html).toContain('id="person-kid"');
    // 卷首目录行
    expect(html).toContain('class="pdf-link toc-row" href="#gen-1"');
    expect(html).toContain('class="pdf-link toc-row" href="#gen-2"');
    // 子女姓名 → 立条人物（生父房“出嗣”链与生父子女链）
    expect(html).toContain('class="pdf-link" href="#person-kid"');
    // 房支眉题 → 父 id
    expect(html).toContain('class="pdf-link room-name" href="#person-root"');
    // 出嗣小标 → 嗣父 id
    expect(html).toContain('class="pdf-link" href="#person-adopt">出嗣 乙</a>');
    expect(html).toMatch(/\.pdf-link \{\s*color: inherit;\s*text-decoration: none;\s*border-bottom: none;\s*\}/);
  });

  test("未立条子女保持纯文本（不输出失效锚点）", () => {
    const family: Family = {
      name: "试卷",
      g: [
        { n: 1, p: [person("dad", "父")], c: { dad: ["married"] } },
        {
          n: 2,
          p: [{ id: "married", name: "女", sex: "f" }, person("husband", "夫")],
          m: [["husband", "married"]],
        },
      ],
    };
    const html = renderPdfTemplate(family);
    expect(html).toContain("女");
    expect(html).not.toContain('href="#person-married"');
  });

  test("@page front：卷首（第 2 页）右上页眉为「世次目录」", () => {
    const html = renderPdfTemplate(sample());
    expect(html).toContain("@page front");
    expect(html).toMatch(/@page front \{[\s\S]*?content: "世次目录";/);
    expect(html).toContain("page: front;");
  });

  test("纸张尺寸说明与封面高度防空白页", () => {
    expect(renderPdfTemplate(sample())).toContain("纸张 210mm × 297mm");
    expect(renderPdfTemplate(sample(), { paper: "B5" })).toContain("纸张 176mm × 250mm");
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
