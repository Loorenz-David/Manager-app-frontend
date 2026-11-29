import { describe, expect, it } from "vitest";

import {
  InternalFormSchema,
  PreOrderFormSchema,
  type InternalFormValues,
  type PreOrderFormValues,
  type WorkerInternalFormValues,
} from "../types";
import {
  buildShopifyPreorderSection,
  normalizeInternalFormPayload,
  normalizeReturnFormPayload,
  normalizeWorkerInternalFormPayload,
} from "./normalize-task-form-payload";
import { buildPreOrderFormDefaultValues } from "./pre-order-form-default-values";

const ids = {
  taskClientId: "tsk_1",
  itemClientId: "itm_1",
  customerClientId: "cus_1",
  noteClientId: "note_1",
  currentUserClientId: "usr_1",
};

function buildInternalValues(
  pricing: InternalFormValues["item_pricing"],
  quantity = 2,
  articleNumber = "ARTICLE-1",
): InternalFormValues {
  return {
    item: {
      designer: "",
      article_number: articleNumber,
      sku: "",
      quantity,
      item_position: "",
      item_zone: "",
      item_category_id: "cat_1",
      major_category: "wood",
    },
    item_pricing: pricing,
    item_upholstery: {
      upholstery_client_id: null,
      upholstery_amount_meters: null,
    },
    item_issues: [],
    working_section_assignments: [],
    ready_by_at: null,
    note_content: null,
  };
}

type PreOrderOverrides = Omit<
  Partial<PreOrderFormValues>,
  "item" | "item_pricing" | "customer"
> & {
  item?: Partial<PreOrderFormValues["item"]>;
  item_pricing?: Partial<PreOrderFormValues["item_pricing"]>;
  customer?: Partial<PreOrderFormValues["customer"]>;
};

function buildPreOrderValues(
  overrides: PreOrderOverrides = {},
): PreOrderFormValues {
  const defaults = buildPreOrderFormDefaultValues(true);

  return {
    ...defaults,
    ...overrides,
    item: {
      ...defaults.item,
      item_category_id: "cat_1",
      major_category: "wood",
      ...overrides.item,
    },
    item_pricing: {
      ...defaults.item_pricing,
      ...overrides.item_pricing,
    },
    customer: {
      ...defaults.customer,
      display_name: "Ada",
      customer_type: "private",
      primary_email: "ada@example.com",
      primary_phone_number: "+46700000000",
      ...overrides.customer,
    },
    shopIntegrationIds: overrides.shopIntegrationIds ?? ["shop-1"],
    inventoryQuantities: overrides.inventoryQuantities ?? [
      { shopIntegrationId: "shop-1", locationId: "loc-1", quantity: 3 },
    ],
  };
}

describe("inline item pricing schemas", () => {
  it("keeps both Internal prices optional", () => {
    expect(
      InternalFormSchema.safeParse(
        buildInternalValues({
          purchase_cost_per_piece: null,
          expected_sale_price_per_piece: null,
        }),
      ).success,
    ).toBe(true);
  });

  it("keeps both Pre-order prices optional when no Shopify product is sent", () => {
    const values = buildPreOrderValues({
      has_shopify_shops: false,
      shopIntegrationIds: [],
      inventoryQuantities: [],
    });

    expect(PreOrderFormSchema.safeParse(values).success).toBe(true);
  });

  // Production 2026-11-16: a pre-order with a shop and locations but no sale
  // price was refused by the backend's required `product.price` (422), and
  // the task was not created either.
  it("requires the expected sale price when a Shopify product will be sent", () => {
    const values = buildPreOrderValues();
    expect(buildShopifyPreorderSection(values)).toBeDefined();

    const result = PreOrderFormSchema.safeParse(values);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["item_pricing", "expected_sale_price_per_piece"],
        message: "Enter an expected sale price. It becomes the Shopify price.",
      }),
    );
  });

  it("accepts a Shopify pre-order with a sale price (purchase cost still optional), and sends it", () => {
    const values = buildPreOrderValues({
      item_pricing: { purchase_cost_per_piece: null, expected_sale_price_per_piece: 4000 },
    });

    expect(PreOrderFormSchema.safeParse(values).success).toBe(true);
    expect(buildShopifyPreorderSection(values)?.product).toHaveProperty("price");
  });

  // Owner decision 2026-11-16: 0 is a legitimate Shopify price. Only an empty
  // price blocks submission.
  it("accepts a sale price of 0 for a Shopify pre-order and sends it as 0.00", () => {
    const values = buildPreOrderValues({
      item_pricing: { purchase_cost_per_piece: null, expected_sale_price_per_piece: 0 },
    });

    expect(PreOrderFormSchema.safeParse(values).success).toBe(true);
    expect(buildShopifyPreorderSection(values)?.product).toMatchObject({ price: "0.00" });
  });

  it("does not require a price when the selected shop has no usable locations", () => {
    const values = buildPreOrderValues({
      shopify_inventory_unavailable_for: "shop-1",
      inventoryQuantities: [],
    });

    expect(buildShopifyPreorderSection(values)).toBeUndefined();
    expect(PreOrderFormSchema.safeParse(values).success).toBe(true);
  });

  it("allows a complete Pre-order without Shopify when there are no shops", () => {
    const values = buildPreOrderValues({
      has_shopify_shops: false,
      shopIntegrationIds: [],
      inventoryQuantities: [],
    });

    expect(PreOrderFormSchema.safeParse(values).success).toBe(true);
    expect(buildShopifyPreorderSection(values)).toBeUndefined();
  });

  it.each([true, undefined])(
    "requires a shop unless availability is confirmed empty (%s)",
    (has_shopify_shops) => {
      const result = PreOrderFormSchema.safeParse(
        buildPreOrderValues({
          has_shopify_shops,
          shopIntegrationIds: [],
          inventoryQuantities: [],
        }),
      );

      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(
        expect.objectContaining({
          path: ["shopIntegrationIds"],
          message: "Select a Shopify shop.",
        }),
      );
    },
  );

  it("still requires inventory for a selected shop", () => {
    const result = PreOrderFormSchema.safeParse(
      buildPreOrderValues({
        has_shopify_shops: false,
        inventoryQuantities: [],
      }),
    );

    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["inventoryQuantities"],
        message: "Select at least one inventory location.",
      }),
    );
  });

  it.each([
    [
      "category type",
      { major_category: undefined, item_category_id: undefined },
      ["item", "major_category"],
      "Select a category type.",
    ],
    [
      "category",
      { major_category: "wood" as const, item_category_id: undefined },
      ["item", "item_category_id"],
      "Select a category.",
    ],
  ])("requires a Pre-order %s", (_case, item, expectedPath, message) => {
    const result = PreOrderFormSchema.safeParse(
      buildPreOrderValues({ item }),
    );

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: expectedPath, message }),
      ]),
    );
  });

  it("cannot normalize a hidden looked-up purchase cost without a category", () => {
    const values = buildPreOrderValues({
      item: {
        major_category: undefined,
        item_category_id: undefined,
        quantity: 4,
      },
      item_pricing: {
        purchase_cost_per_piece: 1250.5,
        expected_sale_price_per_piece: null,
      },
    });
    const parsed = PreOrderFormSchema.safeParse(values);
    const payload = parsed.success
      ? normalizeReturnFormPayload(
          parsed.data,
          ids,
          "pre_order",
          { forceItemInclusion: true },
        )
      : null;

    expect(parsed.success).toBe(false);
    expect(payload).toBeNull();
    expect(
      Boolean(
        payload &&
          "purchase_cost_minor" in (payload.item as Record<string, unknown>),
      ),
    ).toBe(false);
  });

  it("still rejects a negative price on the pricing field path", () => {
    const result = InternalFormSchema.safeParse(
      buildInternalValues({
        purchase_cost_per_piece: -1,
        expected_sale_price_per_piece: null,
      }),
    );

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(
        (issue) =>
          issue.path.join(".") === "item_pricing.purchase_cost_per_piece",
      ),
    ).toBe(true);
  });
});

describe("inline item pricing payload", () => {
  it("keeps wood prices per piece and multiplies the looked-up quantity", () => {
    const payload = normalizeInternalFormPayload(
      buildInternalValues({
        purchase_cost_per_piece: 19.995,
        expected_sale_price_per_piece: 12.345,
      }),
      ids,
    );

    expect(payload.item).toMatchObject({
      purchase_cost_minor: 4000,
      expected_sale_price_minor: 2470,
      currency: "swedish_krona",
    });
    const purchaseCostMinor = (payload.item as Record<string, unknown>)
      .purchase_cost_minor;
    expect(
      typeof purchaseCostMinor === "number" &&
        Number.isInteger(purchaseCostMinor),
    ).toBe(true);
  });

  it("omits both amounts and currency when neither was entered", () => {
    const payload = normalizeInternalFormPayload(
      buildInternalValues({
        purchase_cost_per_piece: null,
        expected_sale_price_per_piece: null,
      }),
      ids,
    );
    const item = payload.item as Record<string, unknown>;

    expect(item).not.toHaveProperty("purchase_cost_minor");
    expect(item).not.toHaveProperty("expected_sale_price_minor");
    expect(item).not.toHaveProperty("currency");
  });

  it("keeps an explicit zero and includes an item carried only by pricing", () => {
    const payload = normalizeInternalFormPayload(
      buildInternalValues(
        {
          purchase_cost_per_piece: 0,
          expected_sale_price_per_piece: null,
        },
        1,
        "",
      ),
      ids,
    );

    expect(payload.item).toMatchObject({
      purchase_cost_minor: 0,
      currency: "swedish_krona",
    });
    expect(payload.item).not.toHaveProperty("expected_sale_price_minor");
  });
});

function buildWorkerValues(quantity = 1): WorkerInternalFormValues {
  return {
    item: {
      designer: "",
      article_number: "0001297",
      sku: "",
      quantity,
      item_position: undefined,
      item_category_id: "cat_wood",
      major_category: "wood",
    },
    item_issues: [],
    item_issue_selection_draft: {},
    needs_photo_assignment: null,
    needs_cleaning_assignment: null,
    oiling_treatment_assignment: [],
  };
}

describe("worker internal form: hidden looked-up purchase cost", () => {
  it("sends the looked-up purchase cost per piece, multiplied by quantity, with currency", () => {
    const payload = normalizeWorkerInternalFormPayload(
      buildWorkerValues(2),
      ids,
      "wsec_wood_fix",
      8100,
    );

    expect(payload.item).toMatchObject({
      purchase_cost_minor: 1620000,
      currency: "swedish_krona",
    });
    expect(payload.item).not.toHaveProperty("expected_sale_price_minor");
  });

  it("sends no price fields when the lookup returned no purchase price", () => {
    const payload = normalizeWorkerInternalFormPayload(
      buildWorkerValues(),
      ids,
      "wsec_wood_fix",
    );
    const item = payload.item as Record<string, unknown>;

    expect(item).not.toHaveProperty("purchase_cost_minor");
    expect(item).not.toHaveProperty("expected_sale_price_minor");
    expect(item).not.toHaveProperty("currency");
  });

  it("keeps a looked-up purchase cost of zero", () => {
    const payload = normalizeWorkerInternalFormPayload(
      buildWorkerValues(),
      ids,
      "wsec_wood_fix",
      0,
    );

    expect(payload.item).toMatchObject({
      purchase_cost_minor: 0,
      currency: "swedish_krona",
    });
  });
});

describe("Shopify pre-order pricing", () => {
  it("derives product.price from the same expected-sale minor total", () => {
    const values = buildPreOrderValues({
      item: { quantity: 3 },
      item_pricing: {
        purchase_cost_per_piece: null,
        expected_sale_price_per_piece: 19.99,
      },
    });
    const payload = normalizeReturnFormPayload(
      values,
      ids,
      "pre_order",
      { forceItemInclusion: true },
    );
    const section = buildShopifyPreorderSection(values);

    expect(payload.item).toMatchObject({ expected_sale_price_minor: 5997 });
    expect(section?.product).toMatchObject({ price: "59.97" });
  });

  it("still builds the section without a price and omits product.price", () => {
    const section = buildShopifyPreorderSection(buildPreOrderValues());

    expect(section).toBeDefined();
    expect(section?.product).not.toHaveProperty("price");
  });

  it("keeps the shop and inventory guards", () => {
    expect(
      buildShopifyPreorderSection(
        buildPreOrderValues({ shopIntegrationIds: [] }),
      ),
    ).toBeUndefined();
    expect(
      buildShopifyPreorderSection(
        buildPreOrderValues({ inventoryQuantities: [] }),
      ),
    ).toBeUndefined();
  });
});
