/**
 * Shared SSR-safe project loading.
 *
 * The shell constructs a fresh Project per request (no cached state). Pages
 * use `loadProject()` instead of calling `.load()` directly so a project that
 * fails validation renders an inline error instead of 500ing the whole console.
 */

import { Project } from "@genealogy/core";
import { getProjectPath } from "./state";

export interface ProjectLoad {
  /** Loaded project, or null when the path is unset or load fails. */
  project: Project | null;
  /** Load/validation error message, or null when none. */
  error: string | null;
}

/** Load a fresh Project for SSR, capturing load failures instead of throwing. */
export function loadProject(): ProjectLoad {
  const projectPath = getProjectPath();
  if (!projectPath) return { project: null, error: null };
  try {
    const project = new Project(projectPath);
    project.load();
    return { project, error: null };
  } catch (err) {
    return { project: null, error: err instanceof Error ? err.message : String(err) };
  }
}
