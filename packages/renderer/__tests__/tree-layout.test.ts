/**
 * Modern tree spacing. Spouses are cards to the right of the bloodline
 * anchor; every spouse adds width, and cards must not intersect.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { renderModernTemplate } from "../src/modern";
import type { TemplateData } from "@genealogy/core";

const require = createRequire(import.meta.url);
const d3 = require("../assets/vendor/d3.min.js");

interface PersonNode {
  data: { id: string; spouses: { id: string }[] };
  children?: PersonNode[];
}

interface HierarchyNode {
  x: number;
  y: number;
  data: PersonNode;
  parent: HierarchyNode | null;
  children?: HierarchyNode[];
  descendants: () => HierarchyNode[];
}

interface Metrics {
  cardW: number;
  cardH: number;
  depthPitch: number;
  coupleGap: number;
  neighborGap: number;
  spouseCenter: (index: number) => number;
  leftExtent: (node: HierarchyNode) => number;
  rightExtent: (node: HierarchyNode) => number;
  separation: (a: HierarchyNode, b: HierarchyNode) => number;
  absoluteBounds: (node: HierarchyNode) => {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  generationRows: (
    nodes: Array<{ y: number; depth: number; data: { data: { generation?: number } } }>,
  ) => Array<{ y: number; generation: number }>;
}

interface CardRect {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

function loadMetrics(): Metrics {
  const src = readFileSync(
    join(import.meta.dir, "../assets/js/tree-metrics.js"),
    "utf8",
  );
  const sandbox: { GenealogyTreeMetrics?: Metrics } = {};
  new Function("globalThis", src)(sandbox);
  if (!sandbox.GenealogyTreeMetrics) {
    throw new Error("GenealogyTreeMetrics was not installed");
  }
  return sandbox.GenealogyTreeMetrics;
}

function person(
  id: string,
  spouseIds: string[] = [],
  children: PersonNode[] = [],
): PersonNode {
  return {
    data: {
      id,
      spouses: spouseIds.map((sid) => ({ id: sid })),
    },
    children,
  };
}

function layout(
  data: PersonNode,
  separation: (a: HierarchyNode, b: HierarchyNode) => number,
  nodeSize: [number, number],
): HierarchyNode {
  const root = d3.hierarchy(data) as HierarchyNode;
  d3.tree().nodeSize(nodeSize).separation(separation)(root);
  return root;
}

function byId(root: HierarchyNode, id: string): HierarchyNode {
  const found = root.descendants().find((node) => node.data.data.id === id);
  if (!found) throw new Error("missing node " + id);
  return found;
}

function cardsOf(root: HierarchyNode, metrics: Metrics): CardRect[] {
  const halfW = metrics.cardW / 2;
  const halfH = metrics.cardH / 2;
  const rects: CardRect[] = [];
  for (const node of root.descendants()) {
    const id = node.data.data.id;
    rects.push({
      id,
      x0: node.x - halfW,
      x1: node.x + halfW,
      y0: node.y - halfH,
      y1: node.y + halfH,
    });
    const spouses = node.data.data.spouses;
    for (let i = 0; i < spouses.length; i++) {
      const center = node.x + metrics.spouseCenter(i);
      rects.push({
        id: id + "/" + spouses[i].id,
        x0: center - halfW,
        x1: center + halfW,
        y0: node.y - halfH,
        y1: node.y + halfH,
      });
    }
  }
  return rects;
}

/** Positive result is an overlap depth on both axes. */
function overlapArea(a: CardRect, b: CardRect): number {
  const width = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const height = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (width <= 0 || height <= 0) return 0;
  return width * height;
}

function expectNoOverlap(rects: CardRect[]): void {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const area = overlapArea(rects[i], rects[j]);
      expect(area, `${rects[i].id} overlaps ${rects[j].id}`).toBe(0);
    }
  }
}

const metrics = loadMetrics();

describe("modern tree household width", () => {
  test("siblings and cousins share one gap, tighter than the old pitch", () => {
    const data = person("r", [], [
      person("a", [], [person("a1"), person("a2"), person("a3")]),
      person("b", [], [person("b1")]),
      person("c"),
    ]);
    const root = layout(data, metrics.separation, [1, metrics.depthPitch]);
    const pitch = metrics.cardW + metrics.neighborGap;

    expect(byId(root, "a2").x - byId(root, "a1").x).toBeCloseTo(pitch, 6);
    expect(byId(root, "b1").x - byId(root, "a3").x).toBeCloseTo(pitch, 6);
    expect(byId(root, "c").x - byId(root, "b").x).toBeCloseTo(pitch, 6);
    expect(byId(root, "a").y - root.y).toBe(metrics.depthPitch);
    expect(metrics.depthPitch - metrics.cardH).toBe(metrics.neighborGap);
    expect(byId(root, "a1").y - byId(root, "a").y - metrics.cardH).toBe(metrics.neighborGap);
    expect(metrics.neighborGap).toBeGreaterThan(metrics.coupleGap);
    expectNoOverlap(cardsOf(root, metrics));
  });

  test("each row gets one generation label from the person, else the depth", () => {
    const rows = metrics.generationRows([
      { y: 88, depth: 1, data: { data: { generation: 2 } } },
      { y: 0, depth: 0, data: { data: { generation: 1 } } },
      { y: 88, depth: 1, data: { data: { generation: 9 } } },
      { y: 176, depth: 2, data: { data: {} } },
    ]);
    expect(rows).toEqual([
      { y: 0, generation: 1 },
      { y: 88, generation: 2 },
      { y: 176, generation: 3 },
    ]);
  });

  test("several spouses sit in a row and push only the following sibling", () => {
    const data = person("p", [], [
      person("a"),
      person("b", ["b1", "b2", "b3"]),
      person("c"),
    ]);
    const root = layout(data, metrics.separation, [1, metrics.depthPitch]);
    const a = byId(root, "a");
    const b = byId(root, "b");
    const c = byId(root, "c");

    expect(b.x - a.x).toBeCloseTo(
      metrics.rightExtent(a) + metrics.leftExtent(b) + metrics.neighborGap,
      6,
    );
    expect(c.x - b.x).toBeCloseTo(
      metrics.rightExtent(b) + metrics.leftExtent(c) + metrics.neighborGap,
      6,
    );

    const centers = b.data.data.spouses.map((_, index) => metrics.spouseCenter(index));
    expect(centers).toEqual([148, 296, 444]);
    for (let i = 0; i < centers.length; i++) {
      const leftEdge = i === 0 ? metrics.cardW / 2 : centers[i - 1] + metrics.cardW / 2;
      expect(centers[i] - metrics.cardW / 2 - leftEdge).toBe(metrics.coupleGap);
    }

    expectNoOverlap(cardsOf(root, metrics));
  });

  test("spouses on an inner cousin clear the next branch", () => {
    const data = person("r", [], [
      person("a", [], [person("a1", ["s1", "s2"])]),
      person("b", [], [person("b1")]),
    ]);
    const root = layout(data, metrics.separation, [1, metrics.depthPitch]);
    const a1 = byId(root, "a1");
    const b1 = byId(root, "b1");

    expect(b1.x - a1.x).toBeCloseTo(
      metrics.rightExtent(a1) + metrics.leftExtent(b1) + metrics.neighborGap,
      6,
    );
    const bounds = metrics.absoluteBounds(a1);
    expect(bounds.right - a1.x).toBeCloseTo(metrics.rightExtent(a1), 6);
    expect(bounds.right).toBeGreaterThan(a1.x + metrics.cardW / 2);
    expectNoOverlap(cardsOf(root, metrics));
  });

  test("modern template loads the metrics before the tree script", () => {
    const data: TemplateData = {
      project: { name: "测试", description: "" },
      generations: [],
      allPersons: [],
      allRelationships: [],
      totalPersons: 0,
      totalGenerations: 0,
      totalRelationships: 0,
    };
    const html = renderModernTemplate(data);
    const metricsAt = html.indexOf("./assets/js/tree-metrics.js");
    const appAt = html.indexOf("./assets/js/app.js");
    expect(metricsAt).toBeGreaterThan(-1);
    expect(appAt).toBeGreaterThan(metricsAt);
  });
});
