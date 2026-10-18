/**
 * 视觉 Token 单一声明处守卫
 *
 * 约定（DESIGN.md Token 纪律 / 「每个事实一个家」）：
 *   1. `--sa-*` 只在 prototypes/shared/tokens.css 声明一次，web 侧不得再声明；
 *   2. web 代码引用的每个 `--sa-*` 都必须在那一处有声明；
 *   3. web 代码里不得出现无前缀的 `var(--x)`（历史命名 `--bg` / `--accent` 之类）。
 *
 * 这三条一旦破了就是"同一个事实写了两遍"——同一个 token 会有两个值，改一处必漂。
 * 破了就改代码，不要放宽本测试。
 */
import { describe, test, expect } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const repoRoot = join(import.meta.dir, "..", "..", "..");
const tokensPath = join(repoRoot, "prototypes", "shared", "tokens.css");
const webSrcRoot = join(repoRoot, "packages", "web", "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(css|tsx|ts)$/.test(entry)) out.push(p);
  }
  return out;
}

const tokensCss = readFileSync(tokensPath, "utf8");
const declared = new Set(
  [...tokensCss.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]),
);
const webFiles = walk(webSrcRoot);

describe("视觉 token 单一声明处", () => {
  test("web 侧不再声明任何 token", () => {
    const offenders: string[] = [];
    for (const file of webFiles) {
      const text = readFileSync(file, "utf8");
      for (const line of text.split("\n")) {
        // 跳过注释行：注释里会提到 --sa-* 名字，但不是声明
        if (/^\s*(\/\*|\*|\/\/)/.test(line)) continue;
        if (/(?:^|\s)--[\w-]+\s*:/.test(line)) {
          offenders.push(`${file.replace(repoRoot + "\\", "")}: ${line.trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  test("web 引用的每个 token 都在 tokens.css 声明", () => {
    const missing = new Set<string>();
    for (const file of webFiles) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/var\(\s*--([\w-]+)/g)) {
        if (!declared.has(m[1])) missing.add(`--${m[1]} (${file.split("src")[1]})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  test("web 不再引用无前缀 token", () => {
    const offenders: string[] = [];
    for (const file of webFiles) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/var\(\s*--([\w-]+)/g)) {
        if (!m[1].startsWith("sa-")) offenders.push(`--${m[1]} (${file.split("src")[1]})`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("工具版本单一来源", () => {
  test("页面与源码不写字面版本号", () => {
    const offenders: string[] = [];
    for (const file of walk(webSrcRoot)) {
      const text = readFileSync(file, "utf8");
      // 形如 v0.1.0 / "0.1.0" 的版本字面量（排除注释行）
      for (const line of text.split("\n")) {
        if (/^\s*(\/\*|\*|\/\/)/.test(line)) continue;
        if (/\bv?\d+\.\d+\.\d+\b/.test(line)) {
          offenders.push(`${file.replace(repoRoot + "\\", "")}: ${line.trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
