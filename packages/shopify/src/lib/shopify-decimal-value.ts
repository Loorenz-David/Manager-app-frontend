/**
 * Decimal metafield values (`number_decimal`, `list.number_decimal`).
 *
 * The form keeps a decimal as a plain string ("74.5") and a decimal list as
 * the JSON array of strings Shopify itself returns ('["50","50"]'). Shopify
 * refuses list items sent as bare JSON integers, so items stay strings.
 */

const DECIMAL = /^\d+(\.\d+)?$/;

/** "74.50" → "74.5", "73.0" → "73"; null when not a decimal >= 0. */
export function normalizeDecimalString(raw: string): string | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!DECIMAL.test(trimmed)) return null;
  return String(Number(trimmed));
}

/** Items of a decimal list value; null when any item is not a decimal. */
export function parseDecimalListValue(value: string): string[] | null {
  if (!value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    const items: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string" && typeof item !== "number") return null;
      const normalized = normalizeDecimalString(String(item));
      if (normalized === null) return null;
      items.push(normalized);
    }
    return items;
  } catch {
    return null;
  }
}

export function stringifyDecimalListValue(items: string[]): string {
  return items.length ? JSON.stringify(items) : "";
}

const INTEGER_PATTERN = /^-?\d+$/;

/** "2" → "2", " 03 " → "3"; anything that is not a whole number → null. */
export function normalizeIntegerString(value: string): string | null {
  const trimmed = value.trim();
  if (!INTEGER_PATTERN.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? String(parsed) : null;
}
