import { describe, expect, it } from "vitest";

import { buckets, childRecord, historyRecord } from "./inventory-history.fixtures";
import { toHistoryLine, toHistoryLines } from "./inventory-history-lines";

const task179 = {
  client_id: "tsk_179",
  task_scalar_id: 179,
  title: null,
  state: "working",
  is_deleted: false,
};

describe("toHistoryLine", () => {
  it.each([
    ["need_added", "upholstery_swapped", "2.500", "Needed", "2.5 m"],
    ["reserved_for_use", "step_transition", "2.000", "In use", "2 m"],
    ["use_finished", "step_transition", "2.000", "Used", "2 m"],
    ["used_direct", "task_finished", "4.000", "Used", "4 m"],
    ["order_placed", "order_created", "2.500", "Ordered", "2.5 m"],
    ["order_received", "order_received", "2.500", "Received", "2.5 m"],
    ["stored_set", "manual_stored_set", "12.500", "Counted", "12.5 m"],
    ["use_rolled_back", "task_finished", "1.000", "Returned to stock", "1 m"],
    ["surplus_added", "surplus_applied", "1.000", "Surplus added", "1 m"],
    ["need_adjusted", "task_finished", "-2.500", "Released", "2.5 m"],
    ["order_amount_changed", "order_amount_changed", "-1.000", "Order changed", "−1 m"],
  ])("%s → %s", (movement_type, trigger, quantity_meters, verb, amount) => {
    const line = toHistoryLine(historyRecord({ movement_type, trigger, quantity_meters }));
    expect(line?.verb).toBe(verb);
    expect(line?.amount).toBe(amount);
  });

  it("hides bookkeeping rows and zero adjustments", () => {
    for (const movement_type of ["allocation_run", "requirement_state_changed", "inventory_created"]) {
      expect(toHistoryLine(historyRecord({ movement_type }))).toBeNull();
    }
    expect(
      toHistoryLine(historyRecord({ movement_type: "need_adjusted", quantity_meters: "0" })),
    ).toBeNull();
  });

  it("shows the stock after the event and the task, from the children when the row has none", () => {
    const line = toHistoryLine(
      historyRecord({
        movement_type: "order_received",
        quantity_meters: "2.500",
        after: buckets({ stored: "16.000" }),
        created_by: { client_id: "usr_1", username: "Betty", profile_picture: null },
        children: [childRecord({ task: task179 }), childRecord({ client_id: "c2", task: task179 })],
      }),
    );
    expect(line?.storedAfter).toBe("16 m");
    expect(line?.tasks).toEqual([{ taskId: "tsk_179", label: "#179" }]);
    expect(line?.actorLabel).toBe("Betty");
  });

  it("names the item by its article number, not an id, and still opens the task", () => {
    const item = (client_id: string, article_number: string | null, sku: string | null = null) => ({
      client_id,
      article_number,
      sku,
      item_category_snapshot: null,
    });
    const line = toHistoryLine(
      historyRecord({
        movement_type: "used_direct",
        quantity_meters: "2.000",
        children: [
          childRecord({ task: task179, item: item("itm_1", "A-1042") }),
          childRecord({ client_id: "c2", task: task179, item: item("itm_1", "A-1042") }),
          childRecord({ client_id: "c3", task: null, item: item("itm_2", null, "SKU-7") }),
        ],
      }),
    );
    expect(line?.tasks).toEqual([
      { taskId: "tsk_179", label: "A-1042" },
      { taskId: null, label: "SKU-7" },
    ]);
  });

  it("explains a floored stock and an unrecorded change", () => {
    const line = toHistoryLine(
      historyRecord({
        movement_type: "used_direct",
        quantity_meters: "750.000",
        anomaly: "stored_clamped_at_zero",
        chain_break: true,
      }),
    );
    expect(line?.warning).toMatch(/set to 0 until the next count/);
    expect(line?.warning).toMatch(/outside the recorded actions/);
  });

  it("opening balance says history starts", () => {
    const [line] = toHistoryLines([
      historyRecord({ movement_type: "opening_balance", after: buckets({ stored: "11.500" }) }),
    ]);
    expect(line.verb).toBe("History starts");
    expect(line.amount).toBeNull();
    expect(line.storedAfter).toBe("11.5 m");
  });
});
