import type {
  InternalFormValues,
  PreOrderFormValues,
  ReturnFormValues,
  WorkerInternalFormValues,
  WorkerItemIssueSelectionDraft,
} from "../types";
import {
  INLINE_PRICING_CURRENCY,
  resolveTotalMinor,
  toMajorUnitString,
  type ItemPricingFields,
} from "@beyo/item-economics";
import {
  hasMeaningfulNoteContent,
  toTaskNoteContentBlocks,
  type TaskNoteComposerValue,
} from "@beyo/task-notes";

import { resolvePreorderShopifyTarget } from "./preorder-shopify-target";
import { toShopifyProductDescription } from "./to-shopify-product-description";

type BaseIds = {
  taskClientId: string;
  itemClientId: string;
  customerClientId: string;
  noteClientId: string;
  currentUserClientId: string;
};

function toOptionalString(
  value: string | null | undefined,
): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function toOptionalNumber(value: number | null | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function buildCustomerFields(
  customer: Partial<ReturnFormValues["customer"]> | undefined,
) {
  const address = customer?.address;

  return {
    customer_display_name: (customer?.display_name ?? "").trim(),
    primary_phone_number: toOptionalString(customer?.primary_phone_number),
    primary_email: toOptionalString(customer?.primary_email),
    customer_address: {
      line1: toOptionalString(address?.street) ?? "",
      city: toOptionalString(address?.city),
      postal_code: toOptionalString(address?.postal_code),
      coordinates:
        toOptionalNumber(address?.coordinates?.latitude) != null ||
        toOptionalNumber(address?.coordinates?.longitude) != null
          ? {
              latitude: toOptionalNumber(address?.coordinates?.latitude),
              longitude: toOptionalNumber(address?.coordinates?.longitude),
            }
          : undefined,
    },
  };
}

function buildItemFields(
  item: ReturnFormValues["item"],
  pricing: ItemPricingFields | undefined,
  itemClientId: string,
  forceInclude: boolean,
) {
  const purchaseCostMinor = resolveTotalMinor(
    pricing?.purchase_cost_per_piece,
    item.quantity,
  );
  const expectedSalePriceMinor = resolveTotalMinor(
    pricing?.expected_sale_price_per_piece,
    item.quantity,
  );
  const hasInlinePricing =
    purchaseCostMinor != null || expectedSalePriceMinor != null;
  const hasAnyItemData =
    Boolean(
      toOptionalString(item.article_number) ??
        toOptionalString(item.sku) ??
        toOptionalString(item.designer) ??
        item.item_category_id ??
        toOptionalString(item.item_position) ??
        toOptionalString(item.item_zone) ??
        item.major_category ??
        (item.quantity != null && item.quantity !== 1
          ? String(item.quantity)
          : ""),
    ) ||
    // Recording "this item has no upholstery" is itself item data worth sending.
    item.can_have_upholstery !== undefined ||
    hasInlinePricing;

  if (!forceInclude && !hasAnyItemData) {
    return undefined;
  }

  return {
    client_id: itemClientId,
    article_number: toOptionalString(item.article_number),
    sku: toOptionalString(item.sku),
    item_category_id: item.item_category_id || undefined,
    quantity: item.quantity ?? 1,
    designer: toOptionalString(item.designer),
    item_position: toOptionalString(item.item_position),
    item_zone: toOptionalString(item.item_zone),
    // Omitted when never recorded — the backend defaults it to `true`, and the
    // column rejects an explicit `null`.
    ...(item.can_have_upholstery === undefined
      ? {}
      : { can_have_upholstery: item.can_have_upholstery }),
    ...(purchaseCostMinor == null
      ? {}
      : { purchase_cost_minor: purchaseCostMinor }),
    ...(expectedSalePriceMinor == null
      ? {}
      : { expected_sale_price_minor: expectedSalePriceMinor }),
    ...(hasInlinePricing ? { currency: INLINE_PRICING_CURRENCY } : {}),
    // Forwarded verbatim from the item lookup, never reshaped: the backend
    // derives `properties_signature` from this exact blob and that signature
    // is what groups the item's typical samples. Omitted when absent or
    // empty — the write path treats `null` and `{}` alike as "nothing to say"
    // and refuses to clear an existing snapshot with either, so sending them
    // only adds noise to the request.
    ...(item.properties && Object.keys(item.properties).length > 0
      ? { properties: item.properties }
      : {}),
  };
}

function buildIssueFields(issues: ReturnFormValues["item_issues"]) {
  if (!issues || issues.length === 0) {
    return undefined;
  }

  return issues.map((entry) => ({
    issue_type_id: entry.issue_id,
    issue_severity_id: entry.issue_severity_id || undefined,
  }));
}

export function toWorkerItemIssueFields(
  draft: WorkerItemIssueSelectionDraft,
): ReturnFormValues["item_issues"] {
  return Object.entries(draft ?? {})
    .filter(([, intensity]) => intensity > 0)
    .map(([issueId]) => ({
      issue_id: issueId,
      issue_severity_id: "",
    }));
}

function buildUpholsteryFields(
  upholstery: ReturnFormValues["item_upholstery"],
  canHaveUpholstery: boolean | undefined,
) {
  // An item marked as "no upholstery" never carries an upholstery section, even
  // if an amount was typed before the user changed their mind.
  if (canHaveUpholstery === false) {
    return undefined;
  }

  if (
    !upholstery.upholstery_client_id &&
    upholstery.upholstery_amount_meters == null
  ) {
    return undefined;
  }

  const upholsteryId = upholstery.upholstery_client_id
    ? { upholstery_id: upholstery.upholstery_client_id }
    : {};

  return {
    ...upholsteryId,
    source: "internal" as const,
    amount_meters: upholstery.upholstery_amount_meters ?? undefined,
  };
}

function buildNotePayload(
  noteContent: TaskNoteComposerValue | null | undefined,
  noteClientId: string,
  currentUserClientId: string,
) {
  if (!hasMeaningfulNoteContent(noteContent) || !noteContent) {
    return undefined;
  }

  return {
    client_id: noteClientId,
    note_type: "user_note" as const,
    content: toTaskNoteContentBlocks(noteContent.content),
    plain_text: noteContent.plainText,
    users_read_list: currentUserClientId ? [currentUserClientId] : [],
  };
}

export function normalizeReturnFormPayload(
  values: ReturnFormValues | PreOrderFormValues,
  ids: BaseIds,
  taskType: "return" | "pre_order" = "return",
  /**
   * Set by the caller when a blank identity is the intended, auto-assign
   * path for this submission (a configured SKU template, with the form's own
   * rule for when that's allowed to apply — e.g. pre-order always, return
   * only for `after_purchase`). Without this, an item with no identity *and*
   * nothing else filled in (no category, no designer, quantity still 1) is
   * omitted from the request entirely rather than sent as `item: {}` — which
   * creates nothing at all instead of letting the backend auto-assign a sku.
   */
  { forceItemInclusion = false }: { forceItemInclusion?: boolean } = {},
): Record<string, unknown> {
  const isStoreReturn = values.return_source === "store_return";
  const issueFields = buildIssueFields(values.item_issues);
  const upholsteryFields = buildUpholsteryFields(
    values.item_upholstery,
    values.item.can_have_upholstery,
  );
  const itemFields = buildItemFields(
    values.item,
    "item_pricing" in values ? values.item_pricing : undefined,
    ids.itemClientId,
    Boolean(issueFields) || Boolean(upholsteryFields) || forceItemInclusion,
  );
  const notePayload = buildNotePayload(
    values.note_content,
    ids.noteClientId,
    ids.currentUserClientId,
  );
  const steps = (values.working_section_assignments ?? []).map((assignment) => ({
    working_section_id: assignment.working_section_id,
    worker_id: assignment.assigned_worker_id || undefined,
  }));

  return {
    client_id: ids.taskClientId,
    task_type: taskType,
    state: "pending",
    priority: "normal",
    return_source: values.return_source || undefined,
    fulfillment_method: values.fulfillment_method || undefined,
    scheduled_start_at: values.scheduled_start_at || undefined,
    scheduled_end_at: values.scheduled_end_at || undefined,
    ready_by_at: values.ready_by_at || undefined,
    assortment:
      "assortment" in values ? toOptionalString(values.assortment) : undefined,
    ...(!isStoreReturn ? buildCustomerFields(values.customer) : {}),
    ...(itemFields ? { item: itemFields } : {}),
    ...(issueFields ? { item_issues: issueFields } : {}),
    ...(upholsteryFields ? { item_upholstery: upholsteryFields } : {}),
    ...(steps.length > 0 ? { steps } : {}),
    ...(notePayload ? { notes: [notePayload] } : {}),
  };
}

/**
 * Builds the optional `shopify_preorder` request section
 * (HANDOFF_TO_FRONTEND_task_preorder_shopify_product_20260727). Returns
 * undefined when the form has no complete Shopify selection — the endpoint
 * then behaves exactly as before. `price` is derived from the exact same
 * integer minor-unit total sent on `item` and converted to a decimal string.
 * The backend requires it on every Shopify product (a missing one is a 422), so
 * `PreOrderFormSchema` refuses to submit without it whenever this section will
 * be sent; both decide that with `resolvePreorderShopifyTarget`. The item's quantity is also sent separately
 * as the string-valued `custom.quantity` metafield; it does not affect the
 * independently selected inventory quantities.
 *
 * `sku`, `title` and `image_alt_text` are deliberately absent. All three used
 * to carry the reserved SKU, which the form no longer knows at request-build
 * time; the backend now fills them from the item's own SKU — auto-assigned
 * from the template or the seller's override — so the item and the Shopify
 * product are guaranteed to agree (HANDOFF_TO_FRONTEND_sku_template_gapless_
 * allocation_20260804 §4, and HANDOFF_TO_BACKEND_preorder_product_title_
 * defaults_to_item_sku_20260804 for title/alt text).
 *
 * `imageClientId` becomes `product.image_id` — never `image_url`, which is a
 * pass-through for externally hosted images only and skips size validation
 * (HANDOFF_TO_FRONTEND_item_image_urls_and_preorder_images_20260728). The two
 * are mutually exclusive; sending both is a 400. `product_category` is
 * deliberately omitted so Shopify's product type derives from the item's
 * category server-side.
 */
export function buildShopifyPreorderSection(
  values: PreOrderFormValues,
  { imageClientId }: { imageClientId?: string | null } = {},
): Record<string, unknown> | undefined {
  const shopIntegrationId = resolvePreorderShopifyTarget(values);
  const expectedSalePriceMinor = resolveTotalMinor(
    values.item_pricing.expected_sale_price_per_piece,
    values.item.quantity,
  );

  if (!shopIntegrationId) {
    return undefined;
  }

  const inventory = (values.inventoryQuantities ?? [])
    .filter((entry) => entry.shopIntegrationId === shopIntegrationId)
    .map((entry) => ({
      location_id: entry.locationId,
      quantity: entry.quantity > 0 ? entry.quantity : 1,
    }));

  const description = toShopifyProductDescription(values.note_content);

  return {
    shop_integration_id: shopIntegrationId,
    product: {
      ...(expectedSalePriceMinor == null
        ? {}
        : { price: toMajorUnitString(expectedSalePriceMinor) }),
      tags: ["preorder"],
      ...(description ? { description } : {}),
      ...(imageClientId ? { image_id: imageClientId } : {}),
    },
    metafields: {
      quantity: String(values.item.quantity ?? 1),
    },
    inventory,
  };
}

export function normalizeInternalFormPayload(
  values: InternalFormValues,
  ids: BaseIds,
): Record<string, unknown> {
  const issueFields = buildIssueFields(values.item_issues);
  const upholsteryFields = buildUpholsteryFields(
    values.item_upholstery,
    values.item.can_have_upholstery,
  );
  const itemFields = buildItemFields(
    values.item,
    values.item_pricing,
    ids.itemClientId,
    Boolean(issueFields) || Boolean(upholsteryFields),
  );
  const notePayload = buildNotePayload(
    values.note_content,
    ids.noteClientId,
    ids.currentUserClientId,
  );

  const steps = (values.working_section_assignments ?? []).map((assignment) => ({
    working_section_id: assignment.working_section_id,
    worker_id: assignment.assigned_worker_id || undefined,
  }));

  return {
    client_id: ids.taskClientId,
    task_type: "internal",
    state: "pending",
    priority: "normal",
    ready_by_at: values.ready_by_at || undefined,
    ...(itemFields ? { item: itemFields } : {}),
    ...(issueFields ? { item_issues: issueFields } : {}),
    ...(upholsteryFields ? { item_upholstery: upholsteryFields } : {}),
    ...(steps.length > 0 ? { steps } : {}),
    ...(notePayload ? { notes: [notePayload] } : {}),
  };
}

/**
 * `lookupPurchaseCostPerPiece` is the purchase price the item lookup returned.
 * The worker form never shows it (workers must not see purchase prices), but it
 * is sent so the item's purchase cost is registered at creation, exactly as the
 * manager form sends it.
 */
export function normalizeWorkerInternalFormPayload(
  values: WorkerInternalFormValues,
  ids: BaseIds,
  defaultWoodFixSectionId: string,
  lookupPurchaseCostPerPiece: number | null = null,
): Record<string, unknown> {
  const issueFields = buildIssueFields(values.item_issues);
  const itemFields = buildItemFields(
    values.item,
    {
      purchase_cost_per_piece: lookupPurchaseCostPerPiece,
      expected_sale_price_per_piece: null,
    },
    ids.itemClientId,
    Boolean(issueFields),
  );

  const dedupedSteps = new Map<
    string,
    { working_section_id: string; worker_id?: string }
  >();

  dedupedSteps.set(defaultWoodFixSectionId, {
    working_section_id: defaultWoodFixSectionId,
  });

  if (values.needs_photo_assignment?.working_section_id) {
    dedupedSteps.set(values.needs_photo_assignment.working_section_id, {
      working_section_id: values.needs_photo_assignment.working_section_id,
      worker_id: values.needs_photo_assignment.assigned_worker_id || undefined,
    });
  }

  if (values.needs_cleaning_assignment?.working_section_id) {
    dedupedSteps.set(values.needs_cleaning_assignment.working_section_id, {
      working_section_id: values.needs_cleaning_assignment.working_section_id,
      worker_id:
        values.needs_cleaning_assignment.assigned_worker_id || undefined,
    });
  }

  for (const assignment of values.oiling_treatment_assignment ?? []) {
    dedupedSteps.set(assignment.working_section_id, {
      working_section_id: assignment.working_section_id,
      worker_id: assignment.assigned_worker_id || undefined,
    });
  }

  return {
    client_id: ids.taskClientId,
    task_type: "internal",
    state: "pending",
    priority: "normal",
    ...(itemFields ? { item: itemFields } : {}),
    ...(issueFields ? { item_issues: issueFields } : {}),
    steps: Array.from(dedupedSteps.values()),
  };
}
