/**
 * `[pdf]` 配置：解析/序列化、strict 拒绝非法值、tolerant 降级，以及资源校验 warning。
 */
import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FamilyParseError,
  PdfOutputPlugin,
  parseFamily,
  resolvePdfOptions,
  serializeFamily,
  validatePhotos,
  type Family,
  type TemplateRenderer,
} from "../../src/core";

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "genealogy-pdf-config-"));
  dirs.push(dir);
  return dir;
}

function writeToml(content: string): string {
  const dir = tempDir();
  const file = join(dir, "family.toml");
  writeFileSync(file, content, "utf8");
  return file;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const BASE_G = `[[g]]\nn = 1\np = [ { id = "1-a", name = "甲", sex = "m", photo = "resources/a.png" } ]\n`;

describe("[pdf] schema", () => {
  test("全字段序列化 → 写盘 → 解析往返一致", () => {
    const family: Family = {
      name: "试卷",
      title: "试卷谱",
      pdf: {
        font: "resources/fonts/regular.ttf",
        font_bold: "resources/fonts/bold.ttf",
        paper: "B5",
        font_size: "large",
        theme: "classic",
        seal: "林",
        subtitle: "西河堂",
        colophon: "某氏重刊",
      },
      g: [{ n: 1, p: [{ id: "1-a", name: "甲", sex: "m", photo: "resources/a.png" }] }],
    };
    const file = writeToml(serializeFamily(family));
    expect(parseFamily(file)).toEqual(family);
  });

  test("strict：拒绝 [pdf] 未知键并点名", () => {
    const file = writeToml(`name = "X"\n[pdf]\nclan = "x"\n${BASE_G}`);
    expect(() => parseFamily(file)).toThrow(FamilyParseError);
    expect(() => parseFamily(file)).toThrow(/pdf.*不认识的字段：clan/);
  });

  test("strict：拒绝非法枚举", () => {
    const cases: [string, RegExp][] = [
      ['paper = "A3"', /pdf\.paper.*A4.*B5/],
      ['font_size = "huge"', /pdf\.font_size.*standard.*large/],
      ['theme = "neon"', /pdf\.theme.*print.*classic/],
    ];
    for (const [line, pattern] of cases) {
      const file = writeToml(`name = "X"\n[pdf]\n${line}\n${BASE_G}`);
      expect(() => parseFamily(file)).toThrow(FamilyParseError);
      expect(() => parseFamily(file)).toThrow(pattern);
    }
  });

  test("tolerant：忽略未知键与非法值，保留合法项，generate 路径不被拦住", () => {
    const file = writeToml(
      `name = "X"\n[pdf]\nclan = "x"\npaper = "A3"\nfont_size = "large"\nseal = "林"\n${BASE_G}`,
    );
    const family = parseFamily(file, "tolerant");
    expect(family.pdf).toEqual({ font_size: "large", seal: "林" });
  });

  test("没有 [pdf] 时 pdf 为 undefined，不写出空表", () => {
    const file = writeToml(`name = "X"\n${BASE_G}`);
    expect(parseFamily(file).pdf).toBeUndefined();
    expect(serializeFamily(parseFamily(file))).not.toContain("[pdf]");
  });
});

describe("PDF 资源校验 warning", () => {
  test("缺 pdf.font / pdf.font_bold 全部报 warning（不阻断）", () => {
    const dir = tempDir();
    const family: Family = {
      name: "试卷",
      pdf: {
        font: "resources/fonts/missing.ttf",
        font_bold: "/no/such/bold.ttf",
      },
      g: [{ n: 1, p: [{ id: "1-a", name: "甲", sex: "m" }] }],
    };
    const issues = validatePhotos(family, dir);
    expect(issues).toHaveLength(2);
    expect(issues.every((issue) => issue.level === "warning")).toBe(true);
    const messages = issues.map((issue) => issue.message).join("\n");
    expect(messages).toContain("pdf.font");
    expect(messages).toContain("resources/fonts/missing.ttf");
    expect(messages).toContain("pdf.font_bold");
    expect(messages).toContain("/no/such/bold.ttf");
  });

  test("资源存在（相对项目根或绝对路径）时不报 warning", () => {
    const dir = tempDir();
    mkdirSync(join(dir, "resources", "fonts"), { recursive: true });
    writeFileSync(join(dir, "resources", "fonts", "regular.ttf"), "font");
    writeFileSync(join(dir, "resources", "fonts", "bold.ttf"), "font");
    const absoluteBold = join(dir, "resources", "fonts", "bold.ttf");
    const family: Family = {
      name: "试卷",
      pdf: {
        font: "resources/fonts/regular.ttf",
        font_bold: absoluteBold,
      },
      g: [{ n: 1, p: [{ id: "1-a", name: "甲", sex: "m" }] }],
    };
    expect(validatePhotos(family, dir)).toEqual([]);
  });
});

describe("CLI > family.pdf > 默认值 合并", () => {
  test("默认值", () => {
    expect(resolvePdfOptions(undefined, undefined)).toMatchObject({
      paper: "A4",
      fontSize: "standard",
      theme: "classic",
    });
  });

  test("family.pdf 覆盖默认，CLI 覆盖 family.pdf", () => {
    const merged = resolvePdfOptions(
      { paper: "B5", font_size: "large", theme: "classic", font: "a.ttf", seal: "林" },
      { paper: "A4", theme: "print", font: "b.ttf" },
    );
    expect(merged).toMatchObject({
      paper: "A4",
      fontSize: "large",
      theme: "print",
      font: "b.ttf",
      seal: "林",
    });
  });

  test("非法 paper 降级 A4 并发出温和 warning", () => {
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (message?: unknown) => warnings.push(String(message));
    try {
      const merged = resolvePdfOptions({ paper: "B5" }, { paper: "B6" });
      expect(merged.paper).toBe("A4");
      expect(warnings.some((line) => line.includes("A4") || line.includes("B5"))).toBe(true);
    } finally {
      console.warn = original;
    }
  });
});

describe("PdfOutputPlugin：字体资源解析与缺失降级", () => {
  test("本地字体转 data URI；缺失字体 warning 且不阻断；CLI 覆盖 family.pdf；不加载人物照片", async () => {
    const dir = tempDir();
    mkdirSync(join(dir, "resources"), { recursive: true });
    writeFileSync(join(dir, "resources", "font.ttf"), "FONT");

    const fakeBin = join(dir, "bin");
    mkdirSync(fakeBin);
    const fakeNode = join(fakeBin, "node");
    writeFileSync(fakeNode, "#!/bin/sh\ncat >/dev/null\nexit 0\n", "utf8");
    chmodSync(fakeNode, 0o755);

    const oldPath = process.env.PATH;
    process.env.PATH = `${fakeBin}:${oldPath ?? ""}`;
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (message?: unknown) => warnings.push(String(message));

    const captured: { options?: unknown } = {};
    const renderer: TemplateRenderer = {
      render(_templateName, _family, options) {
        captured.options = options;
        return "<!DOCTYPE html><html></html>";
      },
    };

    const family: Family = {
      name: "试卷",
      pdf: {
        font: "resources/font.ttf",
        font_bold: "resources/missing-bold.ttf",
        font_size: "large",
        paper: "B5",
      },
      g: [
        {
          n: 1,
          p: [{ id: "p1", name: "甲", sex: "m", photo: "resources/missing.png" }],
        },
      ],
    };

    try {
      const plugin = new PdfOutputPlugin(renderer, dir, { paper: "A4", theme: "classic" });
      const result = await plugin.generate(family, { outputDir: join(dir, "out") });
      expect(result.files[0]?.path).toContain("genealogy.pdf");
      expect(captured.options).toMatchObject({
        paper: "A4",
        fontSize: "large",
        theme: "classic",
      });
      const options = captured.options as { fontSrc?: string; fontBoldSrc?: string };
      expect(options.fontSrc?.startsWith("data:font/ttf;base64,")).toBe(true);
      expect(Buffer.from(options.fontSrc!.split(",")[1]!, "base64").toString()).toBe("FONT");
      expect(options.fontBoldSrc).toBeUndefined();
      const allWarnings = warnings.join("\n");
      expect(allWarnings).toContain("pdf.font_bold");
      expect(allWarnings).not.toContain("missing.png");
    } finally {
      process.env.PATH = oldPath;
      console.warn = originalWarn;
    }
  });
});
