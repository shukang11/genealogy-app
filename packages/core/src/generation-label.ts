/**
 * Generation display-label helpers.
 *
 * Central place for deriving the human-readable label of a generation, so the
 * PDF template and every web page share one wording rule instead of drifting.
 *
 * Rule (agreed with maintainers, 2026-08):
 *   - when a generation name is already a complete ordinal term (e.g. "第二世"),
 *     show it on its own — never render "第2世 · 第二世";
 *   - otherwise prefix the numeric ordinal: "第N世 · <name>";
 *   - when the name is blank, fall back to "第N世".
 *
 * "始祖" (and other titles like "始迁祖") intentionally do NOT match the
 * "第…世" pattern, so they render as "第1世 · 始祖", matching the prototypes.
 */

const ORDINAL_TERM = /^第.+世$/;

/**
 * Derive the display label for one generation.
 *
 * @param number - numeric generation ordinal (1-based).
 * @param name   - the generation's configured display name (may be blank).
 * @returns the de-duplicated label, e.g. "第1世" / "第二世" / "第1世 · 始祖" / "第3世 · 某支".
 */
export function generationLabel(number: number, name?: string | null): string {
  const trimmed = (name ?? "").trim();
  const ordinal = `第${number}世`;
  if (!trimmed) return ordinal;
  if (ORDINAL_TERM.test(trimmed)) return trimmed;
  return `${ordinal} · ${trimmed}`;
}
