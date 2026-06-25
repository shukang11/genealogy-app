/**
 * id command — pure logic extracted from id.tsx
 *
 * Mode detection and parameter parsing for the id command.
 */

/**
 * Determine whether the user wants to create or parse an ID.
 */
export function detectIdMode(args: {
  _?: string[];
  id?: unknown;
  generation?: unknown;
  name?: unknown;
}): "create" | "parse" | "help" {
  const subcommand = args._?.[0];

  const isCreate =
    subcommand === "create" ||
    (!subcommand && !args.id && (args.generation || args.name));

  const isParse =
    subcommand === "parse" ||
    (!subcommand && !!args.id);

  if (isCreate) return "create";
  if (isParse) return "parse";
  return "help";
}

/**
 * Extract create-mode parameters from CLI args with defaults.
 */
export function parseIdCreateParams(args: {
  generation?: unknown;
  name?: unknown;
  suffix?: unknown;
  format?: unknown;
}): { generation: number; name: string; suffix: string; format: "old" | "new" } {
  const generation = parseInt((args.generation as string) || "0", 10);
  const name = (args.name as string) || "";
  const suffix = (args.suffix as string) || "001";
  const format = (args.format as string) === "old" ? "old" : "new";
  return { generation, name, suffix, format };
}

/**
 * Extract the ID string from parse-mode args.
 */
export function parseIdParseParams(args: {
  id?: unknown;
  _?: string[];
}): string {
  return (args.id as string) || args._?.[1] || "";
}
