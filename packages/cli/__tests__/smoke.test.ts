/**
 * CLI Smoke Tests
 *
 * Verifies that core CLI commands exit without crashing.
 * Only exit codes are asserted — stdout/stderr content is not checked,
 * since Ink may not produce output in non-TTY environments.
 */

import { describe, expect, test } from "bun:test";
import path from "node:path";

const CLI_ENTRY = "packages/cli/src/main.tsx";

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

describe("CLI smoke tests", () => {
  test("--help exits with code 0", () => {
    const proc = Bun.spawnSync([
      "bun",
      "run",
      CLI_ENTRY,
      "--",
      "--help",
    ]);
    expect(proc.exitCode).toBe(0);
  });

  test("--version exits with code 0", () => {
    const proc = Bun.spawnSync([
      "bun",
      "run",
      CLI_ENTRY,
      "--",
      "--version",
    ]);
    expect(proc.exitCode).toBe(0);
  });

  test("validate command does not crash", () => {
    const dir = fixturesDir();
    const proc = Bun.spawnSync([
      "bun",
      "run",
      CLI_ENTRY,
      "--",
      "validate",
      dir,
    ]);
    // Valid data may exit 0 or 1 — as long as it doesn't crash
    expect(proc.exitCode === 0 || proc.exitCode === 1).toBe(true);
  });

  test("generate command exits with code 0", () => {
    const dir = fixturesDir();
    const proc = Bun.spawnSync([
      "bun",
      "run",
      CLI_ENTRY,
      "--",
      "generate",
      dir,
      "--output",
      "/tmp/test_cli_output",
    ]);
    expect(proc.exitCode).toBe(0);
  });
});
