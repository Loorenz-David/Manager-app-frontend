import { cn } from "@beyo/lib";
import { TimelineItem } from "@beyo/ui";

import type { HistoryLine, HistoryLineTone } from "../lib/inventory-history-lines";

type InventoryHistoryEntryProps = {
  line: HistoryLine;
  isNewest: boolean;
  isLast: boolean;
  onOpenTask: (taskId: string) => void;
};

const AMOUNT_TONE: Record<HistoryLineTone, string> = {
  in: "text-emerald-700 dark:text-emerald-400",
  out: "text-foreground",
  neutral: "text-foreground",
};

/** One plain line: "Used 2.5 m · A-1042" (the article number), who and when, and the stock after it. */
export function InventoryHistoryEntry({
  line,
  isNewest,
  isLast,
  onOpenTask,
}: InventoryHistoryEntryProps): React.JSX.Element {
  const onlyTaskId = line.tasks.length === 1 ? line.tasks[0].taskId : null;

  return (
    <TimelineItem
      data-testid="inventory-history-entry"
      emphasis={isNewest}
      isLast={isLast}
      onClick={onlyTaskId ? () => onOpenTask(onlyTaskId) : undefined}
    >
      <div className="flex min-w-0 items-baseline gap-3">
        <p className="min-w-0 flex-1 truncate text-sm text-foreground">
          <span className="font-semibold">{line.verb}</span>
          {line.amount ? (
            <span className={cn("ml-1 font-medium tabular-nums", AMOUNT_TONE[line.tone])}>
              {line.amount}
            </span>
          ) : null}
          {line.tasks.length > 0 ? (
            <span className="ml-1 text-muted-foreground">
              · {line.tasks.map((task) => task.label).join(", ")}
            </span>
          ) : null}
        </p>
        {line.storedAfter ? (
          <span
            className="shrink-0 text-xs tabular-nums text-muted-foreground"
            data-testid="inventory-history-stored-after"
          >
            Stock {line.storedAfter}
          </span>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {line.actorLabel} · {line.timeLabel}
      </p>
      {line.warning ? (
        <p className="mt-0.5 text-xs text-[#8a5a00]" data-testid="inventory-history-warning">
          {line.warning}
        </p>
      ) : null}
    </TimelineItem>
  );
}
