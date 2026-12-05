const MISSING_BIRTH_ORDER = 9999;

export type BirthOrderKey = {
  readonly id: string;
  readonly birthOrder?: number | null;
  readonly birthYear?: number | null;
};

/**
 * Trimmed `birth_order_text` for display.
 * Blank input is omitted so a numeric birth order cannot be printed as 长子 or 次子.
 */
export function rankText(birthOrderText: unknown): string | undefined {
  if (typeof birthOrderText !== "string") return undefined;
  const trimmed = birthOrderText.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Roster order shared by the PDF and the person drawer: birth order, else birth
 * year, else the missing-order key declared in this file, then id.
 */
export function compareBirthOrder(a: BirthOrderKey, b: BirthOrderKey): number {
  const oa = a.birthOrder ?? a.birthYear ?? MISSING_BIRTH_ORDER;
  const ob = b.birthOrder ?? b.birthYear ?? MISSING_BIRTH_ORDER;
  if (oa !== ob) return oa - ob;
  return a.id.localeCompare(b.id);
}
