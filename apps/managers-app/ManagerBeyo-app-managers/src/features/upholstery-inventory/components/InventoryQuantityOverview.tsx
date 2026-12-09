import { useState } from "react";

import { FloatingKeyboardBar, preventFocusSteal } from "@beyo/ui";
import { ChevronRight, Pencil } from "lucide-react";

import { cn } from "@/lib/utils";

import { useSetStoredAmount } from "../actions/use-set-stored-amount";
import { normalizeNonNegativeDecimalString } from "../lib/decimal";
import { useInventoryDetailContext } from "../providers/InventoryDetailProvider";

function Metric({
  label,
  value,
  badge,
  onOpen,
}: {
  label: string;
  value: string;
  badge?: { text: string; positive: boolean };
  onOpen: () => void;
}): React.JSX.Element {
  return (
    <button
      className="group flex min-w-0 items-center gap-2 rounded-2xl bg-card px-3.5 py-3 text-left ring-1 ring-border/70 transition active:scale-[0.98] active:bg-muted/40"
      data-testid={`upholstery-inventory-metric-${label.toLowerCase().replace(/\s+/g, "-")}`}
      type="button"
      onClick={onOpen}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-medium text-muted-foreground">
            {label}
          </span>
          {badge ? (
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold leading-tight",
                badge.positive
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                  : "bg-destructive/10 text-destructive",
              )}
            >
              {badge.text}
            </span>
          ) : null}
        </div>
        <p className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground">
          {value}
        </p>
      </div>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground/70 transition group-active:translate-x-0.5"
      />
    </button>
  );
}

export function InventoryQuantityOverview(): React.JSX.Element | null {
  const { inventoryId, detail, openBucket } = useInventoryDetailContext();
  const setStoredAmount = useSetStoredAmount();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!detail) {
    return null;
  }

  const normalized = normalizeNonNegativeDecimalString(draft);

  function startEdit(): void {
    setDraft(detail!.raw?.current_stored_amount_meters ?? "");
    setSaveError(null);
    setIsEditing(true);
  }

  function cancelEdit(): void {
    setIsEditing(false);
    setSaveError(null);
  }

  function handleSave(): void {
    if (normalized === null) {
      setSaveError("Enter a non-negative amount.");
      return;
    }
    setStoredAmount.mutate(
      { inventoryId, current_stored_amount_meters: normalized },
      {
        onSuccess: () => {
          setIsEditing(false);
          setSaveError(null);
        },
        onError: () => {
          setSaveError("Could not save. Try again.");
        },
      },
    );
  }

  return (
    <div
      className="flex flex-col gap-3"
      data-testid="upholstery-inventory-quantity-overview"
    >
      {isEditing ? (
        <FloatingKeyboardBar
          renderControls={({ inputRef }) => (
            <div className="flex flex-col gap-3 rounded-xl bg-background px-4 py-3">
              <span className="text-xs font-medium text-muted-foreground">
                Stored
              </span>

              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  autoFocus
                  className="min-w-0 flex-1 bg-transparent text-2xl font-semibold text-foreground outline-none"
                  inputMode="decimal"
                  placeholder="0.000"
                  value={draft}
                  onChange={(event) => {
                    setSaveError(null);
                    setDraft(event.target.value);
                  }}
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  m
                </span>
              </div>

              {saveError ? (
                <p className="text-sm text-destructive">{saveError}</p>
              ) : null}

              <div className="flex gap-2">
                <button
                  className="flex-1 rounded-2xl border border-border bg-card py-3 text-sm font-medium text-primary shadow-sm"
                  type="button"
                  onMouseDown={preventFocusSteal}
                  onClick={cancelEdit}
                >
                  Cancel
                </button>
                <button
                  className="flex-1 rounded-2xl bg-primary py-3 text-sm font-medium text-card disabled:opacity-40"
                  disabled={setStoredAmount.isPending || normalized === null}
                  type="button"
                  onMouseDown={preventFocusSteal}
                  onClick={handleSave}
                >
                  Confirm
                </button>
              </div>
            </div>
          )}
        />
      ) : (
        <button
          className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3.5 text-left ring-1 ring-border/70 transition active:scale-[0.99] active:bg-muted/40"
          type="button"
          onClick={startEdit}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Stored
              </span>
              {detail.availableIsPositive ? (
                <span className="max-w-22 shrink-0 truncate rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-semibold leading-tight text-emerald-700">
                  +{detail.availableDisplay}
                </span>
              ) : null}
            </div>
            <p className="mt-1 truncate text-3xl font-semibold tabular-nums text-foreground">
              {detail.storedDisplay}
            </p>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted/60">
            <Pencil aria-hidden="true" className="size-4 text-foreground" />
          </span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Metric
          label="Ordered"
          value={detail.orderedDisplay}
          onOpen={() => openBucket("ordered", detail.orderedDisplay)}
        />
        <Metric
          label="In need"
          value={detail.inNeedDisplay}
          badge={
            detail.availableIsNegative
              ? { text: detail.availableDisplay, positive: false }
              : undefined
          }
          onOpen={() => openBucket("in_need", detail.inNeedDisplay)}
        />
        <Metric
          label="In use"
          value={detail.inUseDisplay}
          onOpen={() => openBucket("in_use", detail.inUseDisplay)}
        />
        <Metric
          label="Total used"
          value={detail.totalUsedDisplay}
          onOpen={() => openBucket("total_used", detail.totalUsedDisplay)}
        />
      </div>
    </div>
  );
}
