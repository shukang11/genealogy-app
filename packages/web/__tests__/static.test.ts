/**
 * Static file serving + SSR route tests
 *
 * Uses app.request() to test Hono routes without a real HTTP server.
 */

import { describe, test, expect } from "bun:test";
import { app } from "../src/server";

// ─── Static asset serving (templates/assets/ → /assets/*) ────────────────

describe("/assets/* — static file serving", () => {
  test("serves an existing asset file (200)", async () => {
    const res = await app.request("/assets/vendor/tailwind.js");
    expect(res.status).toBe(200);
  });

  test("serves an existing CSS asset (200)", async () => {
    const res = await app.request(
      "/assets/vendor/fontawesome/css/all.min.css",
    );
    expect(res.status).toBe(200);
  });

  test("returns 404 for non-existent asset", async () => {
    const res = await app.request("/assets/nonexistent.js");
    expect(res.status).toBe(404);
  });
});

// ─── Non-existent routes ──────────────────────────────────────────────────

describe("unmatched routes", () => {
  test("GET /nonexistent returns 404", async () => {
    const res = await app.request("/nonexistent");
    expect(res.status).toBe(404);
  });
});

// ─── Path traversal security — /assets/* ──────────────────────────────────

describe("path traversal — /assets/*", () => {
  test("GET /assets/../../../package.json returns 404", async () => {
    const res = await app.request("/assets/../../../package.json");
    expect(res.status).toBe(404);
  });

  test("GET /assets/..%2F..%2F..%2Fpackage.json (URL-encoded) returns 404", async () => {
    const res = await app.request(
      "/assets/..%2F..%2F..%2Fpackage.json",
    );
    expect(res.status).toBe(404);
  });
});

// ─── Output serving — /output/* (no project loaded) ───────────────────────

describe("/output/* — served output (no project loaded)", () => {
  test("GET /output/index.html returns 404 when no project is loaded", async () => {
    const res = await app.request("/output/index.html");
    expect(res.status).toBe(404);
  });

  test("GET /output/ returns 404 when no project is loaded", async () => {
    const res = await app.request("/output/");
    expect(res.status).toBe(404);
  });
});

// ─── Path traversal security — /output/* ──────────────────────────────────

describe("path traversal — /output/*", () => {
  test("GET /output/../../../etc/passwd returns 404", async () => {
    const res = await app.request("/output/../../../etc/passwd");
    expect(res.status).toBe(404);
  });

  test("GET /output/../../../package.json returns 404", async () => {
    const res = await app.request("/output/../../../package.json");
    expect(res.status).toBe(404);
  });

  test("GET /output/..%2F..%2F..%2Fetc%2Fpasswd (URL-encoded) returns 404", async () => {
    const res = await app.request(
      "/output/..%2F..%2F..%2Fetc%2Fpasswd",
    );
    expect(res.status).toBe(404);
  });
});
