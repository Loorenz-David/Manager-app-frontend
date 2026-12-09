import { describe, expect, it } from "vitest";

import { INVENTORY_BUCKETS, requirementStateLabel } from "./inventory-buckets";

describe("INVENTORY_BUCKETS", () => {
  it("maps each pill to what the backend counts in it", () => {
    expect(INVENTORY_BUCKETS.in_need).toMatchObject({
      kind: "requirements",
      requirementStates: ["available", "needs_ordering", "ordered"],
    });
    expect(INVENTORY_BUCKETS.in_use).toMatchObject({ requirementStates: ["in_use"] });
    expect(INVENTORY_BUCKETS.total_used).toMatchObject({ requirementStates: ["completed"] });
    expect(INVENTORY_BUCKETS.ordered).toMatchObject({
      kind: "orders",
      orderStates: ["ordered", "partially_received"],
    });
  });

  it("labels requirement states in plain words", () => {
    expect(requirementStateLabel("available")).toBe("From stock");
    expect(requirementStateLabel("needs_ordering")).toBe("Needs ordering");
    expect(requirementStateLabel("whatever")).toBe("whatever");
  });
});
