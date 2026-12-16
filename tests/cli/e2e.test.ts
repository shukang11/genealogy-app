/**
 * Genealogy CLI — E2E Integration Tests
 *
 * Tests the full CLI pipeline: init → validate → generate.
 *
 * Design:
 *  - Cross-platform: os.tmpdir() for temp paths, node:path.join for separators.
 *  - No Bun.sleep() — spawnSync for finite commands, AbortSignal.timeout for
 *    blocking commands (init).
 *  - Each test verifies filesystem output (family.toml, index.html).
 *  - Each test cleans up temp directories after completion.
 */

import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import path from "node:path";

// CLI entry lives in src/cli/ after the single-package flattening.
const CLI_ENTRY = join(import.meta.dir!, "..", "..", "src", "cli", "main.ts");

/**
 * 端到端夹具：仓库根的样例项目（单文件 family.toml）
 */
/** 端到端夹具：仓库根的样例项目（单文件 family.toml）。 */
function fixturesDir(): string {
  return path.resolve(import.meta.dir!, "..", "..", "fixtures", "sample-project");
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
  test("creates family.toml with the first generation", async () => {
    const tempRoot = join(tmpdir(), `e2e_init_${Date.now()}`);
    const projectName = "test_project";
    mkdirSync(tempRoot, { recursive: true });

    const proc = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "init", projectName, "--description", "E2E test"],
      { cwd: tempRoot, signal: AbortSignal.timeout(10_000) },
    );
    await proc.exited.catch(() => {});

    const projectDir = join(tempRoot, projectName);

    // YAML config must exist.
    expect(existsSync(join(projectDir, "family.toml"))).toBe(true);

    // 单文件布局：第一世以 [[g]] 形式写在同一文件里。
    expect(readFileSync(join(projectDir, "family.toml"), "utf8")).toContain("[[g]]");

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
    expect(existsSync(join(projectDir, "family.toml"))).toBe(true);

    const beforeContent = readFileSync(join(projectDir, "family.toml"), "utf8");

    // Second init on same name — should return non-zero and must not overwrite.
    const second = Bun.spawn(
      ["bun", "run", CLI_ENTRY, "--", "init", projectName],
      { cwd: tempRoot, signal: AbortSignal.timeout(10_000) },
    );
    const secondCode = await second.exited.catch(() => -1);
    expect(secondCode).toBe(1);

    // Project should still exist and be intact.
    expect(readFileSync(join(projectDir, "family.toml"), "utf8")).toBe(beforeContent);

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

    expect(proc.exitCode).toBe(0);
  });

  test("reports error when no family.toml exists", () => {
    const emptyDir = join(tmpdir(), `e2e_val_empty_${Date.now()}`);
    mkdirSync(emptyDir, { recursive: true });

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "validate"],
      { cwd: emptyDir },
    );

    const output = proc.stdout.toString() + proc.stderr.toString();
    expect(output).toMatch(/错误|family\.toml/);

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

  test("reports error when no family.toml exists", () => {
    const emptyDir = join(tmpdir(), `e2e_gen_empty_${Date.now()}`);
    mkdirSync(emptyDir, { recursive: true });

    const proc = Bun.spawnSync(
      ["bun", "run", CLI_ENTRY, "--", "generate"],
      { cwd: emptyDir },
    );

    const output = proc.stdout.toString() + proc.stderr.toString();
    expect(output).toMatch(/错误|family\.toml/);

    safeCleanup(emptyDir);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  3b. stats（纯 TS 命令实测）
// ═════════════════════════════════════════════════════════════════════════════

describe("E2E: stats", () => {
  test("prints totals for the fixture project", () => {
    const proc = Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", "stats"], { cwd: fixturesDir() });

    expect(proc.exitCode).toBe(0);
    const output = proc.stdout.toString();
    expect(output).toContain("项目统计信息");
    expect(output).toContain("世代数量:");
    expect(output).toContain("人物数量:");
    expect(output).toContain("世代分布:");
  });

  test("reports an error outside a genealogy project", () => {
    const emptyDir = join(tmpdir(), `e2e_stats_empty_${Date.now()}`);
    mkdirSync(emptyDir, { recursive: true });

    const proc = Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", "stats"], { cwd: emptyDir });
    expect(proc.exitCode).toBe(1);
    expect(proc.stderr.toString() + proc.stdout.toString()).toContain("里没有 family.toml");

    safeCleanup(emptyDir);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  3c. 族人的增删改查（真二进制 + 真文件）
// ═════════════════════════════════════════════════════════════════════════════

/** 临时项目：init 后返回项目路径。 */
function freshProject(tag: string): { root: string; projectDir: string } {
  const root = join(tmpdir(), `e2e_${tag}_${Date.now()}`);
  mkdirSync(root, { recursive: true });
  Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", "init", "proj"], { cwd: root });
  return { root, projectDir: join(root, "proj") };
}

function cli(cwd: string, ...args: string[]) {
  return Bun.spawnSync(["bun", "run", CLI_ENTRY, "--", ...args], { cwd });
}

describe("E2E: add（无世代心智）", () => {
  test("--father 自动推出父世 + 1 并写进 c", () => {
    const { root, projectDir } = freshProject("add_father");
    expect(cli(projectDir, "add", "光祖", "--gen", "1").exitCode).toBe(0);
    const fatherId = readFileSync(join(projectDir, "family.toml"), "utf8").match(/id = "([^"]+)", name = "光祖"/)![1]!;
    const child = cli(projectDir, "add", "文起", "--father", fatherId);
    expect(child.exitCode).toBe(0);
    const text = readFileSync(join(projectDir, "family.toml"), "utf8");
    expect(text).toContain("n = 2");
    expect(text).toContain(`"${fatherId}" = [`);
    safeCleanup(root);
  });

  test("--spouse 自动同世并挂婚配，--sex 缺省取反向", () => {
    const { root, projectDir } = freshProject("add_spouse");
    cli(projectDir, "add", "光祖", "--gen", "1");
    const text0 = readFileSync(join(projectDir, "family.toml"), "utf8");
    const hubby = text0.match(/id = "([^"]+)", name = "光祖"/)![1]!;
    expect(cli(projectDir, "add", "周氏", "--spouse", hubby).exitCode).toBe(0);
    const text = readFileSync(join(projectDir, "family.toml"), "utf8");
    expect(text).toContain("m = [");
    expect(text).toContain(`["${hubby}", `);
    safeCleanup(root);
  });

  test("--gen 断代锚点：自动补齐中间世", () => {
    const { root, projectDir } = freshProject("add_gen");
    expect(cli(projectDir, "add", "断代人", "--gen", "3").exitCode).toBe(0);
    const text = readFileSync(join(projectDir, "family.toml"), "utf8");
    expect(text).toContain("n = 3");
    safeCleanup(root);
  });

  test("非法 --sex 给非零退出码", () => {
    const { root, projectDir } = freshProject("add_sex");
    expect(cli(projectDir, "add", "X", "--sex", "x").exitCode).toBe(1);
    safeCleanup(root);
  });
});

describe("E2E: edit / rm / find / show", () => {
  function seeded(tag: string) {
    const { root, projectDir } = freshProject(tag);
    cli(projectDir, "add", "光祖", "--gen", "1", "--note", "始迁祖");
    const id = readFileSync(join(projectDir, "family.toml"), "utf8").match(/id = "([^"]+)", name = "光祖"/)![1]!;
    return { root, projectDir, id };
  }

  test("edit 改字段与排行", () => {
    const { root, projectDir, id } = seeded("edit_fields");
    expect(cli(projectDir, "edit", id, "--zi", "季甫", "--rank", "长子").exitCode).toBe(0);
    const text = readFileSync(join(projectDir, "family.toml"), "utf8");
    expect(text).toContain('zi = "季甫"');
    expect(text).toContain('rank = "长子"');
    expect(cli(projectDir, "edit", id, "--zi", "").exitCode).toBe(0);
    expect(readFileSync(join(projectDir, "family.toml"), "utf8")).not.toContain('zi = "季甫"');
    safeCleanup(root);
  });

  test("rm 有子女默认拦住，--force 才删", () => {
    const { root, projectDir, id } = seeded("rm");
    cli(projectDir, "add", "文起", "--father", id);
    expect(cli(projectDir, "rm", id).exitCode).toBe(1);
    expect(cli(projectDir, "rm", id, "-f").exitCode).toBe(0);
    const text = readFileSync(join(projectDir, "family.toml"), "utf8");
    expect(text).not.toContain("c = {");
    safeCleanup(root);
  });

  test("find 一行一人，show 打印详情", () => {
    const { root, projectDir, id } = seeded("find");
    const found = cli(projectDir, "find", "光祖");
    expect(found.exitCode).toBe(0);
    expect(found.stdout.toString()).toContain(`${id} · 光祖 · 第1世`);

    const shown = cli(projectDir, "show", id);
    expect(shown.exitCode).toBe(0);
    expect(shown.stdout.toString()).toContain("世次: 第1世");
    expect(shown.stdout.toString()).toContain("备注: 始迁祖");
    safeCleanup(root);
  });

  test("show 找不到人给非零退出码", () => {
    const { root, projectDir } = seeded("show_missing");
    expect(cli(projectDir, "show", "9-nobody").exitCode).toBe(1);
    safeCleanup(root);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. Meta / info commands (read-only, no side-effects)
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
