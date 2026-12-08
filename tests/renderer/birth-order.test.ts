import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compareBirthOrder, rankText } from "../../src/renderer/birth-order";

describe("rankText", () => {
  test("returns trimmed birth_order_text", () => {
    expect(rankText("  长子  ")).toBe("长子");
  });

  test("omits blank text instead of inventing a rank", () => {
    expect(rankText("")).toBeUndefined();
    expect(rankText("   ")).toBeUndefined();
    expect(rankText(1)).toBeUndefined();
    expect(rankText(null)).toBeUndefined();
    expect(rankText(undefined)).toBeUndefined();
  });
});

describe("compareBirthOrder", () => {
  test("sorts by birth order, then birth year, then id", () => {
    expect(compareBirthOrder({ id: "a", birthOrder: 0 }, { id: "b", birthOrder: 1 })).toBeLessThan(0);
    expect(
      compareBirthOrder({ id: "a", birthYear: 1630 }, { id: "b", birthOrder: 2 }),
    ).toBeGreaterThan(0);
    expect(compareBirthOrder({ id: "b", birthOrder: 1 }, { id: "a", birthOrder: 1 })).toBeGreaterThan(0);
  });

  test("uses the missing-order key only when order and year are both absent", () => {
    expect(compareBirthOrder({ id: "a" }, { id: "b", birthYear: 10000 })).toBeLessThan(0);
    expect(compareBirthOrder({ id: "a" }, { id: "b", birthYear: 9998 })).toBeGreaterThan(0);
    expect(compareBirthOrder({ id: "m", birthYear: 9999 }, { id: "m" })).toBe(0);
  });
});

describe("missing-order key", () => {
  test("is not redeclared in the pdf template or the drawer", () => {
    const pdf = readFileSync(join(import.meta.dir, "../../src/renderer/pdf.ts"), "utf8");
    const panel = readFileSync(join(import.meta.dir, "../../src/renderer/person-panel.ts"), "utf8");
    expect(pdf).not.toContain("9999");
    expect(panel).not.toContain("9999");
  });
});
