/**
 * The inventory detail's quantity pills and what each one is made of.
 * Requirement buckets list the requirements counted in that number (one row
 * per requirement, so the rows add up to the pill); "ordered" lists the open
 * orders, because the ordered total is the orders' amounts.
 */

export type InventoryBucketKey = "ordered" | "in_need" | "in_use" | "total_used";

export type RequirementState =
  | "missing_quantity"
  | "available"
  | "needs_ordering"
  | "ordered"
  | "in_use"
  | "completed"
  | "failed";

type BucketDefinition =
  | { key: InventoryBucketKey; label: string; kind: "orders"; orderStates: readonly string[] }
  | {
      key: InventoryBucketKey;
      label: string;
      kind: "requirements";
      requirementStates: readonly RequirementState[];
    };

export const INVENTORY_BUCKETS: Record<InventoryBucketKey, BucketDefinition> = {
  ordered: {
    key: "ordered",
    label: "Ordered",
    kind: "orders",
    orderStates: ["ordered", "partially_received"],
  },
  in_need: {
    key: "in_need",
    label: "In need",
    kind: "requirements",
    requirementStates: ["available", "needs_ordering", "ordered"],
  },
  in_use: {
    key: "in_use",
    label: "In use",
    kind: "requirements",
    requirementStates: ["in_use"],
  },
  total_used: {
    key: "total_used",
    label: "Total used",
    kind: "requirements",
    requirementStates: ["completed"],
  },
};

const REQUIREMENT_STATE_LABELS: Record<RequirementState, string> = {
  missing_quantity: "Missing quantity",
  available: "From stock",
  needs_ordering: "Needs ordering",
  ordered: "Ordered",
  in_use: "In use",
  completed: "Used",
  failed: "Cancelled",
};

export function requirementStateLabel(state: string): string {
  return REQUIREMENT_STATE_LABELS[state as RequirementState] ?? state;
}

const TASK_STATE_LABELS: Record<string, string> = {
  pending: "Pending",
  assigned: "Assigned",
  working: "Working",
  stalled: "Stalled",
  ready: "Ready",
  resolved: "Resolved",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function taskStateLabel(state: string): string {
  return TASK_STATE_LABELS[state] ?? state;
}
