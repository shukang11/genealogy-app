/**
 * init command — pure logic extracted from init.tsx
 *
 * Path construction and project name validation.
 */

/**
 * Join projectPath and projectName, normalizing backslashes.
 */
export function buildFullPath(projectPath: string, projectName: string): string {
  return `${projectPath}/${projectName}`.replace(/\\/g, "/");
}

/**
 * Reject empty / whitespace-only project names.
 */
export function isValidProjectName(name: string): boolean {
  return name.trim().length > 0;
}
