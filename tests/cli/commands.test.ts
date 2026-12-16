/**
 * CLI 命令注册与分派：用 `createCli()` 直接查命令表，不起进程；
 * 另加两条真二进制的 smoke，守 `--help` / `--version` / 未知命令。
 */
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { createCli, runCommand, type CommandMatch } from "../../src/cli/main";
import { runGenerate } from "../../src/cli/commands/project";
import type { CommandContext } from "../../src/cli/io";

type ArgInfo = { value: string; required: boolean };
type CommandInfo = { name: string; args: ArgInfo[]; options: string[] };

function registrations(): CommandInfo[] {
  return createCli()
    .commands.filter((command) => command.name)
    .map((command) => ({
      name: command.name,
      args: (command.args ?? []).map((arg: { value?: string; required?: boolean }) => ({
        value: arg.value ?? "",
        required: arg.required ?? false,
      })),
      options: (command.options ?? []).map((option: { name: string }) => option.name),
    }));
}

const commands = registrations();
const names = commands.map((command) => command.name);
const find = (name: string): CommandInfo => commands.find((command) => command.name === name)!;

describe("命令注册", () => {
  test("九个命令都在", () => {
    expect(names).toEqual(["init", "add", "edit", "rm", "find", "show", "validate", "generate", "stats"]);
  });

  test("generation 不再是命令", () => {
    expect(names).not.toContain("generation");
    expect(names).not.toContain("generation add");
    for (const removed of ["serve", "template", "dev", "web"]) expect(names).not.toContain(removed);
  });

  test("init：位置参数 name + --description", () => {
    expect(find("init").args).toEqual([{ value: "name", required: true }]);
    expect(find("init").options).toEqual(["description"]);
  });

  test("add：位置参数 name，世代靠关系推出，--gen 只是锚点", () => {
    expect(find("add").args).toEqual([{ value: "name", required: true }]);
    expect(find("add").options).toEqual(
      expect.arrayContaining(["father", "spouse", "adoptFather", "gen", "sex", "rank", "zi", "born", "died", "note", "photo", "marriedOut"]),
    );
  });

  test("edit：位置参数 id，字段与关系都在", () => {
    expect(find("edit").args).toEqual([{ value: "id", required: true }]);
    expect(find("edit").options).toEqual(
      expect.arrayContaining(["name", "sex", "rank", "zi", "born", "died", "note", "photo", "father", "adoptFather", "order", "addSpouse", "removeSpouse", "marriedOut"]),
    );
  });

  test("rm：位置参数 id + --force", () => {
    expect(find("rm").args).toEqual([{ value: "id", required: true }]);
    expect(find("rm").options).toEqual(["force"]);
  });

  test("find / show：单个位置参数，没有选项", () => {
    expect(find("find").args).toEqual([{ value: "query", required: true }]);
    expect(find("show").args).toEqual([{ value: "id", required: true }]);
    expect(find("find").options).toEqual([]);
    expect(find("show").options).toEqual([]);
  });

  test("generate：--template / --output / --pdf / --font / --paper / --theme；validate、stats 无参数", () => {
    expect(find("generate").options).toEqual(
      expect.arrayContaining(["template", "output", "pdf", "font", "paper", "theme"]),
    );
    expect(find("generate").options).not.toContain("photos");
    for (const name of ["validate", "stats"]) expect(find(name).args).toEqual([]);
  });

  test("generate 解析 --font / --paper / --theme", () => {
    const matched: CommandMatch[] = [];
    createCli((match) => matched.push(match)).parse([
      "bun",
      "genealogy",
      "generate",
      "--font",
      "f.ttf",
      "--paper",
      "B5",
      "--theme",
      "classic",
    ]);
    expect(matched[0]?.command).toBe("generate");
    expect(matched[0]?.args).toMatchObject({ font: "f.ttf", paper: "B5", theme: "classic" });
  });

  test("generate 非法 --paper / --theme 给明确错误与非零退出码", async () => {
    const paperErrors: string[] = [];
    const paperCode = await runGenerate(
      { paper: "B6" },
      { cwd: "/nonexistent", log: () => {}, error: (message = "") => paperErrors.push(message) },
    );
    expect(paperCode).toBe(1);
    expect(paperErrors.join("\n")).toContain("A4");
    expect(paperErrors.join("\n")).toContain("B5");

    const themeErrors: string[] = [];
    const themeCode = await runGenerate(
      { theme: "neon" },
      { cwd: "/nonexistent", log: () => {}, error: (message = "") => themeErrors.push(message) },
    );
    expect(themeCode).toBe(1);
    expect(themeErrors.join("\n")).toContain("print");
    expect(themeErrors.join("\n")).toContain("classic");
  });
});

describe("命令分派", () => {
  const ctx: CommandContext = { cwd: "/nonexistent", log: () => {}, error: () => {} };

  test("未知命令给非零退出码", async () => {
    expect(await runCommand({ command: "nope", args: {} }, ctx)).toBe(1);
  });

  test("缺参数的人命令都以非零退出码收尾", async () => {
    for (const command of ["edit", "rm", "show"]) {
      expect(await runCommand({ command, args: {} }, ctx)).toBe(1);
    }
    expect(await runCommand({ command: "find", args: {} }, ctx)).toBe(1);
  });
});

describe("二进制 smoke", () => {
  const CLI = join(import.meta.dir, "..", "..", "src", "cli", "main.ts");
  const run = (...args: string[]) =>
    Bun.spawnSync({ cmd: ["bun", "run", CLI, "--", ...args], env: { ...process.env, CI: "true", NO_COLOR: "1" } });

  test("--help 列出新命令", () => {
    const proc = run("--help");
    expect(proc.exitCode).toBe(0);
    const help = proc.stdout.toString();
    for (const name of ["init", "add", "edit", "rm", "find", "show", "validate", "generate", "stats"]) {
      expect(help).toContain(name);
    }
    expect(help).not.toContain("generation");
  });

  test("--version 可用", () => {
    expect(run("--version").exitCode).toBe(0);
  });

  test("未知命令不崩", () => {
    const proc = run("nonexistent_cmd_xyz");
    expect(proc.exitCode).toBe(0);
    expect(proc.stdout.toString() + proc.stderr.toString()).toBe("");
  });
});
