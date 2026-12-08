import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 导出站静态资产（仓库根 `assets/`）的守位测试。
 *
 * 4 包合 1 之后 `assets/` 是**唯一真源**：不再有 `prototypes/shared/` 副本可依赖，
 * 所以这里改成自洽校验 —— 断言模板引用的文件都在、CSS 里用到的 token 都声明过、
 * 资产目录里没有游离文件。`person-panel.js` 与 TS 源码的一致性另有
 * `person-panel.test.ts` 从 `src/renderer/person-panel.ts` 重建后逐字节比对。
 */

const ROOT = join(import.meta.dir, "../..");
const ASSETS = join(ROOT, "assets");
const RENDERER_SRC = join(ROOT, "src/renderer");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

/** `:root { ... }` 块原文。 */
function rootBlock(css: string): string {
  const match = css.match(/:root\s*\{[^}]*\}/);
  if (!match) throw new Error("tokens.css 里找不到 :root 块");
  return match[0];
}

/** 声明过的 token 名（去掉 `--` 前缀后的 `sa-*` 名）。 */
function declaredTokens(rootCss: string): Set<string> {
  const names = new Set<string>();
  for (const m of rootBlock(rootCss).matchAll(/(--[a-z0-9-]+)\s*:/g)) names.add(m[1]!);
  return names;
}

/** 文件里 `var(--x)` 用到的 token 名。 */
function usedTokens(css: string): Set<string> {
  const names = new Set<string>();
  for (const m of css.matchAll(/var\(\s*(--[a-z0-9-]+)/g)) names.add(m[1]!);
  return names;
}

describe("导出站静态资产（assets/ 单一真源）", () => {
  test("模板引用的每个 ./assets/... 文件都真实存在", () => {
    const refs = new Set<string>();
    for (const file of readdirSync(RENDERER_SRC).filter((f) => f.endsWith(".ts"))) {
      for (const m of read(join(RENDERER_SRC, file)).matchAll(/["']\.\/(assets\/[^"']+)["']/g)) {
        refs.add(m[1]!);
      }
    }
    expect(refs.size).toBeGreaterThan(0);
    const missing = [...refs].filter((ref) => !existsSync(join(ROOT, ref)));
    expect(missing).toEqual([]);
  });

  test("tokens.css 有 :root 变量表，且声明了基础色板与字号/间距刻度", () => {
    const css = read(join(ASSETS, "css/tokens.css"));
    const declared = declaredTokens(css);

    for (const token of ["--sa-bg", "--sa-surface", "--sa-text", "--sa-primary", "--sa-border"]) {
      expect(declared.has(token)).toBe(true);
    }
    // 字号、圆角、间距是各模板共用的刻度，缺一个就会在导出页里静默失效。
    expect([...declared].some((t) => t.startsWith("--sa-text-"))).toBe(true);
    expect([...declared].some((t) => t.startsWith("--sa-radius"))).toBe(true);
    expect([...declared].some((t) => t.startsWith("--sa-space-"))).toBe(true);
    // 宣纸浅底是设计本色，必须告知浏览器别在深色模式下反相。
    expect(rootBlock(css)).toContain("color-scheme: light");
  });

  test("assets/css 里用到的 var(--sa-*) 全部在 tokens.css 中声明", () => {
    const declared = declaredTokens(read(join(ASSETS, "css/tokens.css")));
    const undeclared = new Set<string>();

    for (const file of readdirSync(join(ASSETS, "css"))) {
      if (!file.endsWith(".css") || file === "tokens.css") continue;
      for (const token of usedTokens(read(join(ASSETS, "css", file)))) {
        if (!token.startsWith("--sa-")) continue;
        if (!declared.has(token)) undeclared.add(`${file} → ${token}`);
      }
    }

    expect([...undeclared]).toEqual([]);
  });

  test("导出站的 tokens.css 只放 :root，不带维护台组件规则", () => {
    const css = read(join(ASSETS, "css/tokens.css"));
    // 只看「开了规则块」，不看注释里提到类名
    expect(css).not.toMatch(/^\.sa-[\w-]+[\s,{:.\[]/m);
    expect(css.trim().startsWith("/*")).toBe(true);
  });

  test("抽屉样式与人物抽屉脚本随导出站发布", () => {
    const detailPanel = read(join(ASSETS, "css/detail-panel.css"));
    expect(detailPanel).toContain("#detail-panel");
    expect(detailPanel.length).toBeGreaterThan(0);

    const panelJs = read(join(ASSETS, "js/person-panel.js"));
    expect(panelJs).toContain("PersonPanel");
  });

  test("vendor 依赖被本地化，导出站不指向 CDN", () => {
    for (const rel of ["vendor/fontawesome/css/all.min.css"]) {
      expect(existsSync(join(ASSETS, rel))).toBe(true);
    }
    // 模板里的外部脚本只应来自 ./assets/vendor/（融合版在 index.ts 组装）
    for (const file of ["index.ts", "page.ts"]) {
      const src = read(join(RENDERER_SRC, file));
      for (const m of src.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)) {
        throw new Error(`${file} 仍指向外部地址: ${m[1]}`);
      }
    }
  });

  test("modern 世系图的 D3 与量尺脚本已下线，导出站不再引用", () => {
    for (const rel of ["vendor/d3.min.js", "js/tree-metrics.js", "css/style.css"]) {
      expect(existsSync(join(ASSETS, rel))).toBe(false);
    }
    for (const file of ["app.js", "person-panel.js"]) {
      expect(read(join(ASSETS, "js", file))).not.toContain("d3.");
    }
    for (const file of ["index.ts", "page.ts"]) {
      const src = read(join(RENDERER_SRC, file));
      expect(src).not.toContain("d3.min.js");
      expect(src).not.toContain("tree-metrics.js");
    }
  });
});
