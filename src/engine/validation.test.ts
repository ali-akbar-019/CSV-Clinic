import { describe, expect, it } from "vitest";
import { applyOperation } from "./operations";
import { buildNameMap, buildRecipe, fromNamed, toNamed } from "./recipe";
import { evaluateRule, validateDatasets, type ColumnRule } from "./validation";
import type { HistoryEntry } from "./history";
import type { Operation } from "./operations";
import type { Table } from "./types";

const t = (columns: string[], rows: string[][]): Table => ({ columns, rows, malformedRows: 0, unterminatedQuote: false });
const rule = (r: Partial<ColumnRule> & Pick<ColumnRule, "column" | "type">): ColumnRule => ({ id: "r", ...r });

describe("column rules", () => {
  const table = t(["age", "email", "status"], [["30", "a@x.com", "open"], ["abc", "", "closed"], ["200", "b@x.com", "weird"], ["30", "a@x.com", ""]]);
  it("not empty counts blanks", () => {
    expect(evaluateRule(table, rule({ column: "email", type: "not_empty" })).violations).toBe(1);
  });
  it("unique flags repeats", () => {
    expect(evaluateRule(table, rule({ column: "email", type: "unique" })).violations).toBe(1);
  });
  it("number range rejects non numbers and out of range", () => {
    const r = evaluateRule(table, rule({ column: "age", type: "number_range", min: 0, max: 120 }));
    expect(r.violations).toBe(2);
    expect(r.rows).toEqual([1, 2]);
  });
  it("one of, max length and pattern", () => {
    expect(evaluateRule(table, rule({ column: "status", type: "one_of", values: ["open", "closed"] })).violations).toBe(1);
    expect(evaluateRule(table, rule({ column: "status", type: "max_length", length: 4 })).violations).toBe(2);
    expect(evaluateRule(table, rule({ column: "email", type: "matches", pattern: "@x\\.com$" })).violations).toBe(0);
  });
  it("reports bad patterns and missing columns instead of throwing", () => {
    expect(evaluateRule(table, rule({ column: "email", type: "matches", pattern: "(" })).error).toBeDefined();
    expect(evaluateRule(table, rule({ column: "nope", type: "unique" })).error).toBeDefined();
  });
});

describe("validation report", () => {
  const original = t(["id", "city", "empty"], [["1", " Lahore", ""], ["2", "lahore", ""], ["2", "lahore", ""], ["", "", ""]]);
  const ops: Operation[] = [
    { type: "trim", columns: [1] },
    { type: "remove_empty_columns" },
    { type: "dedupe_rows", columns: null },
    { type: "remove_empty_rows" },
  ];
  let cleaned = original;
  const entries: HistoryEntry[] = [];
  const states: Table[] = [original];
  for (const op of ops) {
    const r = applyOperation(cleaned, op);
    cleaned = r.table;
    states.push(cleaned);
    entries.push({ id: String(entries.length), op, label: op.type, at: 0, summary: r.preview.summary, warnings: [] });
  }

  it("lists resolved and remaining problems", () => {
    const report = validateDatasets(original, cleaned, [], buildNameMap(entries, states, entries.length));
    const resolved = report.resolved.map((r) => r.kind);
    expect(resolved).toEqual(expect.arrayContaining(["duplicate_rows", "empty_rows", "empty_columns", "whitespace"]));
    expect(report.after.rows).toBe(2);
    expect(report.before.rows).toBe(4);
    expect(report.after.problems).toBeLessThan(report.before.problems);
  });

  it("does not call a renamed column a new problem", () => {
    const src = t(["city"], [["a"], [""]]);
    const op: Operation = { type: "rename_column", column: 0, name: "town" };
    const after = applyOperation(src, op).table;
    const e: HistoryEntry = { id: "1", op, label: "rename", at: 0, summary: applyOperation(src, op).preview.summary, warnings: [] };
    const report = validateDatasets(src, after, [], buildNameMap([e], [src, after], 1));
    expect(report.introduced).toHaveLength(0);
    expect(report.remaining.map((r) => r.before.kind)).toContain("missing_values");
  });
});

describe("recipe", () => {
  const columns = ["a", "b", "c"];
  it("round trips every operation through column names", () => {
    const ops: Operation[] = [
      { type: "trim", columns: [0, 2] },
      { type: "convert_type", column: 1, to: "integer" },
      { type: "dedupe_rows", columns: null },
      { type: "dedupe_rows", columns: [1] },
      { type: "rename_column", column: 2, name: "z" },
      { type: "remove_empty_rows" },
    ];
    for (const op of ops) expect(fromNamed(toNamed(op, columns), columns)).toEqual(op);
  });
  it("only includes applied steps and uses names", () => {
    const base = t(columns, [["1", "2", "3"]]);
    const op: Operation = { type: "sort_rows", column: 1, dir: "asc" };
    const e = (o: Operation): HistoryEntry => ({ id: "x", op: o, label: o.type, at: 0, summary: applyOperation(base, o).preview.summary, warnings: [] });
    const recipe = buildRecipe("f.csv", undefined, [e(op), e({ type: "remove_empty_rows" })], [base, base, base], 1, []);
    expect(recipe.steps).toHaveLength(1);
    expect(recipe.steps[0].operation).toMatchObject({ type: "sort_rows", column: "b" });
    expect(recipe.source.columns).toEqual(columns);
  });
});
