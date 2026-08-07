/**
 * Thin-shell server state.
 *
 * The shell does NOT cache ProjectData. It only remembers the active project
 * path; pages/API handlers construct a fresh `Project` on demand and read
 * from disk each time. The server's onError handler turns any thrown failure
 * into a 500 response.
 */

let currentProjectPath: string | null = null;

/** Live project path binding (null = no project loaded). */
export { currentProjectPath as projectPath };

/** Set (or clear, with null) the active project path. */
export function setProjectPath(p: string | null): void {
  currentProjectPath = p;
}

/** Get the active project path, or null if none is loaded. */
export function getProjectPath(): string | null {
  return currentProjectPath;
}
