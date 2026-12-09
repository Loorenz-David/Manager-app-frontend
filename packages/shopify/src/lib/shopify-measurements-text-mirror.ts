import type { ShopifyMetafieldField } from "../types";
import { resolveMetafieldInputKind } from "./resolve-shopify-metafield-input";
import {
  normalizeDecimalString,
  normalizeIntegerString,
  parseDecimalListValue,
  stringifyDecimalListValue,
} from "./shopify-decimal-value";

// TEMPORARY workflow rule: products are measured in the `measurements.*`
// decimal metafields, but the storefront still shows the deprecated custom.*
// text fields. Whatever is typed into a measurement is copied into its text
// field as "<value> cm", and the Width text spells out the extension leaves:
// width 120 + extensions [50, 50] → "120 + 50 + 50 cm". The extensions list
// also sets custom.extensions_quantity (an integer the store keeps using) to
// the number of leaves; the old text field custom.extension_quantity is
// deprecated and never written. It also works the other way: typing a
// quantity repeats the last leaf until the list has that many leaves
// ([50] + quantity 2 → [50, 50]) or drops leaves from the end. Remove the text mirrors and their call site in
// the picker controller once the storefront reads `measurements.*`.

export const MEASUREMENTS_NAMESPACE = "measurements";
const TEXT_NAMESPACE = "custom";

/** measurements key → the custom text field that mirrors it. */
export const MEASUREMENT_TEXT_MIRROR_KEYS: Readonly<Record<string, string>> = {
  height: "totalheight",
  width: "totalwidth",
  depth: "totaldepth",
  seat_height: "seatheightchairs",
};
const WIDTH_KEY = "width";
const EXTENSIONS_KEY = "extensions";
/** custom integer that counts the extension leaves (kept, not deprecated). */
export const EXTENSIONS_QUANTITY_KEY = "extensions_quantity";

export function isMeasurementsField(
  field: Pick<ShopifyMetafieldField, "namespace">,
): boolean {
  return field.namespace === MEASUREMENTS_NAMESPACE;
}

/** "74.5" → "74.5 cm"; "" (or not a number) → "". */
export function composeMeasurementText(value: string): string {
  const normalized = normalizeDecimalString(value);
  return normalized === null ? "" : `${normalized} cm`;
}

/** Width 120, extensions '["50","50"]' → "120 + 50 + 50 cm". */
export function composeWidthText(width: string, extensions: string): string {
  const base = normalizeDecimalString(width);
  if (base === null) return "";
  const leaves = parseDecimalListValue(extensions) ?? [];
  return `${[base, ...leaves].join(" + ")} cm`;
}

/** '["50","45"]' → "2"; no leaves → "0". */
export function composeExtensionsQuantity(extensions: string): string {
  return String((parseDecimalListValue(extensions) ?? []).length);
}

/** Most leaves a typed quantity may create (the old choices went to 8). */
export const MAX_EXTENSION_LEAVES = 20;

/**
 * The extensions list after typing a quantity: the last leaf is repeated up to
 * the quantity, or leaves are dropped from the end. null = leave the list as it
 * is (quantity not a whole number in range, no leaf to copy, or no change).
 */
export function resizeExtensionsToQuantity(
  extensions: string,
  quantity: string,
): string | null {
  const normalized = normalizeIntegerString(quantity);
  const count = normalized === null ? NaN : Number(normalized);
  if (!Number.isInteger(count) || count < 0 || count > MAX_EXTENSION_LEAVES) return null;
  const leaves = parseDecimalListValue(extensions);
  if (!leaves?.length || leaves.length === count) return null;
  const last = leaves[leaves.length - 1];
  const resized =
    count < leaves.length
      ? leaves.slice(0, count)
      : [...leaves, ...Array<string>(count - leaves.length).fill(last)];
  return stringifyDecimalListValue(resized);
}

/**
 * Field updates caused by editing a measurements field: its custom text field
 * and, for extensions, custom.extensions_quantity. Editing
 * custom.extensions_quantity resizes the extensions list (and so the width
 * text). Empty when the
 * edited field is not a mirrored measurement or its text field is not among
 * the form's fields.
 */
export function resolveMeasurementsTextMirrorUpdates(
  edited: ShopifyMetafieldField,
  nextValue: string,
  candidates: ShopifyMetafieldField[],
  valueOf: (field: ShopifyMetafieldField) => string,
): Array<[ShopifyMetafieldField, string]> {
  const sameShop = (field: ShopifyMetafieldField) =>
    field.shopIntegrationId === edited.shopIntegrationId;
  const findField = (namespace: string, key: string) =>
    candidates.find(
      (field) => sameShop(field) && field.namespace === namespace && field.key === key,
    );
  const textField = (measurementKey: string) => {
    const target = findField(TEXT_NAMESPACE, MEASUREMENT_TEXT_MIRROR_KEYS[measurementKey]);
    return target && resolveMetafieldInputKind(target) === "text" ? target : undefined;
  };

  if (
    edited.namespace === TEXT_NAMESPACE &&
    edited.key === EXTENSIONS_QUANTITY_KEY &&
    resolveMetafieldInputKind(edited) === "integer"
  ) {
    const extensionsField = findField(MEASUREMENTS_NAMESPACE, EXTENSIONS_KEY);
    if (!extensionsField) return [];
    const resized = resizeExtensionsToQuantity(valueOf(extensionsField), nextValue);
    if (resized === null) return [];
    const updates: Array<[ShopifyMetafieldField, string]> = [[extensionsField, resized]];
    const widthText = textField(WIDTH_KEY);
    const widthField = findField(MEASUREMENTS_NAMESPACE, WIDTH_KEY);
    if (widthText) {
      updates.push([widthText, composeWidthText(widthField ? valueOf(widthField) : "", resized)]);
    }
    return updates;
  }

  if (!isMeasurementsField(edited)) return [];

  if (edited.key === WIDTH_KEY || edited.key === EXTENSIONS_KEY) {
    const current = (key: string) => {
      if (edited.key === key) return nextValue;
      const field = findField(MEASUREMENTS_NAMESPACE, key);
      return field ? valueOf(field) : "";
    };
    const updates: Array<[ShopifyMetafieldField, string]> = [];
    const target = textField(WIDTH_KEY);
    if (target) {
      updates.push([target, composeWidthText(current(WIDTH_KEY), current(EXTENSIONS_KEY))]);
    }
    const quantity = findField(TEXT_NAMESPACE, EXTENSIONS_QUANTITY_KEY);
    if (
      edited.key === EXTENSIONS_KEY &&
      quantity &&
      resolveMetafieldInputKind(quantity) === "integer"
    ) {
      updates.push([quantity, composeExtensionsQuantity(nextValue)]);
    }
    return updates;
  }

  if (!(edited.key in MEASUREMENT_TEXT_MIRROR_KEYS)) return [];
  const target = textField(edited.key);
  return target ? [[target, composeMeasurementText(nextValue)]] : [];
}
