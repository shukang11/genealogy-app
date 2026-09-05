/**
 * Tests for generationLabel — the shared generation display-label rule.
 *
 * Rule: an ordinal term (第…世) renders on its own; a title like 始祖 gets the
 * "第N世 · title" prefix; a blank name falls back to "第N世".
 */

import { describe, test, expect } from "bun:test";
import { generationLabel } from "../src/generation-label";

describe("generationLabel", () => {
  test("ordinal terms are de-duplicated (no 第N世 · 第N世)", () => {
    expect(generationLabel(1, "第一世")).toBe("第一世");
    expect(generationLabel(2, "第二世")).toBe("第二世");
    expect(generationLabel(11, "第十一世")).toBe("第十一世");
  });

  test("founder titles get the 第N世 prefix", () => {
    expect(generationLabel(1, "始祖")).toBe("第1世 · 始祖");
    expect(generationLabel(1, "始迁祖")).toBe("第1世 · 始迁祖");
  });

  test("custom / partial names get the prefix", () => {
    expect(generationLabel(3, "某支")).toBe("第3世 · 某支");
    expect(generationLabel(4, "高祖")).toBe("第4世 · 高祖");
  });

  test("blank name falls back to 第N世", () => {
    expect(generationLabel(1, "")).toBe("第1世");
    expect(generationLabel(1, undefined)).toBe("第1世");
    expect(generationLabel(1, null)).toBe("第1世");
    expect(generationLabel(2, "   ")).toBe("第2世");
  });

  test("ordinal detection is anchored (prefix/suffix variants count as titles)", () => {
    // Must start with 第 and end with 世 to be considered a complete ordinal.
    expect(generationLabel(1, "始祖一世")).toBe("第1世 · 始祖一世");
    expect(generationLabel(1, "第始祖")).toBe("第1世 · 第始祖");
  });
});