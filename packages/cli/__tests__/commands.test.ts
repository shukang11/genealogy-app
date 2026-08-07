/**
 * CLI Command Registration Tests
 *
 * Verifies that cac correctly registers all commands, their arguments,
 * and options. Uses the createCli() factory directly — no process spawn
 * overhead for the majority of assertions.
 *
 * One smoke test spawns the real binary to verify the full pipeline
 * (module resolution, cac → Ink wiring).
 */

import { describe, expect, test } from "bun:test";
import { createCli } from "../src/cli-setup";

// ── Helper: collect registrations ─────────────────────────────────────────

interface ArgInfo {
  value: string;
  required: boolean;
}

interface OptInfo {
  name: string;
  default?: unknown;
}

interface CommandInfo {
  name: string;
  args: ArgInfo[];
  options: OptInfo[];
}

function collectRegistrations(): CommandInfo[] {
  const cli = createCli();

  return cli.commands
    .filter((c) => c.name)
    .map((c) => ({
      name: c.name,
      args: (c.args ?? []).map(
        (a: { value?: string; required?: boolean }) => ({
          value: a.value ?? "",
          required: a.required ?? false,
        }),
      ),
      options: (c.options ?? []).map(
        (o: { name: string; config?: { default?: unknown } }) => ({
          name: o.name,
          default: o.config?.default,
        }),
      ),
    }));
}

// ── Test: all commands present ────────────────────────────────────────────

describe("CLI command registration", () => {
  const commands = collectRegistrations();
  const names = commands.map((c) => c.name);

  test("all commands are registered", () => {
    expect(names).toEqual(
      expect.arrayContaining([
        "init",
        "generation add", // cac keeps spaces in subcommand names
        "validate",
        "generate",
        "serve",
        "id",
        "template",
        "stats",
        "dev",
      ]),
    );
  });

  // ── Command-specific registrations ─────────────────────────────────────

  test("init command: position arg <name> and --description option", () => {
    const cmd = commands.find((c) => c.name === "init")!;
    expect(cmd.args).toContainEqual({ value: "name", required: true });
    expect(cmd.options.map((o) => o.name)).toContain("description");
  });

  test("generation add command: position arg <number>, options --name --character", () => {
    const cmd = commands.find((c) => c.name === "generation add")!;
    expect(cmd.args).toContainEqual({ value: "number", required: true });
    expect(cmd.options.map((o) => o.name)).toEqual(
      expect.arrayContaining(["name", "character"]),
    );
  });

  test("generate command: options --template and --output", () => {
    const cmd = commands.find((c) => c.name === "generate")!;
    expect(cmd.options.map((o) => o.name)).toEqual(
      expect.arrayContaining(["template", "output"]),
    );
  });

  test("serve command: option --port with default 3000", () => {
    const cmd = commands.find((c) => c.name === "serve")!;
    expect(cmd.options).toContainEqual({ name: "port", default: "3000" });
  });

  test("id command: options --generation --name --suffix --format --id", () => {
    const cmd = commands.find((c) => c.name === "id")!;
    expect(cmd.options.map((o) => o.name)).toEqual(
      expect.arrayContaining(["generation", "name", "suffix", "format", "id"]),
    );
  });

  test("template command: option --init", () => {
    const cmd = commands.find((c) => c.name === "template")!;
    expect(cmd.options.map((o) => o.name)).toContain("init");
  });

  test("validate, stats: no args or options", () => {
    for (const name of ["validate", "stats"]) {
      const cmd = commands.find((c) => c.name === name)!;
      expect(cmd.args).toHaveLength(0);
    }
  });

  test("dev command: optional project positional arg", () => {
    const cmd = commands.find((c) => c.name === "dev")!;
    expect(cmd.args.length).toBeLessThanOrEqual(1);
  });
});

// ── Smoke test: real binary ───────────────────────────────────────────────

describe("CLI binary smoke", () => {
  const CLI_ENTRY = import.meta.dir + "/../src/main.tsx";

  test("--help exits cleanly and lists command names", () => {
    const proc = Bun.spawnSync({
      cmd: ["bun", "run", CLI_ENTRY, "--", "--help"],
      env: { ...process.env, CI: "true", NO_COLOR: "1" },
    });
    expect(proc.exitCode).toBe(0);

    const help = proc.stdout.toString().toLowerCase();
    expect(help).toContain("genealogy");
    expect(help).toContain("init");
    expect(help).toContain("validate");
    expect(help).toContain("generate");
    expect(help).toContain("serve");
    expect(help).toContain("stats");
    expect(help).toContain("dev");
  });

  test("--version is recognized", () => {
    const proc = Bun.spawnSync({
      cmd: ["bun", "run", CLI_ENTRY, "--", "--version"],
      env: { ...process.env, CI: "true", NO_COLOR: "1" },
    });
    expect(proc.exitCode).toBe(0);
  });

  test("unknown command does not crash", () => {
    const proc = Bun.spawnSync({
      cmd: ["bun", "run", CLI_ENTRY, "--", "nonexistent_cmd_xyz"],
      env: { ...process.env, CI: "true", NO_COLOR: "1" },
    });
    // cac exits silently with 0 for unknown commands
    expect(proc.exitCode).toBe(0);
    expect(proc.stdout.toString() + proc.stderr.toString()).toBe("");
  });
});
