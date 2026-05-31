#!/usr/bin/env bun

/**
 * Genealogy CLI — Entry point
 *
 * This file is the binary entry point for the `genealogy` command.
 * It uses `cac` for command routing and `ink` for React-based CLI rendering.
 */

import cac from "cac";
import React from "react";
import { render } from "ink";
import App from "./app";

const cli = cac("genealogy");

// Store the matched command before render, so we can await ink's lifecycle
let matchedCommand = "";
let matchedArgs: Record<string, unknown> = {};

cli
  .command("init <name>", "Initialize a genealogy project")
  .option("-d, --description <desc>", "Project description")
  .action((name: string, options: Record<string, unknown>) => {
    matchedCommand = "init";
    matchedArgs = { name, ...options };
  });

cli
  .command(
    "generation add <number>",
    "Add a generation to the project",
  )
  .option("-n, --name <name>", "Generation name")
  .option("-c, --character <character>", "Generation character")
  .action((number: string, options: Record<string, unknown>) => {
    matchedCommand = "generation-add";
    matchedArgs = { number, ...options };
  });

cli
  .command("validate", "Validate the genealogy project data")
  .action(() => {
    matchedCommand = "validate";
    matchedArgs = {};
  });

cli
  .command("generate", "Generate HTML output from project data")
  .option("-t, --template <template>", "Template name")
  .option("-o, --output <output>", "Output directory")
  .action((options: Record<string, unknown>) => {
    matchedCommand = "generate";
    matchedArgs = { ...options };
  });

cli
  .command("serve", "Start the web server")
  .option("-p, --port <port>", "Port number", { default: "3000" })
  .action((options: Record<string, unknown>) => {
    matchedCommand = "serve";
    matchedArgs = { ...options };
  });

cli
  .command("id", "Create or parse genealogy IDs")
  .option("-g, --generation <gen>", "Generation number")
  .option("-n, --name <name>", "Person name")
  .option("-s, --suffix <suffix>", "ID suffix")
  .option("-f, --format <format>", "Output format")
  .option("--id <id>", "ID to parse")
  .action((options: Record<string, unknown>) => {
    matchedCommand = "id";
    matchedArgs = { ...options };
  });

cli
  .command("template", "Template management")
  .option("--init <gen>", "Initialize template for a generation")
  .action((options: Record<string, unknown>) => {
    matchedCommand = "template";
    matchedArgs = { ...options };
  });

cli
  .command("stats", "Show project statistics")
  .action(() => {
    matchedCommand = "stats";
    matchedArgs = {};
  });

cli
  .command("dev", "Start live-editing development server")
  .action(() => {
    matchedCommand = "dev";
    matchedArgs = {};
  });

cli.help();
cli.parse();

// ── Render with ink (after parse, with top-level await) ─────────────────

if (matchedCommand) {
  const { waitUntilExit } = render(
    <App command={matchedCommand} args={matchedArgs} projectPath={process.cwd()} />,
  );
  await waitUntilExit();
}
