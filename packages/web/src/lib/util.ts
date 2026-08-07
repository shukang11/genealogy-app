/**
 * Shared SSR rendering helpers.
 */

/** Escape a value for safe HTML text output. */
export function escapeHtml(value: unknown): string {
  if (value == null) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Gender glyph (♂ / ♀) or empty string when unknown. */
export function genderIcon(gender?: string): string {
  if (gender === "male") return "\u2642";
  if (gender === "female") return "\u2640";
  return "";
}

/** Life-span summary "birth — death" (dashes omitted when a year is absent). */
export function lifeSpan(person: {
  birth_year?: number;
  death_year?: number;
}): string {
  const parts = [person.birth_year, person.death_year].filter(
    (y) => y != null,
  );
  return parts.length ? parts.join(" — ") : "";
}
