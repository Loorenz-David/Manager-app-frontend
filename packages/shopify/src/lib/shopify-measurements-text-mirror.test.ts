import { describe, expect, it } from "vitest";

import type { ShopifyMetafieldField } from "../types";
import {
  composeExtensionsQuantity,
  composeMeasurementText,
  composeWidthText,
  resizeExtensionsToQuantity,
  resolveMeasurementsTextMirrorUpdates,
} from "./shopify-measurements-text-mirror";

function field(namespace: string, key: string, type: string, shop = "shop_1"): ShopifyMetafieldField {
  return {
    identity: `${shop}:${namespace}.${key}`,
    shopIntegrationId: shop,
    shopDisplayName: "Shop",
    shopifyMetafieldDefinitionId: `def_${namespace}_${key}`,
    name: key,
    namespace,
    key,
    description: null,
    type,
    validations: [],
    source: "saved_preference",
    sequenceOrder: 0,
    preferenceClientId: null,
    createdBy: null,
  } as ShopifyMetafieldField;
}

const height = field("measurements", "height", "number_decimal");
const width = field("measurements", "width", "number_decimal");
const depth = field("measurements", "depth", "number_decimal");
const seatHeight = field("measurements", "seat_height", "number_decimal");
const extensions = field("measurements", "extensions", "list.number_decimal");
const totalHeight = field("custom", "totalheight", "single_line_text_field");
const totalWidth = field("custom", "totalwidth", "single_line_text_field");
const totalDepth = field("custom", "totaldepth", "single_line_text_field");
const seatText = field("custom", "seatheightchairs", "single_line_text_field");
const oldHeightDimension = field("custom", "height_dimension", "dimension");
const candidates = [
  height, width, depth, seatHeight, extensions,
  totalHeight, totalWidth, totalDepth, seatText, oldHeightDimension,
];

function updates(
  edited: ShopifyMetafieldField,
  next: string,
  values: Record<string, string> = {},
) {
  return resolveMeasurementsTextMirrorUpdates(edited, next, candidates, (f) => values[f.key] ?? "")
    .map(([target, value]) => [target.key, value]);
}

describe("measurements → text mirror", () => {
  it("composes text values", () => {
    expect(composeMeasurementText("74.5")).toBe("74.5 cm");
    expect(composeMeasurementText("")).toBe("");
    expect(composeWidthText("120", '["50","50"]')).toBe("120 + 50 + 50 cm");
    expect(composeWidthText("125", '["44","43"]')).toBe("125 + 44 + 43 cm");
    expect(composeWidthText("120", "")).toBe("120 cm");
    expect(composeWidthText("", '["50"]')).toBe("");
  });

  it("copies height, depth and seat height into their text fields", () => {
    expect(updates(height, "74")).toEqual([["totalheight", "74 cm"]]);
    expect(updates(depth, "90.5")).toEqual([["totaldepth", "90.5 cm"]]);
    expect(updates(seatHeight, "45")).toEqual([["seatheightchairs", "45 cm"]]);
  });

  it("clears the text when the measurement is cleared", () => {
    expect(updates(height, "")).toEqual([["totalheight", ""]]);
  });

  it("spells out extension leaves in the width text, from either input", () => {
    expect(updates(width, "120", { extensions: '["50","50"]' })).toEqual([["totalwidth", "120 + 50 + 50 cm"]]);
    expect(updates(extensions, '["44","43"]', { width: "125" })).toEqual([["totalwidth", "125 + 44 + 43 cm"]]);
    expect(updates(extensions, "", { width: "125" })).toEqual([["totalwidth", "125 cm"]]);
  });

  it("sets extensions_quantity to the number of leaves, never the deprecated extension_quantity", () => {
    const extensionsQuantity = field("custom", "extensions_quantity", "number_integer");
    const oldQuantity = {
      ...field("custom", "extension_quantity", "single_line_text_field"),
      validations: [{ name: "choices", value: '["1","2","3"]' }],
    } as ShopifyMetafieldField;
    const withQuantity = [...candidates, extensionsQuantity, oldQuantity];
    const run = (edited: ShopifyMetafieldField, next: string, values: Record<string, string>) =>
      resolveMeasurementsTextMirrorUpdates(edited, next, withQuantity, (f) => values[f.key] ?? "")
        .map(([target, value]) => [target.key, value]);

    expect(composeExtensionsQuantity('["50","45"]')).toBe("2");
    expect(composeExtensionsQuantity("")).toBe("0");
    expect(run(extensions, '["50","50"]', { width: "120" })).toEqual([
      ["totalwidth", "120 + 50 + 50 cm"],
      ["extensions_quantity", "2"],
    ]);
    expect(run(extensions, "", { width: "120" })).toEqual([
      ["totalwidth", "120 cm"],
      ["extensions_quantity", "0"],
    ]);
    // Editing the width alone leaves the quantity as it is.
    expect(run(width, "130", { extensions: '["50"]' })).toEqual([["totalwidth", "130 + 50 cm"]]);
    // Without the Width text field on the form, the quantity is still set.
    expect(
      resolveMeasurementsTextMirrorUpdates(extensions, '["50"]', [extensions, extensionsQuantity], () => "")
        .map(([target, value]) => [target.key, value]),
    ).toEqual([["extensions_quantity", "1"]]);
  });

  it("resizes the extensions list when a quantity is typed", () => {
    expect(resizeExtensionsToQuantity('["50"]', "2")).toBe('["50","50"]');
    expect(resizeExtensionsToQuantity('["44","43"]', "4")).toBe('["44","43","43","43"]');
    expect(resizeExtensionsToQuantity('["50","45","40"]', "1")).toBe('["50"]');
    expect(resizeExtensionsToQuantity('["50","45"]', "0")).toBe("");
    // Nothing to copy, no change, or not a usable quantity: list left alone.
    expect(resizeExtensionsToQuantity("", "2")).toBeNull();
    expect(resizeExtensionsToQuantity('["50","50"]', "2")).toBeNull();
    expect(resizeExtensionsToQuantity('["50"]', "")).toBeNull();
    expect(resizeExtensionsToQuantity('["50"]', "2.5")).toBeNull();
    expect(resizeExtensionsToQuantity('["50"]', "-1")).toBeNull();
    expect(resizeExtensionsToQuantity('["50"]', "21")).toBeNull();
  });

  it("fills the extensions list and the width text from a typed quantity", () => {
    const extensionsQuantity = field("custom", "extensions_quantity", "number_integer");
    const withQuantity = [...candidates, extensionsQuantity];
    const run = (next: string, values: Record<string, string>, fields = withQuantity) =>
      resolveMeasurementsTextMirrorUpdates(extensionsQuantity, next, fields, (f) => values[f.key] ?? "")
        .map(([target, value]) => [target.key, value]);

    expect(run("2", { width: "120", extensions: '["50"]' })).toEqual([
      ["extensions", '["50","50"]'],
      ["totalwidth", "120 + 50 + 50 cm"],
    ]);
    expect(run("0", { width: "120", extensions: '["50","50"]' })).toEqual([
      ["extensions", ""],
      ["totalwidth", "120 cm"],
    ]);
    expect(run("2", { width: "120", extensions: "" })).toEqual([]);
    // Without the Width text field the list is still resized.
    expect(run("3", { extensions: '["45"]' }, [extensions, extensionsQuantity])).toEqual([
      ["extensions", '["45","45","45"]'],
    ]);
  });

  it("ignores other fields, other shops, and missing text fields", () => {
    expect(updates(oldHeightDimension, "74")).toEqual([]);
    expect(updates(totalHeight, "74 cm")).toEqual([]);
    expect(updates(field("measurements", "leg_gap", "number_decimal"), "60")).toEqual([]);
    expect(
      resolveMeasurementsTextMirrorUpdates(field("measurements", "height", "number_decimal", "shop_2"), "74", candidates, () => ""),
    ).toEqual([]);
    expect(resolveMeasurementsTextMirrorUpdates(height, "74", [height], () => "")).toEqual([]);
  });
});
