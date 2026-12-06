/**
 * Shared SSR-safe project loading.
 *
 * The shell constructs a fresh Project per request (no cached state). Pages
 * use `loadProject()` instead of calling `.load()` directly so a project that
 * fails validation renders an inline error instead of 500ing the whole console.
 */

import { Project, type ValidationResult } from "@genealogy/core";
import { getProjectPath } from "./state";

export interface ProjectLoad {
  /** Loaded project, or null when the path is unset or load fails. */
  project: Project | null;
  /** Parse/load error message, or null when the file itself loaded. */
  error: string | null;
  /** Validation issues; read pages tolerate them instead of locking up. */
  issues: ValidationResult[];
  errorCount: number;
}

/** Load a fresh Project for SSR, tolerating data-validation errors. */
export function loadProject(): ProjectLoad {
  const projectPath = getProjectPath();
  if (!projectPath) return { project: null, error: null, issues: [], errorCount: 0 };
  try {
    const project = new Project(projectPath);
    project.load({ tolerateErrors: true });
    const issues = project.getValidationResults();
    return {
      project,
      error: null,
      issues,
      errorCount: issues.filter((i) => i.type === "error").length,
    };
  } catch (err) {
    return {
      project: null,
      error: err instanceof Error ? err.message : String(err),
      issues: [],
      errorCount: 0,
    };
  }
}
