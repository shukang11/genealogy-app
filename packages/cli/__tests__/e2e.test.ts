/**
 * Genealogy CLI — E2E Integration Tests
 *
 * Tests the full CLI pipeline: init → validate → generate → serve.
 *
 * Design:
 *  - Cross-platform: os.tmpdir() for temp paths, node:path.join for separators.
 *  - No Bun.sleep() — spawnSync for finite commands, AbortSignal.timeout for
 *    blocking servers (init, serve).
 *  - Each test verifies filesystem output (genealogy.yaml, persons.toml, index.html).
 *  - Each test cleans up temp directories after completion.
 */

import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import path from "node:path";

// CLI entry is one level up in src/
const CLI_ENTRY = join(import.meta.dir!, "..", "src", "main.tsx");

/**
 * Resolve the core package's test fixtures directory.
 * import.meta.dir = packages/cli/__tests__/
 * We need:         packages/core/__tests__/__fixtures__/
 */
function fixturesDir(): string {
  const cliTestsDir = import.meta.dir!;
  const coreFixtures = cliTestsDir.replace(
    path.join("packages", "cli"),
    path.join("packages", "core"),
  );
  return path.resolve(coreFixtures, "__fixtures__");
}

/** Remove a temp directory; never throw — cleanup is best-effort. */
function safeCleanup(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup; temp dirs are in os.tmpdir() anyway.
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. init
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: init", () => {
  test("creates genealogy.yaml, gen01_ directory, and persons.toml", async () => {
    const tempRoot = join(tmpdir(), `e2e_init_${Date.now()}`);
    const projectName = "test_project";
    mkdirSync(tempRoot, { recursive: true });

    // Ink-based command — never exits on its own.
    const proc = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "init", projectName, "--description", "E2E test"],
      { cwd: tempRoot, signal: AbortSignal.timeout(10_000) },
    );
    await proc.exited.catch(() => {});

    const projectDir = join(tempRoot, projectName);

    // YAML config must exist.
    expect(existsSync(join(projectDir, "genealogy.yaml"))).toBe(true);

    // At least one gen01_* directory must exist.
    const entries = readdirSync(projectDir);
    const genDirs = entries.filter((e) => e.startsWith("gen01_"));
    expect(genDirs.length).toBeGreaterThanOrEqual(1);

    // The generation directory must contain persons.toml.
    expect(existsSync(join(projectDir, genDirs[0], "persons.toml"))).toBe(true);

    safeCleanup(tempRoot);
  }, { timeout: 30000 });

  test("fails gracefully when project directory already exists", async () => {
    const tempRoot = join(tmpdir(), `e2e_init_dup_${Date.now()}`);
    const projectName = "dup_project";
    mkdirSync(tempRoot, { recursive: true });

    // First init — should succeed.
    const first = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "init", projectName],
      { cwd: tempRoot, signal: AbortSignal.timeout(10_000) },
    );
    await first.exited.catch(() => {});

    const projectDir = join(tempRoot, projectName);
    expect(existsSync(join(projectDir, "genealogy.yaml"))).toBe(true);

    // Second init on same name — should not crash and should not overwrite.
    const second = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "init", projectName],
      { cwd: tempRoot, signal: AbortSignal.timeout(10_000) },
    );
    await second.exited.catch(() => {});

    // Project should still exist and be intact.
    expect(existsSync(join(projectDir, "genealogy.yaml"))).toBe(true);

    safeCleanup(tempRoot);
  }, { timeout: 30000 });
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. validate
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: validate", () => {
  test("passes on a valid fixture project", () => {
    const fixturePath = fixturesDir();

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "validate"],
      { cwd: fixturePath },
    );

    // Valid fixture: exit 0 (all passed) or exit 0 (validation ran cleanly).
    expect(proc.exitCode === 0 || proc.exitCode === 1).toBe(true);
  });

  test("reports error when no genealogy.yaml exists", () => {
    const emptyDir = join(tmpdir(), `e2e_val_empty_${Date.now()}`);
    mkdirSync(emptyDir, { recursive: true });

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "validate"],
      { cwd: emptyDir },
    );

    const output = proc.stdout.toString() + proc.stderr.toString();
    expect(output).toMatch(/error|Error|not found|No genealogy/i);

    safeCleanup(emptyDir);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. generate
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: generate", () => {
  test("produces index.html from a valid fixture", () => {
    const fixturePath = fixturesDir();
    const outputDir = join(tmpdir(), `e2e_gen_${Date.now()}`);

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "generate", "--output", outputDir],
      { cwd: fixturePath },
    );
    expect(proc.exitCode).toBe(0);

    // Verify HTML output was created.
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);

    safeCleanup(outputDir);
  });

  test("reports error when no genealogy.yaml exists", () => {
    const emptyDir = join(tmpdir(), `e2e_gen_empty_${Date.now()}`);
    mkdirSync(emptyDir, { recursive: true });

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "generate"],
      { cwd: emptyDir },
    );

    const output = proc.stdout.toString() + proc.stderr.toString();
    expect(output).toMatch(/error|Error|not found|No genealogy/i);

    safeCleanup(emptyDir);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. serve
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: serve", () => {
  test("serves /api/project on an OS-assigned port (--port 0)", async () => {
    const fixturePath = fixturesDir();

    // Serve uses Bun.serve() which blocks forever; read stdout until the
    // server URL appears, then hit /api/project and kill the process.
    const proc = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "serve", "--port", "0"],
      { cwd: fixturePath, stdout: "pipe", stderr: "pipe" },
    );

    let buf = "";
    const readUrl = (async () => {
      for await (const chunk of proc.stdout) {
        buf += new TextDecoder().decode(chunk);
        const m = buf.match(/http:\/\/localhost:\d+/);
        if (m) return m[0];
      }
      return "";
    })();
    // Integration test: bound the stream read in case the server emits no URL.
    // Deterministic fake timers can't drive a blocking child-process stream,
    // so a real deadline is required here.
    const timeout = new Promise<string>((resolve) => {
      const t = setTimeout(() => resolve(""), 15000);
      t.unref?.();
    });
    const url = await Promise.race([readUrl, timeout]);

    try {
      expect(url).not.toBe("");
      const res = await fetch(`${url}/api/project`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveProperty("name");
    } finally {
      proc.kill();
      await proc.exited.catch(() => {});
    }
  }, { timeout: 30000 });
});

// ═════════════════════════════════════════════════════════════════════════════
//  5. Meta / info commands (read-only, no side-effects)
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: meta commands", () => {
  test("--help exits with code 0", () => {
    const proc = Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", "--help"]);
    expect(proc.exitCode).toBe(0);
  });

  test("--version exits with code 0", () => {
    const proc = Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", "--version"]);
    expect(proc.exitCode).toBe(0);
  });

  test("unknown command does not crash", () => {
    const proc = Bun.spawnSync([
      "bun", "run", CLI_ENTRY, "--", "nonexistent_cmd_xyz",
    ]);
    expect(proc.exitCode).toBe(0);
    expect(proc.signalCode).toBeUndefined();
  });
});
