import { useMemo } from "react";

import { useSurface } from "@/hooks/use-surface";
import {
  TASK_DETAIL_SURFACE_ID,
  type TaskDetailSurfaceProps,
} from "@/features/tasks/surfaces";
import type { UpholsteryInventoryId } from "@/types/common";

import { useUpholsteryInventoryHistoryInfiniteQuery } from "../api/use-upholstery-inventory-history-infinite-query";
import {
  flattenHistoryPages,
  getHistoryDriftBanner,
} from "../lib/inventory-history";
import { toHistoryLines, type HistoryLine } from "../lib/inventory-history-lines";

export function useInventoryHistoryTimelineController(
  inventoryId: UpholsteryInventoryId,
) {
  const query = useUpholsteryInventoryHistoryInfiniteQuery({ inventoryId });
  const surface = useSurface();
  const pages = query.data?.pages;

  const lines = useMemo<HistoryLine[]>(
    () => toHistoryLines(flattenHistoryPages(pages ?? [])),
    [pages],
  );

  // The server sends integrity on the first (cursor-less) page only.
  const driftBanner = useMemo(
    () => getHistoryDriftBanner(pages?.[0]?.integrity ?? null),
    [pages],
  );

  function openTask(taskId: string): void {
    surface.open(TASK_DETAIL_SURFACE_ID, {
      taskId,
    } satisfies TaskDetailSurfaceProps);
  }

  function loadMore(): void {
    if (!query.hasNextPage || query.isFetchingNextPage) return;
    void query.fetchNextPage();
  }

  return {
    lines,
    driftBanner,
    isPending: query.isPending,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    isLoadingMore: query.isFetchingNextPage,
    loadMore,
    openTask,
  };
}

export type InventoryHistoryTimelineController = ReturnType<
  typeof useInventoryHistoryTimelineController
>;
