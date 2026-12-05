import { describe, expect, it } from "vitest";
import { applyOperation, type Operation } from "./operations";
import type { Table } from "./types";

const t = (columns: string[], rows: string[][]): Table => ({ columns, rows, malformedRows: 0, unterminatedQuote: false });
const run = (table: Table, op: Operation) => applyOperation(table, op);

describe("operations", () => {
  const base = t(["name", "city", "spend", "joined"], [
    [" Ali ", "lahore", "$1,200", "2024-01-05"],
    ["Sara", "LAHORE", "20", "25/03/2024"],
    ["Sara", "LAHORE", "20", "25/03/2024"],
    ["", "", "", ""],
    ["Omar", "", "abc", "5 Jan 2024"],
  ]);

  it("does not mutate the input", () => {
    const copy = JSON.stringify(base);
    run(base, { type: "trim", columns: [0] });
    run(base, { type: "sort_rows", column: 0, dir: "desc" });
    expect(JSON.stringify(base)).toBe(copy);
  });

  it("trims and reports changed cells", () => {
    const r = run(base, { type: "trim", columns: [0] });
    expect(r.table.rows[0][0]).toBe("Ali");
    expect(r.preview.summary.cellsChanged).toBe(1);
    expect(r.preview.cellChanges[0]).toMatchObject({ row: 0, col: 0, before: " Ali ", after: "Ali" });
  });

  it("changes case", () => {
    expect(run(base, { type: "case", columns: [1], mode: "title" }).table.rows[1][1]).toBe("Lahore");
    expect(run(base, { type: "case", columns: [1], mode: "upper" }).table.rows[0][1]).toBe("LAHORE");
  });

  it("removes exact duplicates but not blank rows", () => {
    const r = run(base, { type: "dedupe_rows", columns: null });
    expect(r.preview.summary.rowsRemoved).toBe(1);
    expect(r.table.rows).toHaveLength(4);
    expect(r.preview.removedRows[0].row).toBe(2);
  });

  it("dedupes on selected columns and ignores missing keys", () => {
    const r = run(base, { type: "dedupe_rows", columns: [0] });
    expect(r.preview.summary.rowsRemoved).toBe(1);
  });

  it("removes empty rows and columns", () => {
    expect(run(base, { type: "remove_empty_rows" }).table.rows).toHaveLength(4);
    const withEmpty = t(["a", "b"], [["1", ""], ["2", " "]]);
    const r = run(withEmpty, { type: "remove_empty_columns" });
    expect(r.table.columns).toEqual(["a"]);
    expect(r.table.rows).toEqual([["1"], ["2"]]);
    expect(r.preview.removedColumns).toEqual(["b"]);
  });

  it("replaces missing values", () => {
    const r = run(base, { type: "replace_missing", columns: [1], value: "Unknown" });
    expect(r.preview.summary.cellsChanged).toBe(2);
  });

  it("converts numbers without losing unconvertible values", () => {
    const r = run(base, { type: "convert_type", column: 2, to: "decimal" });
    expect(r.table.rows.map((x) => x[2])).toEqual(["1200", "20", "20", "", "abc"]);
    expect(r.preview.warnings[0]).toContain("1");
  });

  it("keeps values with leading zeros when converting", () => {
    const r = run(t(["id"], [["007"], ["8"]]), { type: "convert_type", column: 0, to: "integer" });
    expect(r.table.rows).toEqual([["007"], ["8"]]);
  });

  it("normalizes dates and leaves unknown values", () => {
    const r = run(base, { type: "normalize_dates", column: 3, output: "YYYY-MM-DD", slashOrder: "dmy" });
    expect(r.table.rows.map((x) => x[3])).toEqual(["2024-01-05", "2024-03-25", "2024-03-25", "", "2024-01-05"]);
  });

  it("renames a column", () => {
    const r = run(base, { type: "rename_column", column: 1, name: "town" });
    expect(r.table.columns[1]).toBe("town");
    expect(r.preview.headerChanges).toEqual([{ from: "city", to: "town" }]);
  });

  it("standardizes categories", () => {
    const r = run(base, { type: "standardize_categories", column: 1, mapping: { LAHORE: "Lahore", lahore: "Lahore" } });
    expect(r.table.rows.map((x) => x[1])).toEqual(["Lahore", "Lahore", "Lahore", "", ""]);
  });

  it("filters and sorts", () => {
    const f = run(base, { type: "filter_rows", column: 1, condition: "equals", value: "lahore" });
    expect(f.table.rows).toHaveLength(3);
    const s = run(base, { type: "sort_rows", column: 3, dir: "asc" });
    expect(s.table.rows[s.table.rows.length - 1][3]).toBe("");
    expect(s.table.rows).toHaveLength(base.rows.length);
  });

  it("rejects a bad column", () => {
    expect(() => run(base, { type: "convert_type", column: 99, to: "integer" })).toThrow();
  });
});
