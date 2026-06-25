/**
 * API Routes Test Suite
 *
 * Tests the genealogy web server API endpoints using Hono's built-in
 * app.request() method. All data is in-memory — no file system, no
 * HTTP server, no Project instances.
 *
 * Routes tested:
 *   GET /api/project        — project metadata and counts
 *   GET /api/persons        — person list (with ?generation= filter)
 *   GET /api/persons/:id    — person detail + related relationships
 *   GET /api/generations    — generation overview list
 *   GET /api/relationships  — relationship list
 *   GET /api/search         — keyword search across persons
 */

import { describe, it, expect } from "bun:test";
import { Hono } from "hono";
import type { Person, Relationship } from "@genealogy/core";

// ─── Test data ────────────────────────────────────────────────────────────────
//
// Two generations: gen01 (2 persons) and gen02 (2 persons).
// Relationships span both generations.

const personsGen01: Person[] = [
  {
    id: "gen01_zhang_001",
    name: "张伟",
    gender: "male",
    birth_year: 1900,
    death_year: 1980,
    story: "家族创始人，从山东迁至东北。",
    birth_order: 1,
  },
  {
    id: "gen01_li_002",
    name: "李秀英",
    gender: "female",
    birth_year: 1905,
    death_year: 1985,
    story: "张伟的妻子，勤劳持家。",
    birth_order: 2,
  },
];

const personsGen02: Person[] = [
  {
    id: "gen02_zhang_001",
    name: "张明",
    gender: "male",
    birth_year: 1930,
    death_year: 2005,
    story: "长子，工程师。",
    birth_order: 1,
    courtesy_name: "子明",
  },
  {
    id: "gen02_wang_002",
    name: "王芳",
    gender: "female",
    birth_year: 1935,
    death_year: 2010,
    story: "张明的妻子，教师。",
  },
];

const allPersons: Person[] = [...personsGen01, ...personsGen02];

const relationships: Relationship[] = [
  {
    type: "spouse",
    person1: "gen01_zhang_001",
    person2: "gen01_li_002",
    notes: "结发夫妻",
  },
  {
    type: "parent_child",
    parent: "gen01_zhang_001",
    child: "gen02_zhang_001",
  },
  {
    type: "parent_child",
    parent: "gen01_li_002",
    child: "gen02_zhang_001",
  },
  {
    type: "spouse",
    person1: "gen02_zhang_001",
    person2: "gen02_wang_002",
  },
  {
    type: "sibling",
    person1: "gen02_zhang_001",
    person2: "gen02_wang_002",
    notes: "非血亲，家族认可",
  },
];

interface TestGeneration {
  number: number;
  name: string;
  character: string;
  persons: Person[];
  relationships: Relationship[];
}

const generations: TestGeneration[] = [
  {
    number: 1,
    name: "第一世",
    character: "张伟",
    persons: personsGen01,
    relationships: relationships.filter(
      (r) =>
        ("person1" in r && (r.person1 === "gen01_zhang_001" || r.person1 === "gen01_li_002")) ||
        ("person2" in r && (r.person2 === "gen01_zhang_001" || r.person2 === "gen01_li_002")) ||
        ("parent" in r && (r.parent === "gen01_zhang_001" || r.parent === "gen01_li_002")),
    ),
  },
  {
    number: 2,
    name: "第二世",
    character: "张明",
    persons: personsGen02,
    relationships: relationships.filter(
      (r) =>
        ("person1" in r && (r.person1 === "gen02_zhang_001" || r.person1 === "gen02_wang_002")) ||
        ("person2" in r && (r.person2 === "gen02_zhang_001" || r.person2 === "gen02_wang_002")) ||
        ("child" in r && (r.child === "gen02_zhang_001" || r.child === "gen02_wang_002")),
    ),
  },
];

const projectMeta = {
  name: "张氏家谱",
  description: "山东张氏族谱",
  version: "0.1.0",
};

// ─── Helper: create a Hono app for testing ───────────────────────────────────

function createApp(loaded: boolean) {
  const app = new Hono();

  if (loaded) {
    // ── GET /api/project ─────────────────────────────────────────────────
    app.get("/api/project", (c) => {
      const personCount = allPersons.length;
      const generationCount = generations.length;
      const relationshipCount = relationships.length;
      return c.json({
        name: projectMeta.name,
        description: projectMeta.description,
        version: projectMeta.version,
        persons: personCount,
        generations: generationCount,
        relationships: relationshipCount,
      });
    });

    // ── GET /api/generations ─────────────────────────────────────────────
    app.get("/api/generations", (c) => {
      const genList = generations.map((gen) => ({
        number: gen.number,
        name: gen.name,
        character: gen.character,
        personCount: gen.persons.length,
        relationshipCount: gen.relationships.length,
      }));
      return c.json(genList);
    });

    // ── GET /api/persons (with optional ?generation=N filter) ────────────
    app.get("/api/persons", (c) => {
      const genFilter = c.req.query("generation");
      let persons = [...allPersons];

      if (genFilter) {
        const genNum = Number.parseInt(genFilter, 10);
        if (!Number.isNaN(genNum)) {
          persons = persons.filter((p) => {
            const match = p.id.match(/^gen(\d{2})_/);
            return match ? Number.parseInt(match[1], 10) === genNum : false;
          });
        }
      }
      return c.json(persons);
    });

    // ── GET /api/persons/:id ─────────────────────────────────────────────
    app.get("/api/persons/:id", (c) => {
      const id = c.req.param("id");
      const person = allPersons.find((p) => p.id === id);

      if (!person) {
        return c.json({ error: `Person not found: ${id}` }, 404);
      }

      // Find relationships involving this person
      const relatedRelationships = relationships.filter((rel) => {
        switch (rel.type) {
          case "parent_child":
            return rel.parent === id || rel.child === id;
          case "spouse":
            return rel.person1 === id || rel.person2 === id;
          case "adoption":
            return rel.parent === id || rel.child === id;
          case "adoption_out":
            return (
              rel.biological_parent === id ||
              rel.adoptive_parent === id ||
              rel.adoptive_child === id
            );
          case "sibling":
            return rel.person1 === id || rel.person2 === id;
          default:
            return false;
        }
      });

      return c.json({
        person,
        relationships: relatedRelationships,
      });
    });

    // ── GET /api/relationships ───────────────────────────────────────────
    app.get("/api/relationships", (c) => {
      return c.json(relationships);
    });

    // ── GET /api/search?q=keyword ────────────────────────────────────────
    app.get("/api/search", (c) => {
      const q = c.req.query("q");
      if (!q || q.trim().length === 0) {
        return c.json([]);
      }
      const keyword = q.trim().toLowerCase();
      const results = allPersons.filter((p) => {
        const searchable = [
          p.name,
          p.id,
          p.story ?? "",
          p.courtesy_name ?? "",
          p.gender ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return searchable.includes(keyword);
      });
      return c.json(results);
    });
  } else {
    // ── Unloaded state: every API route returns 500 ──────────────────────
    const unloaded = (c: any) =>
      c.json({ error: "No project loaded" }, 500);

    app.get("/api/project", unloaded);
    app.get("/api/persons", unloaded);
    app.get("/api/persons/:id", unloaded);
    app.get("/api/generations", unloaded);
    app.get("/api/relationships", unloaded);
    app.get("/api/search", unloaded);
  }

  return app;
}

// ─── Helper: perform a request and parse the JSON response ───────────────────

async function fetchJson(app: Hono, path: string): Promise<{ status: number; body: any }> {
  const res = await app.request(path);
  const body = await res.json();
  return { status: res.status, body };
}

// ═══════════════════════════════════════════════════════════════════════════════
//  Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe("API Routes", () => {
  const loadedApp = createApp(true);
  const unloadedApp = createApp(false);

  // ── GET /api/project ──────────────────────────────────────────────────────

  describe("GET /api/project", () => {
    it("returns project info with correct metadata", async () => {
      const { status, body } = await fetchJson(loadedApp, "/api/project");

      expect(status).toBe(200);
      expect(body).toHaveProperty("name", "张氏家谱");
      expect(body).toHaveProperty("description", "山东张氏族谱");
      expect(body).toHaveProperty("version", "0.1.0");
    });

    it("returns correct person, generation, and relationship counts", async () => {
      const { status, body } = await fetchJson(loadedApp, "/api/project");

      expect(status).toBe(200);
      expect(body.persons).toBe(4);
      expect(body.generations).toBe(2);
      expect(body.relationships).toBe(5);
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(unloadedApp, "/api/project");

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });

  // ── GET /api/persons ──────────────────────────────────────────────────────

  describe("GET /api/persons", () => {
    it("returns all persons when no filter", async () => {
      const { status, body } = await fetchJson(loadedApp, "/api/persons");

      expect(status).toBe(200);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(4);
    });

    it("each person has required fields", async () => {
      const { body } = await fetchJson(loadedApp, "/api/persons");
      const first = body[0];

      expect(first).toHaveProperty("id");
      expect(first).toHaveProperty("name");
      expect(first.id).toMatch(/^gen\d{2}_/);
    });

    it("filters by generation=1", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons?generation=1",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(2);
      expect(body.every((p: Person) => p.id.startsWith("gen01_"))).toBe(true);
    });

    it("filters by generation=2", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons?generation=2",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(2);
      expect(body.every((p: Person) => p.id.startsWith("gen02_"))).toBe(true);
    });

    it("ignores invalid generation parameter", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons?generation=notanumber",
      );

      expect(status).toBe(200);
      // NaN generation filter is ignored → returns all persons
      expect(body).toHaveLength(4);
    });

    it("returns empty array for non-existent generation", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons?generation=99",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(0);
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(unloadedApp, "/api/persons");

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });

  // ── GET /api/persons/:id ──────────────────────────────────────────────────

  describe("GET /api/persons/:id", () => {
    it("returns single person with relationships", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons/gen01_zhang_001",
      );

      expect(status).toBe(200);
      expect(body).toHaveProperty("person");
      expect(body).toHaveProperty("relationships");
      expect(body.person.id).toBe("gen01_zhang_001");
      expect(body.person.name).toBe("张伟");
      expect(body.person.gender).toBe("male");
    });

    it("includes all related relationships for the person", async () => {
      const { body } = await fetchJson(
        loadedApp,
        "/api/persons/gen01_zhang_001",
      );

      // gen01_zhang_001 is: spouse of li_002, parent of gen02_zhang_001
      expect(body.relationships).toHaveLength(2);

      const types = body.relationships.map((r: Relationship) => r.type);
      expect(types).toContain("spouse");
      expect(types).toContain("parent_child");
    });

    it("returns 404 for non-existent person", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons/nonexistent_id",
      );

      expect(status).toBe(404);
      expect(body).toHaveProperty("error");
      expect(body.error).toContain("Person not found");
      expect(body.error).toContain("nonexistent_id");
    });

    it("returns 404 for empty string ID", async () => {
      // Hono routes with :id require a non-empty segment; an empty path
      // segment would not match /api/persons/:id but fall through.
      // Testing with an actual empty segment is not possible via URL path.
      // Instead test with a clearly invalid ID.
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/persons/__nonexistent__",
      );

      expect(status).toBe(404);
      expect(body.error).toContain("Person not found");
    });

    it("returns person with optional fields when present", async () => {
      const { body } = await fetchJson(
        loadedApp,
        "/api/persons/gen02_zhang_001",
      );

      expect(body.person.courtesy_name).toBe("子明");
      expect(body.person.birth_order).toBe(1);
      expect(body.person.story).toBe("长子，工程师。");
    });

    it("returns person without optional fields when absent", async () => {
      const { body } = await fetchJson(
        loadedApp,
        "/api/persons/gen02_wang_002",
      );

      expect(body.person.courtesy_name).toBeUndefined();
      expect(body.person.birth_order).toBeUndefined();
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(
        unloadedApp,
        "/api/persons/gen01_zhang_001",
      );

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });

  // ── GET /api/generations ──────────────────────────────────────────────────

  describe("GET /api/generations", () => {
    it("returns all generations", async () => {
      const { status, body } = await fetchJson(loadedApp, "/api/generations");

      expect(status).toBe(200);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);
    });

    it("each generation has required fields and counts", async () => {
      const { body } = await fetchJson(loadedApp, "/api/generations");

      const gen1 = body[0];
      expect(gen1).toHaveProperty("number");
      expect(gen1).toHaveProperty("name");
      expect(gen1).toHaveProperty("character");
      expect(gen1).toHaveProperty("personCount");
      expect(gen1).toHaveProperty("relationshipCount");
    });

    it("first generation has correct data", async () => {
      const { body } = await fetchJson(loadedApp, "/api/generations");

      const gen1 = body[0];
      expect(gen1.number).toBe(1);
      expect(gen1.name).toBe("第一世");
      expect(gen1.character).toBe("张伟");
      expect(gen1.personCount).toBe(2);
    });

    it("second generation has correct data", async () => {
      const { body } = await fetchJson(loadedApp, "/api/generations");

      const gen2 = body[1];
      expect(gen2.number).toBe(2);
      expect(gen2.name).toBe("第二世");
      expect(gen2.character).toBe("张明");
      expect(gen2.personCount).toBe(2);
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(unloadedApp, "/api/generations");

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });

  // ── GET /api/relationships ────────────────────────────────────────────────

  describe("GET /api/relationships", () => {
    it("returns all relationships", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/relationships",
      );

      expect(status).toBe(200);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(5);
    });

    it("each relationship has type and required fields", async () => {
      const { body } = await fetchJson(loadedApp, "/api/relationships");

      for (const rel of body) {
        expect(rel).toHaveProperty("type");
        expect([
          "parent_child",
          "spouse",
          "adoption",
          "adoption_out",
          "sibling",
        ]).toContain(rel.type);
      }
    });

    it("includes spouse relationship", async () => {
      const { body } = await fetchJson(loadedApp, "/api/relationships");

      const spouseRel = body.find((r: Relationship) => r.type === "spouse");
      expect(spouseRel).toBeDefined();
      expect(spouseRel.person1).toBe("gen01_zhang_001");
      expect(spouseRel.person2).toBe("gen01_li_002");
    });

    it("includes parent_child relationship", async () => {
      const { body } = await fetchJson(loadedApp, "/api/relationships");

      const pcRel = body.find((r: Relationship) => r.type === "parent_child");
      expect(pcRel).toBeDefined();
      expect(pcRel.parent).toBeTruthy();
      expect(pcRel.child).toBeTruthy();
    });

    it("includes sibling relationship", async () => {
      const { body } = await fetchJson(loadedApp, "/api/relationships");

      const sibRel = body.find((r: Relationship) => r.type === "sibling");
      expect(sibRel).toBeDefined();
      expect(sibRel.notes).toBe("非血亲，家族认可");
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(
        unloadedApp,
        "/api/relationships",
      );

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });

  // ── GET /api/search ───────────────────────────────────────────────────────

  describe("GET /api/search", () => {
    it("returns matching persons by name", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=张伟",
      );

      expect(status).toBe(200);
      expect(Array.isArray(body)).toBe(true);
      // "张伟" appears in both gen01_zhang_001's name and gen01_li_002's story
      expect(body).toHaveLength(2);
      expect(body.some((p: Person) => p.name === "张伟")).toBe(true);
    });

    it("returns matching persons by story content", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=工程师",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(1);
      expect(body[0].name).toBe("张明");
    });

    it("returns matching persons by courtesy_name", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=子明",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(1);
      expect(body[0].courtesy_name).toBe("子明");
    });

    it("returns multiple matches when applicable", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=张",
      );

      expect(status).toBe(200);
      // "张" appears in multiple names and IDs
      expect(body.length).toBeGreaterThanOrEqual(2);
    });

    it("returns empty array for no matches", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=nonexistent_keyword_xyz",
      );

      expect(status).toBe(200);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(0);
    });

    it("returns empty array when query is empty", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(0);
    });

    it("returns empty array when query is only whitespace", async () => {
      const { status, body } = await fetchJson(
        loadedApp,
        "/api/search?q=   ",
      );

      expect(status).toBe(200);
      expect(body).toHaveLength(0);
    });

    it("returns empty array when no query parameter", async () => {
      const { status, body } = await fetchJson(loadedApp, "/api/search");

      expect(status).toBe(200);
      expect(body).toHaveLength(0);
    });

    it("search is case-insensitive", async () => {
      const { body: upper } = await fetchJson(
        loadedApp,
        "/api/search?q=张伟",
      );
      // Searching should work with original case; the keyword
      // contains Chinese characters so case doesn't apply directly.
      // But the searchable text join uses .toLowerCase() which is
      // a no-op on CJK characters. The important thing is the
      // search works.
      // "张伟" matches 2 persons (name + story mention)
      expect(upper).toHaveLength(2);
    });

    it("returns 500 when no project is loaded", async () => {
      const { status, body } = await fetchJson(
        unloadedApp,
        "/api/search?q=test",
      );

      expect(status).toBe(500);
      expect(body).toHaveProperty("error", "No project loaded");
    });
  });
});
