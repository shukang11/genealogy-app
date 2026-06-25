/**
 * validate command — pure logic extracted from validate.tsx
 *
 * Result classification and display helpers.
 */

import type { ValidationResult } from "@genealogy/core";

/**
 * Split a flat ValidationResult[] by type.
 */
export function classifyResults(results: ValidationResult[]): {
  errors: ValidationResult[];
  warnings: ValidationResult[];
  infos: ValidationResult[];
} {
  return {
    errors: results.filter((r) => r.type === "error"),
    warnings: results.filter((r) => r.type === "warning"),
    infos: results.filter((r) => r.type === "info"),
  };
}

/** Display symbols for each result type. */
export const RESULT_SYMBOLS: Record<ValidationResult["type"], string> = {
  error: "✘",
  warning: "⚠",
  info: "ℹ",
};

/** Display colors for each result type. */
export const RESULT_COLORS: Record<ValidationResult["type"], string> = {
  error: "red",
  warning: "yellow",
  info: "blue",
};
