import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 导出站自带资产的守位测试。
 *
 * 单一事实源在 `prototypes/shared/`（原型与维护台共用同一份 UI 源），
 * `packages/renderer/assets/` 里是生成期要发出去的副本。两处都会有，
 * 所以用这里的逐字节比对挡住「只改了一边」：
 *
 * - `tokens.css` 只比 `:root` 块（导出站不带维护台规则）。
 * - `detail-panel.css`、`person-panel.js` 整文件比（后者另有一份
 *   `person-panel.test.ts` 从 TS 源码重建后比对，挡住「改了 TS 没重新构建」）。
 *
 * 副本一旦漂移，改副本没有用：先改源，再同步。
 */

const ROOT = join(import.meta.dir, "../../..");
const PROTOTYPES = join(ROOT, "prototypes/shared");
const RENDERER = join(ROOT, "packages/renderer/assets");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function rootBlock(css: string): string {
  const match = css.match(/:root\s*\{[^}]*\}/);
  if (!match) throw new Error("tokens.css 里找不到 :root 块");
  return match[0];
}

describe("导出站自带资产与原型单源一致", () => {
  test("tokens.css 的 :root 与 prototypes/shared/tokens.css 逐字节一致", () => {
    const source = rootBlock(read(join(PROTOTYPES, "tokens.css")));
    const shipped = rootBlock(read(join(RENDERER, "css/tokens.css")));
    expect(shipped).toBe(source);
  });

  test("导出站的 tokens.css 不带维护台规则", () => {
    const shipped = read(join(RENDERER, "css/tokens.css"));
    // 只看「开了规则块」，不看注释里提到类名
    expect(shipped).not.toMatch(/^\.sa-[\w-]+[\s,{:.\[]/m);
    expect(shipped.trim().startsWith("/*")).toBe(true);
  });

  test("detail-panel.css 与 prototypes/shared 的副本逐字节一致", () => {
    expect(read(join(RENDERER, "css/detail-panel.css"))).toBe(
      read(join(PROTOTYPES, "assets/css/detail-panel.css")),
    );
  });

  test("person-panel.js 与 prototypes/shared 的副本逐字节一致", () => {
    expect(read(join(RENDERER, "js/person-panel.js"))).toBe(
      read(join(PROTOTYPES, "assets/js/person-panel.js")),
    );
  });
});
