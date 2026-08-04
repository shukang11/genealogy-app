/**
 * Web server entry point — directly runs startServer with CLI args.
 *
 * Usage: bun run src/_entry.ts <project-path> [port]
 */

import { startServer } from "./server";

const projectPath = process.argv[2];
const port = process.argv[3] ? Number(process.argv[3]) : 3000;

if (!projectPath) {
  console.error("Usage: bun run src/_entry.ts <project-path> [port]");
  process.exit(1);
}

startServer(projectPath, port);
