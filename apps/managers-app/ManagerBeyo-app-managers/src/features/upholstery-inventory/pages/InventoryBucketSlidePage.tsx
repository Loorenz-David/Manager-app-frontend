import { useMemo, useRef } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useHeaderlessSlidePage } from "@beyo/hooks";
import { BackendImage, PullToRefresh } from "@beyo/ui";
import { formatDateTime } from "@beyo/tasks";

import { ImagePlaceholder } from "@/components/primitives";
import { useSurface } from "@/hooks/use-surface";
import { useSurfaceProps } from "@/hooks/use-surface-props";
import {
  TASK_DETAIL_SURFACE_ID,
  type TaskDetailSurfaceProps,
} from "@/features/tasks/surfaces";
import { fetchOrders } from "@/features/upholstery-ordering/api/fetch-upholstery-ordering";
import { OrderCard } from "@/features/upholstery-ordering/components/OrderCard";
import { toOrderCardViewModel } from "@/features/upholstery-ordering/lib/upholstery-ordering-dto";
import {
  UPHOLSTERY_ORDER_DETAIL_SLIDE_ID,
  type OrderDetailSurfaceProps,
} from "@/features/upholstery-ordering/surfaces";
import type { OrderCardViewModel, UpholsteryOrderState } from "@/features/upholstery-ordering/types";
import type { UpholsteryInventoryId } from "@/types/common";

import {
  listUpholsteryInventoryRequirements,
  type InventoryRequirementRow,
} from "../api/list-upholstery-inventory-requirements";
import { upholsteryInventoryKeys } from "../api/upholstery-inventory-keys";
import {
  INVENTORY_BUCKETS,
  requirementStateLabel,
  taskStateLabel,
} from "../lib/inventory-buckets";
import { formatMeters } from "../lib/decimal";
import type { InventoryBucketSurfaceProps } from "../surfaces";

const PAGE_SIZE = 50;

function RequirementRow({
  row,
  showState,
  onOpenTask,
}: {
  row: InventoryRequirementRow;
  showState: boolean;
  onOpenTask: (taskId: string) => void;
}): React.JSX.Element {
  const item = row.primary_item;
  const image = row.item_images[0]?.image_url ?? null;
  const title = item?.article_number
    ? `#${item.article_number}`
    : (item?.sku ?? "Item");
  const task = row.task;
  const secondary =
    row.requirement.state === "completed" && row.requirement.completed_at
      ? `Used ${formatDateTime(row.requirement.completed_at)}`
      : showState
        ? requirementStateLabel(row.requirement.state)
        : null;

  return (
    <button
      className="flex w-full items-center gap-3 rounded-2xl bg-card p-2.5 text-left ring-1 ring-border/70 transition active:scale-[0.99] active:bg-muted/40 disabled:active:scale-100"
      data-testid="inventory-bucket-requirement"
      disabled={!task}
      type="button"
      onClick={() => task && onOpenTask(task.client_id)}
    >
      <BackendImage
        className="size-14 shrink-0 rounded-xl object-cover"
        fallback={
          <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
            <ImagePlaceholder iconClassName="size-5 text-muted-foreground/60" />
          </div>
        }
        src={image}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {task
            ? `Task #${task.task_scalar_id} · ${taskStateLabel(task.state)}`
            : "No task"}
        </p>
        {secondary ? (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{secondary}</p>
        ) : null}
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
        {formatMeters(row.requirement.amount_meters) ?? "—"}
      </span>
      {task ? (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
    </button>
  );
}

function RequirementsList({
  inventoryId,
  bucket,
  states,
  fallbackSummary,
}: {
  inventoryId: UpholsteryInventoryId;
  bucket: string;
  states: readonly string[];
  fallbackSummary: React.ReactNode;
}): React.JSX.Element {
  const surface = useSurface();
  const query = useInfiniteQuery({
    queryKey: upholsteryInventoryKeys.bucket(inventoryId, bucket),
    queryFn: ({ pageParam }) =>
      listUpholsteryInventoryRequirements(inventoryId, {
        states,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      last.requirements_pagination.has_more
        ? last.requirements_pagination.offset + last.requirements_pagination.limit
        : undefined,
  });
  const rows = useMemo(
    () => query.data?.pages.flatMap((page) => page.requirements_pagination.items) ?? [],
    [query.data],
  );
  const first = query.data?.pages[0];
  const showState = states.length > 1;

  function openTask(taskId: string): void {
    surface.open(TASK_DETAIL_SURFACE_ID, { taskId } satisfies TaskDetailSurfaceProps);
  }

  return (
    <ListFrame
      isError={query.isError}
      isPending={query.isPending}
      summary={
        first
          ? `${formatMeters(first.total_meters) ?? "0 m"} · ${first.total_count} ${
              first.total_count === 1 ? "item" : "items"
            }`
          : fallbackSummary
      }
      onRefresh={async () => {
        await query.refetch();
      }}
    >
      {rows.length === 0 ? (
        <EmptyList />
      ) : (
        <>
          {rows.map((row) => (
            <RequirementRow
              key={row.requirement.client_id}
              row={row}
              showState={showState}
              onOpenTask={openTask}
            />
          ))}
          {query.hasNextPage ? (
            <ShowMore
              isLoading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            />
          ) : null}
        </>
      )}
    </ListFrame>
  );
}

function OrdersList({
  inventoryId,
  orderStates,
}: {
  inventoryId: UpholsteryInventoryId;
  orderStates: readonly string[];
}): React.JSX.Element {
  const surface = useSurface();
  const query = useQuery({
    queryKey: upholsteryInventoryKeys.bucket(inventoryId, "ordered"),
    queryFn: () =>
      fetchOrders({
        limit: 100,
        offset: 0,
        states: orderStates as readonly UpholsteryOrderState[],
        upholsteryInventoryIds: [inventoryId],
      }),
  });
  const cards = useMemo(
    () => (query.data?.items ?? []).map(toOrderCardViewModel),
    [query.data],
  );
  const awaiting = cards.reduce((sum, card) => sum + card.remainingReceivableMeters, 0);

  function openOrder(card: OrderCardViewModel): void {
    surface.open(UPHOLSTERY_ORDER_DETAIL_SLIDE_ID, {
      order: card,
    } satisfies OrderDetailSurfaceProps);
  }

  return (
    <ListFrame
      isError={query.isError}
      isPending={query.isPending}
      summary={`${formatMeters(String(awaiting)) ?? "0 m"} awaiting · ${cards.length} ${
        cards.length === 1 ? "order" : "orders"
      }`}
      onRefresh={async () => {
        await query.refetch();
      }}
    >
      {cards.length === 0 ? (
        <EmptyList />
      ) : (
        <div className="-mx-4 flex flex-col gap-3">
          {cards.map((card) => (
            <OrderCard key={card.orderId} card={card} onOpen={openOrder} />
          ))}
        </div>
      )}
    </ListFrame>
  );
}

function ListFrame({
  summary,
  isPending,
  isError,
  onRefresh,
  children,
}: {
  summary: React.ReactNode;
  isPending: boolean;
  isError: boolean;
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
}): React.JSX.Element {
  const { title } = useSurfaceProps<InventoryBucketSurfaceProps>();
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PullToRefresh
        className="min-h-0 flex-1"
        scrollClassName="overflow-y-auto overscroll-y-none"
        scrollRef={scrollRef}
        onRefresh={onRefresh}
      >
        <div className="flex flex-col gap-4 px-4 pb-[calc(var(--safe-bottom,0px)+1.5rem)] pt-3">
          <div>
            <h2 className="text-xl font-semibold text-foreground">{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{summary}</p>
          </div>
          {isPending ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : isError ? (
            <p className="text-sm text-muted-foreground">Could not load this list.</p>
          ) : (
            <div className="flex flex-col gap-2">{children}</div>
          )}
        </div>
      </PullToRefresh>
    </div>
  );
}

function EmptyList(): React.JSX.Element {
  return (
    <p className="rounded-2xl bg-card p-4 text-center text-sm text-muted-foreground ring-1 ring-border/70">
      Nothing here.
    </p>
  );
}

function ShowMore({
  isLoading,
  onClick,
}: {
  isLoading: boolean;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <div className="flex justify-center pt-2">
      <button
        className="rounded-full bg-card px-5 py-2 text-sm font-medium text-foreground ring-1 ring-border/70 disabled:opacity-50"
        disabled={isLoading}
        type="button"
        onClick={onClick}
      >
        {isLoading ? "Loading…" : "Show more"}
      </button>
    </div>
  );
}

export function InventoryBucketSlidePage(): React.JSX.Element {
  const { inventoryId, bucket, totalDisplay } =
    useSurfaceProps<InventoryBucketSurfaceProps>();

  useHeaderlessSlidePage();

  const definition = bucket ? INVENTORY_BUCKETS[bucket] : undefined;
  if (!inventoryId || !definition) {
    return <div className="p-6 text-sm text-muted-foreground">Nothing to show.</div>;
  }

  return (
    <div className="h-full bg-background" data-testid="upholstery-inventory-bucket-slide">
      {definition.kind === "orders" ? (
        <OrdersList
          inventoryId={inventoryId as UpholsteryInventoryId}
          orderStates={definition.orderStates}
        />
      ) : (
        <RequirementsList
          bucket={definition.key}
          inventoryId={inventoryId as UpholsteryInventoryId}
          states={definition.requirementStates}
          fallbackSummary={totalDisplay ?? ""}
        />
      )}
    </div>
  );
}
