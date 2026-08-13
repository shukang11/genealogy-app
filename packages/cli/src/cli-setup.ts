/**
 * CLI setup — creates and configures the cac CLI instance.
 *
 * Separated from main.tsx so tests can verify command registration
 * without spawning a process or rendering Ink.
 */

import cac from "cac";
import type { CAC } from "cac";

export interface CommandMatch {
  command: string;
  args: Record<string, unknown>;
}

/**
 * Create the cac CLI instance with all commands registered.
 *
 * @param onMatch — called when a command is matched, receives the command name and parsed args
 * @returns the CAC instance for further use (e.g. cli.parse(), cli.help())
 */
export function createCli(onMatch?: (match: CommandMatch) => void): CAC {
  const cli = cac("genealogy");

  cli
    .command("init <name>", "Initialize a genealogy project")
    .option("-d, --description <desc>", "Project description")
    .action((name: string, options: Record<string, unknown>) => {
      onMatch?.({ command: "init", args: { name, ...options } });
    });

  cli
    .command(
      "generation add <number>",
      "Add a generation to the project",
    )
    .option("-n, --name <name>", "Generation name")
    .option("-c, --character <character>", "Generation character")
    .action((number: string, options: Record<string, unknown>) => {
      onMatch?.({ command: "generation-add", args: { number, ...options } });
    });

  cli
    .command("validate", "Validate the genealogy project data")
    .action(() => {
      onMatch?.({ command: "validate", args: {} });
    });

  cli
    .command("generate", "Generate HTML output from project data")
    .option("-t, --template <template>", "Template name")
    .option("-o, --output <output>", "Output directory")
    .option("-p, --pdf", "Also generate a PDF (cover + roster)")
    .action((options: Record<string, unknown>) => {
      onMatch?.({ command: "generate", args: { ...options } });
    });

  cli
    .command("serve [project]", "Start the web server")
    .option("-p, --port <port>", "Port number", { default: "3000" })
    .action((project: string, options: Record<string, unknown>) => {
      onMatch?.({ command: "serve", args: { project, ...options } });
    });

  cli
    .command("id", "Create or parse genealogy IDs")
    .option("-g, --generation <gen>", "Generation number")
    .option("-n, --name <name>", "Person name")
    .option("-s, --suffix <suffix>", "ID suffix")
    .option("-f, --format <format>", "Output format")
    .option("--id <id>", "ID to parse")
    .action((options: Record<string, unknown>) => {
      onMatch?.({ command: "id", args: { ...options } });
    });

  cli
    .command("template", "Template management")
    .option("--init <gen>", "Initialize template for a generation")
    .action((options: Record<string, unknown>) => {
      onMatch?.({ command: "template", args: { ...options } });
    });

  cli
    .command("stats", "Show project statistics")
    .action(() => {
      onMatch?.({ command: "stats", args: {} });
    });

  cli
    .command("dev [project]", "Start live-editing development server")
    .action((project: string, options: Record<string, unknown>) => {
      onMatch?.({ command: "dev", args: { project, ...options } });
    });

  cli.help();
  return cli;
}
