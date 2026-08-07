/**
 * ResourceManager tests.
 * Uses a temp directory per test; cleaned up after each test.
 */

import { describe, test, expect, afterEach } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ResourceManager } from "./resources";
import type { Person } from "./models";
import type { ProjectData } from "./types";

const tmpDirs: string[] = [];

function makeProject(): string {
  const dir = mkdtempSync(join(tmpdir(), "genealogy-res-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Minimal valid PNG bytes (1x1). */
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

describe("ResourceManager", () => {
  describe("addResource", () => {
    test("writes hash-named file under resources/ and returns project-relative path", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const rel = await rm.addResource({ buffer: PNG_BYTES, filename: "photo.png" });
      expect(rel).toMatch(/^resources\/[0-9a-f]{12}\.png$/);
      expect(existsSync(join(projectPath, rel))).toBe(true);
    });

    test("dedupes identical content to the same path with a single file", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const a = await rm.addResource({ buffer: PNG_BYTES, filename: "a.png" });
      const b = await rm.addResource({ buffer: PNG_BYTES, filename: "b.png" });
      expect(a).toBe(b);
      expect(readdirSync(join(projectPath, "resources")).length).toBe(1);
    });

    test("rejects non-image content", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const text = new TextEncoder().encode("definitely not an image");
      expect(rm.addResource({ buffer: text, filename: "note.txt" })).rejects.toThrow(
        "仅支持图片文件",
      );
    });

    test("rejects call with neither path nor buffer", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      expect(rm.addResource({})).rejects.toThrow(
        "addResource requires either path or buffer",
      );
    });

    test("reads from a path when provided", async () => {
      const projectPath = makeProject();
      const srcPath = join(projectPath, "in.png");
      writeFileSync(srcPath, PNG_BYTES);
      const rm = new ResourceManager(projectPath);
      const rel = await rm.addResource({ path: srcPath });
      expect(rel).toMatch(/^resources\/[0-9a-f]{12}\.png$/);
      expect(existsSync(join(projectPath, rel))).toBe(true);
    });

    test("detects SVG content without a filename", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const svg = new TextEncoder().encode(
        '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>',
      );
      const rel = await rm.addResource({ buffer: svg });
      expect(rel).toMatch(/^resources\/[0-9a-f]{12}\.svg$/);
      expect(existsSync(join(projectPath, rel))).toBe(true);
    });

    test("returns the suffixed path when the base hash name collides", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      mkdirSync(join(projectPath, "resources"), { recursive: true });
      const digest = createHash("sha256").update(PNG_BYTES).digest("hex").slice(0, 12);
      // Seed a DIFFERENT file at the base name to force a -<n> suffix.
      writeFileSync(
        join(projectPath, "resources", `${digest}.png`),
        new Uint8Array([1, 2, 3]),
      );
      const rel = await rm.addResource({ buffer: PNG_BYTES, filename: "p.png" });
      expect(rel).toBe(`resources/${digest}-1.png`);
      expect(existsSync(join(projectPath, rel))).toBe(true);
    });
  });

  describe("removeResource", () => {
    test("deletes an existing file and returns true", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const rel = await rm.addResource({ buffer: PNG_BYTES, filename: "p.png" });
      const name = rel.split("/")[1];
      expect(rm.removeResource(name)).toBe(true);
      expect(existsSync(join(projectPath, rel))).toBe(false);
    });

    test("returns false for a missing file", () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      expect(rm.removeResource("nope.png")).toBe(false);
    });

    test("rejects path-traversal filenames without deleting outside resources", () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const outside = join(projectPath, "target.txt");
      writeFileSync(outside, "keep me");
      expect(rm.removeResource("../target.txt")).toBe(false);
      expect(existsSync(outside)).toBe(true);
    });
  });

  describe("listResources", () => {
    test("returns filenames in ascending order", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const b = await rm.addResource({ buffer: PNG_BYTES, filename: "b.png" });
      const a = await rm.addResource({ buffer: PNG_BYTES, filename: "a.png" });
      void a;
      void b;
      // Only one file exists (dedup), so add a second distinct image to verify sort.
      const webp = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      ]);
      await rm.addResource({ buffer: webp, filename: "w.webp" });
      const list = rm.listResources();
      expect(list).toEqual([...list].sort());
      expect(list.length).toBe(2);
    });
  });

function projectData(projectPath: string, persons: Array<{ id: string; photos?: string[] }>): ProjectData {
  return {
    projectPath,
    genealogyConfig: { project: { name: "t" } },
    generations: [
      {
        number: 1,
        dirName: "gen01_x",
        generationName: "x",
        persons: persons as Person[],
        relationships: [],
      },
    ],
  };
}

  describe("validatePhotos", () => {
    test("warns for a missing referenced file", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const data = projectData(projectPath, [{ id: "gen01_x_001", photos: ["resources/missing.jpg"] }]);
      const results = rm.validatePhotos(data);
      expect(results).toHaveLength(1);
      expect(results[0].type).toBe("warning");
      expect(results[0].category).toBe("resources");
      expect(results[0].message).toContain("missing.jpg");
      expect(results[0].message).toContain("gen01_x_001");
    });

    test("skips empty photos arrays", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const data = projectData(projectPath, [{ id: "gen01_x_001", photos: [] }, { id: "gen01_x_002" }]);
      expect(rm.validatePhotos(data)).toEqual([]);
    });

    test("no warning when referenced file exists", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const rel = await rm.addResource({ buffer: PNG_BYTES, filename: "ok.png" });
      const data = projectData(projectPath, [{ id: "gen01_x_001", photos: [rel] }]);
      expect(rm.validatePhotos(data)).toEqual([]);
    });
  });

  describe("countReferences", () => {
    test("counts both prefixed and bare references", async () => {
      const projectPath = makeProject();
      const rm = new ResourceManager(projectPath);
      const data = projectData(projectPath, [
        { id: "gen01_x_001", photos: ["resources/photo.png", "photo.png"] },
        { id: "gen01_x_002", photos: ["resources/other.png"] },
        { id: "gen01_x_003", photos: ["resources/photo.png"] },
      ]);
      expect(rm.countReferences(data, "photo.png")).toBe(3);
      expect(rm.countReferences(data, "other.png")).toBe(1);
      expect(rm.countReferences(data, "absent.png")).toBe(0);
    });
  });
});
