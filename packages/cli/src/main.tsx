#!/usr/bin/env bun

/**
 * Genealogy CLI — Entry point
 *
 * Creates the cac CLI, parses program arguments, then renders
 * the matched command via Ink. The Ink render loop runs until
 * the command component calls useApp().exit().
 */

import { render } from "ink";
import { createCli } from "./cli-setup";
import App from "./app";

// Store the matched command before render, so we can await ink's lifecycle
let matchedCommand = "";
let matchedArgs: Record<string, unknown> = {};

const cli = createCli(({ command, args }) => {
  matchedCommand = command;
  matchedArgs = args;
});

cli.parse();

// ── Render with ink (after parse, with top-level await) ─────────────────

if (matchedCommand) {
  const projectPath = (matchedArgs.project as string) || process.cwd();
  const { waitUntilExit } = render(
    <App command={matchedCommand} args={matchedArgs} projectPath={projectPath} />,
  );
  await waitUntilExit();
}
