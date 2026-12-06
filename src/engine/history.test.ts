import { describe, expect, it } from "vitest";
import { removalBlockReason, replayOperations, ReplayError, type HistoryEntry } from "./history";
import { applyOperation, type Operation } from "./operations";
import type { Table } from "./types";

const t = (columns: string[], rows: string[][]): Table => ({ columns, rows, malformedRows: 0, unterminatedQuote: false });
const base = t(["a", "b", "c"], [[" x ", "", "1"], [" x ", "", "1"], ["y", "", "2"]]);

const entry = (op: Operation): HistoryEntry => {
  const r = applyOperation(base, op);
  return { id: Math.random().toString(), op, label: op.type, at: 0, summary: r.preview.summary, warnings: [] };
};

describe("history", () => {
  it("replays operations in order and keeps every state", () => {
    const r = replayOperations(base, [{ type: "trim", columns: [0] }, { type: "dedupe_rows", columns: null }]);
    expect(r.tables).toHaveLength(2);
    expect(r.tables[0].rows[0][0]).toBe("x");
    expect(r.tables[1].rows).toHaveLength(2);
    expect(r.summaries[1].rowsRemoved).toBe(1);
  });

  it("reports which step cannot run", () => {
    try {
      replayOperations(base, [{ type: "remove_empty_columns" }, { type: "sort_rows", column: 2, dir: "asc" }]);
    } catch (e) {
      expect(e).toBeInstanceOf(ReplayError);
      expect((e as ReplayError).step).toBe(1);
    }
    // column "b" is empty, so removing it leaves only two columns and column 2 is gone
    expect(() => replayOperations(base, [{ type: "remove_empty_columns" }, { type: "sort_rows", column: 2, dir: "asc" }])).toThrow(ReplayError);
  });

  it("matches undo by replay: removing the last step equals the earlier state", () => {
    const ops: Operation[] = [{ type: "trim", columns: [0] }, { type: "dedupe_rows", columns: null }];
    const full = replayOperations(base, ops);
    const without = replayOperations(base, ops.slice(0, 1));
    expect(without.tables[0]).toEqual(full.tables[0]);
  });

  it("blocks removing a column removal that later steps depend on", () => {
    const entries = [entry({ type: "remove_empty_columns" }), entry({ type: "sort_rows", column: 0, dir: "asc" })];
    expect(removalBlockReason(entries, 0)).not.toBeNull();
    expect(removalBlockReason(entries, 1)).toBeNull();
    expect(removalBlockReason([entries[0]], 0)).toBeNull();
  });

  it("is deterministic", () => {
    const op: Operation = { type: "case", columns: [0], mode: "upper" };
    expect(applyOperation(base, op).table).toEqual(applyOperation(base, op).table);
  });
});
