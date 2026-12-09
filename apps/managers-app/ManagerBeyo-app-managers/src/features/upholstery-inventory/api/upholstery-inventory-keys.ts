import type { UpholsteryInventoryId } from "@/types/common";

import type { ListUpholsteryInventoriesParams } from "../types";

export const upholsteryInventoryKeys = {
  all: ["upholstery-inventories"] as const,
  lists: () => [...upholsteryInventoryKeys.all, "list"] as const,
  list: (params: ListUpholsteryInventoriesParams = {}) =>
    [...upholsteryInventoryKeys.lists(), params] as const,
  details: () => [...upholsteryInventoryKeys.all, "detail"] as const,
  detail: (id: UpholsteryInventoryId) =>
    [...upholsteryInventoryKeys.details(), id] as const,
  // Nested under detail(id) so every detail invalidation/removal (mutations,
  // `upholstery:inventory-updated`, delete) also covers the history timeline.
  history: (id: UpholsteryInventoryId) =>
    [...upholsteryInventoryKeys.detail(id), "history"] as const,
  // Also nested under detail(id): the bucket pages refresh with the inventory.
  bucket: (id: UpholsteryInventoryId, bucket: string) =>
    [...upholsteryInventoryKeys.detail(id), "bucket", bucket] as const,
};
