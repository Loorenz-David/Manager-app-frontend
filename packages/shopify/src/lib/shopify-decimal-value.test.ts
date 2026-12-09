import { describe, expect, it } from "vitest";

import {
  normalizeDecimalString,
  normalizeIntegerString,
  parseDecimalListValue,
  stringifyDecimalListValue,
} from "./shopify-decimal-value";

describe("decimal metafield values", () => {
  it("normalizes decimals and rejects anything else", () => {
    expect(normalizeDecimalString("73.0")).toBe("73");
    expect(normalizeDecimalString(" 74.50 ")).toBe("74.5");
    expect(normalizeDecimalString("46,5")).toBe("46.5");
    expect(normalizeDecimalString("0")).toBe("0");
    expect(normalizeDecimalString("")).toBeNull();
    expect(normalizeDecimalString("-1")).toBeNull();
    expect(normalizeDecimalString("75 cm")).toBeNull();
  });

  it("reads Shopify decimal lists as strings or numbers", () => {
    expect(parseDecimalListValue('["50.0","50.0"]')).toEqual(["50", "50"]);
    expect(parseDecimalListValue("[41.5,42]")).toEqual(["41.5", "42"]);
    expect(parseDecimalListValue("")).toEqual([]);
    expect(parseDecimalListValue('["50","x"]')).toBeNull();
    expect(parseDecimalListValue("not json")).toBeNull();
  });

  it("stringifies to Shopify's string-item JSON, empty for no items", () => {
    expect(stringifyDecimalListValue(["50", "50"])).toBe('["50","50"]');
    expect(stringifyDecimalListValue([])).toBe("");
  });

  it("normalizes whole numbers for number_integer fields", () => {
    expect(normalizeIntegerString("2")).toBe("2");
    expect(normalizeIntegerString(" 03 ")).toBe("3");
    expect(normalizeIntegerString("0")).toBe("0");
    expect(normalizeIntegerString("2.5")).toBeNull();
    expect(normalizeIntegerString("")).toBeNull();
    expect(normalizeIntegerString("two")).toBeNull();
  });
});
