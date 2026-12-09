import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useUpholsteryPickerOptionQuery } from "@beyo/upholstery";
import { useSurfaceStore } from "@/providers/SurfaceProvider";
import type { UpholsteryInventoryId } from "@/types/common";

import { upholsteryInventoryKeys } from "../api/upholstery-inventory-keys";
import { useGetUpholsteryInventoryQuery } from "../api/use-get-upholstery-inventory-query";
import { deriveInventoryCondition } from "../lib/condition";
import type { InventoryBucketKey } from "../lib/inventory-buckets";
import { INVENTORY_BUCKETS } from "../lib/inventory-buckets";
import {
  INVENTORY_BUCKET_SLIDE_ID,
  INVENTORY_CREATION_SLIDE_ID,
  INVENTORY_DETAIL_ACTIONS_SHEET_ID,
  STORED_AMOUNT_SHEET_ID,
  type InventoryBucketSurfaceProps,
  type InventoryCreationSurfaceProps,
  type InventoryDetailActionsSurfaceProps,
  type InventoryDetailPrefill,
  type StoredAmountSurfaceProps,
} from "../surfaces";
import { toInventoryDetailViewModel, type InventoryDetailViewModel } from "../types";

function toPrefillViewModel(
  inventoryId: UpholsteryInventoryId,
  prefill: InventoryDetailPrefill,
): InventoryDetailViewModel {
  return {
    inventoryId,
    name: prefill.name,
    code: prefill.code ?? "No code",
    imageUrl: prefill.imageUrl,
    pageLink: null,
    availableDisplay: "0 m",
    availableIsPositive: false,
    availableIsNegative: false,
    storedDisplay: "0 m",
    orderedDisplay: "0 m",
    inNeedDisplay: "0 m",
    inUseDisplay: "0 m",
    totalUsedDisplay: "0 m",
    condition: deriveInventoryCondition({
      inventory_condition: "out_of_stock",
      hasActiveOrder: false,
    }),
    raw: null,
  };
}

export function useInventoryDetailController(
  inventoryId: UpholsteryInventoryId,
  prefill?: InventoryDetailPrefill,
) {
  const queryClient = useQueryClient();
  const query = useGetUpholsteryInventoryQuery(inventoryId);
  const upholsteryQuery = useUpholsteryPickerOptionQuery(
    query.data?.upholstery_id ?? null,
  );
  const detail = useMemo(() => {
    if (query.data) return toInventoryDetailViewModel(query.data);
    if (prefill) return toPrefillViewModel(inventoryId, prefill);
    return null;
  }, [query.data, prefill, inventoryId]);

  async function refetch(): Promise<void> {
    // Invalidating the detail(id) prefix refetches the detail query and the
    // history timeline nested under it, so pull-to-refresh refreshes both.
    await queryClient.invalidateQueries({
      queryKey: upholsteryInventoryKeys.detail(inventoryId),
    });
  }

  function openStoredAmountEditor(): void {
    useSurfaceStore.getState().open(STORED_AMOUNT_SHEET_ID, {
      inventoryId,
      prefill: {
        currentStoredAmountMeters:
          detail?.raw?.current_stored_amount_meters ?? null,
        imageUrl: detail?.imageUrl ?? null,
        upholsteryName: detail?.name ?? "",
        storedDisplay: detail?.storedDisplay ?? "0 m",
      },
    } satisfies StoredAmountSurfaceProps);
  }

  function openBucket(bucket: InventoryBucketKey, totalDisplay: string): void {
    const label = INVENTORY_BUCKETS[bucket].label;
    useSurfaceStore.getState().open(INVENTORY_BUCKET_SLIDE_ID, {
      inventoryId,
      bucket,
      title: detail?.name ? `${label} · ${detail.name}` : label,
      totalDisplay,
    } satisfies InventoryBucketSurfaceProps);
  }

  function openDetailActions(): void {
    useSurfaceStore.getState().open(INVENTORY_DETAIL_ACTIONS_SHEET_ID, {
      inventoryId,
      onEdit: openEdit,
    } satisfies InventoryDetailActionsSurfaceProps);
  }

  function openEdit(): void {
    if (!detail?.raw) {
      return;
    }

    useSurfaceStore.getState().open(INVENTORY_CREATION_SLIDE_ID, {
      mode: "edit",
      upholsteryId: detail.raw.upholstery_id,
      inventoryId: detail.raw.client_id,
      prefill: {
        upholstery_category_id:
          upholsteryQuery.data?.upholstery_category?.id ?? null,
        name: detail.raw.upholstery_name ?? "",
        code: detail.raw.upholstery_code ?? "",
        image_url: detail.raw.image_url,
        low_stock_threshold_meters: detail.raw.low_stock_threshold_meters,
        favorite: detail.raw.favorite,
      },
    } satisfies InventoryCreationSurfaceProps);
  }

  return {
    inventoryId,
    detail,
    isPending: query.isPending && !prefill && !query.data,
    isError: query.isError && !detail,
    refetch,
    openStoredAmountEditor,
    openBucket,
    openDetailActions,
    openEdit,
  };
}

export type InventoryDetailController = ReturnType<
  typeof useInventoryDetailController
>;
