import { formatDateTime } from "@beyo/tasks";

import type { InventoryHistoryRecord } from "../history-types";
import { formatMeters, toDecimal } from "./decimal";
import { getHistoryActorLabel, humanize } from "./inventory-history";

/**
 * The plain-language history: one line per thing that happened to the fabric
 * ("Used 2.5 m · A-1042"), with the stock left after it. Bookkeeping rows
 * (re-allocations, requirement state changes) are hidden; the task they
 * concern is shown on the line that caused them.
 */

export type HistoryLineTone = "in" | "out" | "neutral";

/** What a line is about: the item's article number, tapping opens its task. */
export type HistoryLineTask = { taskId: string | null; label: string };

export type HistoryLine = {
  id: string;
  verb: string;
  /** "2.5 m", "+1 m" for signed changes, or null when the verb says it all. */
  amount: string | null;
  tone: HistoryLineTone;
  tasks: HistoryLineTask[];
  /** Stock (stored) after this event, e.g. "16 m". */
  storedAfter: string | null;
  actorLabel: string;
  timeLabel: string;
  warning: string | null;
};

const MINUS = "−";

const WARNINGS: Record<string, string> = {
  in_need_clamped_at_zero: "The needed total was already lower than this; kept at 0.",
  stored_clamped_at_zero:
    "Stock on the books was lower than what was used; set to 0 until the next count.",
  in_use_clamped_at_zero: "In-use total was already lower than this; kept at 0.",
};

const HIDDEN = new Set(["allocation_run", "requirement_state_changed", "inventory_created"]);

function abs(value: string | null): string | null {
  const decimal = toDecimal(value);
  return decimal ? formatMeters(decimal.abs().toString()) : null;
}

function signed(value: string | null): string | null {
  const decimal = toDecimal(value);
  if (!decimal || decimal.isZero()) return null;
  return `${decimal.isNegative() ? MINUS : "+"}${formatMeters(decimal.abs().toString())}`;
}

type HistoryRef = Pick<InventoryHistoryRecord, "task" | "item">;

/** The article number people know the item by; the task number only when there is no item. */
function refLabel({ task, item }: HistoryRef): string | null {
  const article = item?.article_number?.trim() || item?.sku?.trim();
  if (article) return article;
  if (task) return `#${task.task_scalar_id}${task.is_deleted ? " (deleted)" : ""}`;
  return null;
}

function linesTasks(record: InventoryHistoryRecord): HistoryLineTask[] {
  const sources: HistoryRef[] = record.task || record.item ? [record] : record.children;
  const seen = new Set<string>();
  const tasks: HistoryLineTask[] = [];
  for (const source of sources) {
    const label = refLabel(source);
    const key = source.item?.client_id ?? source.task?.client_id;
    if (!label || !key || seen.has(key)) continue;
    seen.add(key);
    tasks.push({ taskId: source.task?.client_id ?? null, label });
  }
  return tasks;
}

function verbAndAmount(
  record: InventoryHistoryRecord,
): { verb: string; amount: string | null; tone: HistoryLineTone } | null {
  const quantity = record.quantity_meters;

  switch (record.movement_type) {
    case "opening_balance":
      return { verb: "History starts", amount: null, tone: "neutral" };
    case "need_added":
      return { verb: "Needed", amount: abs(quantity), tone: "neutral" };
    case "need_adjusted": {
      const decimal = toDecimal(quantity);
      if (!decimal || decimal.isZero()) return null;
      return decimal.isNegative()
        ? { verb: "Released", amount: abs(quantity), tone: "neutral" }
        : { verb: "Needed", amount: abs(quantity), tone: "neutral" };
    }
    case "reserved_for_use":
      return { verb: "In use", amount: abs(quantity), tone: "out" };
    case "use_finished":
    case "used_direct":
      return { verb: "Used", amount: abs(quantity), tone: "out" };
    case "use_rolled_back":
      return { verb: "Returned to stock", amount: abs(quantity), tone: "in" };
    case "order_placed":
      return {
        verb: "Ordered",
        amount: abs(quantity ?? record.upholstery_order?.order_amount_meters ?? null),
        tone: "neutral",
      };
    case "order_received":
      return {
        verb: "Received",
        amount: abs(quantity ?? record.upholstery_order?.received_amount_meters ?? null),
        tone: "in",
      };
    case "order_amount_changed":
      return { verb: "Order changed", amount: signed(quantity), tone: "neutral" };
    case "surplus_added":
      return { verb: "Surplus added", amount: abs(quantity), tone: "in" };
    case "stored_set":
      return {
        verb: "Counted",
        amount: formatMeters(quantity ?? record.after?.stored ?? null),
        tone: "neutral",
      };
    default:
      return { verb: humanize(record.movement_type), amount: abs(quantity), tone: "neutral" };
  }
}

export function toHistoryLine(record: InventoryHistoryRecord): HistoryLine | null {
  if (HIDDEN.has(record.movement_type)) return null;
  const head = verbAndAmount(record);
  if (!head) return null;

  const warnings = [
    record.anomaly ? (WARNINGS[record.anomaly] ?? humanize(record.anomaly)) : null,
    record.chain_break ? "Stock changed outside the recorded actions before this." : null,
  ].filter((text): text is string => Boolean(text));

  return {
    id: record.client_id,
    ...head,
    tasks: linesTasks(record),
    storedAfter: formatMeters(record.after?.stored ?? null),
    actorLabel: getHistoryActorLabel(record),
    timeLabel: formatDateTime(record.created_at),
    warning: warnings.length > 0 ? warnings.join(" ") : null,
  };
}

export function toHistoryLines(records: InventoryHistoryRecord[]): HistoryLine[] {
  return records
    .map(toHistoryLine)
    .filter((line): line is HistoryLine => line !== null);
}
