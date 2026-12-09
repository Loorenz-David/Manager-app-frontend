import type { HistoryDeltaChip } from "../lib/inventory-history";

/** Bucket delta chips, used by the drift banner. */
export function HistoryDeltaChips({
  chips,
}: {
  chips: HistoryDeltaChip[];
}): React.JSX.Element | null {
  if (chips.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {chips.map((chip) => (
        <span
          key={chip.bucket}
          className="inline-flex shrink-0 items-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium tabular-nums"
          data-testid="inventory-history-delta-chip"
        >
          {chip.label}
        </span>
      ))}
    </div>
  );
}
