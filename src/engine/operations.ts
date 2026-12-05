import { compareValues } from "./compare";
import type { Table } from "./types";
import { classifyValue, parseDateValue, parseNumber, type SlashOrder } from "./values";

export type CaseMode = "lower" | "upper" | "title";
export type TargetType = "integer" | "decimal" | "boolean";
export type DateOutput = "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";
export type FilterCondition = "equals" | "not_equals" | "contains" | "not_contains" | "is_empty" | "not_empty";

/** Columns are referenced by position in the table the operation runs on. */
export type Operation =
  | { type: "trim"; columns: number[] }
  | { type: "case"; columns: number[]; mode: CaseMode }
  | { type: "dedupe_rows"; columns: number[] | null }
  | { type: "remove_empty_rows" }
  | { type: "remove_empty_columns" }
  | { type: "replace_missing"; columns: number[]; value: string }
  | { type: "convert_type"; column: number; to: TargetType }
  | { type: "normalize_dates"; column: number; output: DateOutput; slashOrder: SlashOrder }
  | { type: "rename_column"; column: number; name: string }
  | { type: "standardize_categories"; column: number; mapping: Record<string, string> }
  | { type: "filter_rows"; column: number; condition: FilterCondition; value: string }
  | { type: "sort_rows"; column: number; dir: "asc" | "desc" };

export type OperationType = Operation["type"];

export const OPERATION_TYPES: OperationType[] = [
  "trim", "case", "dedupe_rows", "remove_empty_rows", "remove_empty_columns", "replace_missing",
  "convert_type", "normalize_dates", "rename_column", "standardize_categories", "filter_rows", "sort_rows",
];

export const OPERATION_LABELS: Record<OperationType, string> = {
  trim: "Remove leading and trailing whitespace",
  case: "Normalize capitalization",
  dedupe_rows: "Remove duplicate rows",
  remove_empty_rows: "Remove empty rows",
  remove_empty_columns: "Remove empty columns",
  replace_missing: "Replace missing values",
  convert_type: "Convert column data type",
  normalize_dates: "Normalize date formats",
  rename_column: "Rename column",
  standardize_categories: "Standardize category values",
  filter_rows: "Filter records",
  sort_rows: "Sort records",
};

export function defaultOperation(type: OperationType, column = 0): Operation {
  switch (type) {
    case "trim": return { type, columns: [column] };
    case "case": return { type, columns: [column], mode: "title" };
    case "dedupe_rows": return { type, columns: null };
    case "remove_empty_rows": return { type };
    case "remove_empty_columns": return { type };
    case "replace_missing": return { type, columns: [column], value: "" };
    case "convert_type": return { type, column, to: "decimal" };
    case "normalize_dates": return { type, column, output: "YYYY-MM-DD", slashOrder: "mdy" };
    case "rename_column": return { type, column, name: "" };
    case "standardize_categories": return { type, column, mapping: {} };
    case "filter_rows": return { type, column, condition: "not_empty", value: "" };
    case "sort_rows": return { type, column, dir: "asc" };
  }
}

export function describeOperation(op: Operation, columns: string[]): string {
  const name = (c: number) => columns[c] ?? `column ${c + 1}`;
  const list = (cs: number[]) => (cs.length > 3 ? `${cs.length} columns` : cs.map(name).join(", "));
  switch (op.type) {
    case "trim": return `Trim whitespace in ${list(op.columns)}`;
    case "case": return `Change ${list(op.columns)} to ${op.mode} case`;
    case "dedupe_rows": return op.columns ? `Remove duplicate rows by ${list(op.columns)}` : "Remove duplicate rows";
    case "remove_empty_rows": return "Remove empty rows";
    case "remove_empty_columns": return "Remove empty columns";
    case "replace_missing": return `Replace missing values in ${list(op.columns)}`;
    case "convert_type": return `Convert ${name(op.column)} to ${op.to}`;
    case "normalize_dates": return `Normalize dates in ${name(op.column)}`;
    case "rename_column": return `Rename ${name(op.column)} to ${op.name}`;
    case "standardize_categories": return `Standardize values in ${name(op.column)}`;
    case "filter_rows": return `Filter records by ${name(op.column)}`;
    case "sort_rows": return `Sort by ${name(op.column)} ${op.dir === "asc" ? "ascending" : "descending"}`;
  }
}

export type PreviewKind = "cells" | "rows_removed" | "columns_removed" | "order" | "headers";

export interface RowSample {
  row: number;
  values: string[];
}

export interface PreviewData {
  kind: PreviewKind;
  summary: { cellsChanged: number; rowsAffected: number; rowsRemoved: number; columnsRemoved: number; headersChanged: number };
  cellChanges: { row: number; col: number; before: string; after: string }[];
  changedColumns: number[];
  removedRows: RowSample[];
  removedColumns: string[];
  orderBefore: RowSample[];
  orderAfter: RowSample[];
  headerChanges: { from: string; to: string }[];
  warnings: string[];
  /** True when the lists above show only the first part of the changes. */
  truncated: boolean;
}

export interface ApplyResult {
  table: Table;
  preview: PreviewData;
}

const CAP_CELLS = 100;
const CAP_ROWS = 50;
const ORDER_ROWS = 10;

function newPreview(kind: PreviewKind): PreviewData {
  return {
    kind,
    summary: { cellsChanged: 0, rowsAffected: 0, rowsRemoved: 0, columnsRemoved: 0, headersChanged: 0 },
    cellChanges: [], changedColumns: [], removedRows: [], removedColumns: [],
    orderBefore: [], orderAfter: [], headerChanges: [], warnings: [], truncated: false,
  };
}

const isBlank = (v: string) => v.trim() === "";

function mapColumns(
  table: Table,
  cols: number[],
  fn: (value: string, col: number) => string,
  warnings: () => string[] = () => [],
): ApplyResult {
  const p = newPreview("cells");
  const changed = new Set<number>();
  const valid = [...new Set(cols)].filter((c) => c >= 0 && c < table.columns.length);
  const rows = table.rows.map((row, r) => {
    let out: string[] | null = null;
    for (const c of valid) {
      const before = row[c];
      const after = fn(before, c);
      if (after === before) continue;
      out ??= row.slice();
      out[c] = after;
      p.summary.cellsChanged++;
      changed.add(c);
      if (p.cellChanges.length < CAP_CELLS) p.cellChanges.push({ row: r, col: c, before, after });
      else p.truncated = true;
    }
    if (out) {
      p.summary.rowsAffected++;
      return out;
    }
    return row;
  });
  p.changedColumns = [...changed].sort((a, b) => a - b);
  p.warnings.push(...warnings());
  return { table: { ...table, rows }, preview: p };
}

function keepRows(table: Table, keep: (row: string[], index: number) => boolean): ApplyResult {
  const p = newPreview("rows_removed");
  const rows: string[][] = [];
  table.rows.forEach((row, r) => {
    if (keep(row, r)) rows.push(row);
    else {
      p.summary.rowsRemoved++;
      if (p.removedRows.length < CAP_ROWS) p.removedRows.push({ row: r, values: row });
      else p.truncated = true;
    }
  });
  p.summary.rowsAffected = p.summary.rowsRemoved;
  return { table: { ...table, rows }, preview: p };
}

function titleCase(v: string): string {
  return v.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

function convertNumber(v: string, integerOnly: boolean): string | null {
  const t = v.trim();
  if (t === "") return v;
  const cls = classifyValue(t);
  if (cls !== "integer" && cls !== "decimal" && cls !== "formatted_number") return null;
  if (t.endsWith("%")) return null;
  if (/^[-+]?0\d/.test(t)) return null; // leading zeros usually mean a code, not a number
  const n = parseNumber(t);
  if (!Number.isFinite(n) || (integerOnly && !Number.isInteger(n))) return null;
  return String(n);
}

function formatDate(time: number, output: DateOutput): string {
  const d = new Date(time);
  const y = String(d.getUTCFullYear()).padStart(4, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  if (output === "DD/MM/YYYY") return `${day}/${m}/${y}`;
  if (output === "MM/DD/YYYY") return `${m}/${day}/${y}`;
  return `${y}-${m}-${day}`;
}

function matches(value: string, condition: FilterCondition, target: string): boolean {
  const v = value.trim().toLowerCase();
  const t = target.trim().toLowerCase();
  switch (condition) {
    case "equals": return v === t;
    case "not_equals": return v !== t;
    case "contains": return v.includes(t);
    case "not_contains": return !v.includes(t);
    case "is_empty": return v === "";
    case "not_empty": return v !== "";
  }
}

/** Pure and deterministic: the same table and operation always give the same result. */
export function applyOperation(table: Table, op: Operation): ApplyResult {
  const width = table.columns.length;
  const badColumn = (c: number) => !Number.isInteger(c) || c < 0 || c >= width;

  switch (op.type) {
    case "trim":
      return mapColumns(table, op.columns, (v) => v.trim());

    case "case":
      return mapColumns(table, op.columns, (v) =>
        op.mode === "lower" ? v.toLowerCase() : op.mode === "upper" ? v.toUpperCase() : titleCase(v));

    case "dedupe_rows": {
      const cols = op.columns && op.columns.length > 0 ? op.columns.filter((c) => !badColumn(c)) : null;
      const seen = new Set<string>();
      return keepRows(table, (row) => {
        const key = (cols ?? row.map((_, i) => i)).map((c) => row[c]);
        if (key.every(isBlank)) return true; // missing is not a duplicate
        const k = key.join("\u0001");
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }

    case "remove_empty_rows":
      return keepRows(table, (row) => !row.every(isBlank));

    case "remove_empty_columns": {
      const p = newPreview("columns_removed");
      const keep: number[] = [];
      for (let c = 0; c < width; c++) {
        if (table.rows.every((r) => isBlank(r[c]))) p.removedColumns.push(table.columns[c]);
        else keep.push(c);
      }
      p.summary.columnsRemoved = p.removedColumns.length;
      return {
        table: { ...table, columns: keep.map((c) => table.columns[c]), rows: p.removedColumns.length ? table.rows.map((r) => keep.map((c) => r[c])) : table.rows },
        preview: p,
      };
    }

    case "replace_missing":
      return mapColumns(table, op.columns, (v) => (isBlank(v) ? op.value : v));

    case "convert_type": {
      if (badColumn(op.column)) throw new Error("Choose a column to convert.");
      let skipped = 0;
      return mapColumns(table, [op.column], (v) => {
        if (isBlank(v)) return v;
        if (op.to === "boolean") {
          const t = v.trim().toLowerCase();
          if (t === "true" || t === "yes" || t === "1") return "true";
          if (t === "false" || t === "no" || t === "0") return "false";
          skipped++;
          return v;
        }
        const out = convertNumber(v, op.to === "integer");
        if (out === null) {
          skipped++;
          return v;
        }
        return out;
      }, () => (skipped > 0 ? [`${skipped.toLocaleString()} values could not be converted and will stay as they are.`] : []));
    }

    case "normalize_dates": {
      if (badColumn(op.column)) throw new Error("Choose a column with dates.");
      let skipped = 0;
      return mapColumns(table, [op.column], (v) => {
        if (isBlank(v)) return v;
        const parsed = parseDateValue(v, op.slashOrder);
        if (!parsed) {
          skipped++;
          return v;
        }
        return formatDate(parsed.time, op.output);
      }, () => (skipped > 0 ? [`${skipped.toLocaleString()} values are not recognized dates and will stay as they are.`] : []));
    }

    case "rename_column": {
      const p = newPreview("headers");
      if (badColumn(op.column)) throw new Error("Choose a column to rename.");
      const name = op.name.trim();
      const from = table.columns[op.column];
      if (name === "") {
        p.warnings.push("Enter a new name.");
        return { table, preview: p };
      }
      if (name === from) return { table, preview: p };
      if (table.columns.some((c, i) => i !== op.column && c === name)) p.warnings.push("Another column already has this name.");
      p.summary.headersChanged = 1;
      p.headerChanges.push({ from, to: name });
      return { table: { ...table, columns: table.columns.map((c, i) => (i === op.column ? name : c)) }, preview: p };
    }

    case "standardize_categories":
      return mapColumns(table, [op.column], (v) => {
        const to = Object.prototype.hasOwnProperty.call(op.mapping, v) ? op.mapping[v] : v;
        return to;
      });

    case "filter_rows": {
      if (badColumn(op.column)) throw new Error("Choose a column to filter.");
      const needsValue = op.condition !== "is_empty" && op.condition !== "not_empty";
      if (needsValue && op.value.trim() === "") {
        const p = newPreview("rows_removed");
        p.warnings.push("Enter a value to compare with.");
        return { table, preview: p };
      }
      const result = keepRows(table, (row) => matches(row[op.column], op.condition, op.value));
      result.preview.warnings.push("This keeps only the rows that match. Other rows are removed from the cleaned data.");
      return result;
    }

    case "sort_rows": {
      if (badColumn(op.column)) throw new Error("Choose a column to sort by.");
      const p = newPreview("order");
      const sign = op.dir === "asc" ? 1 : -1;
      const idx = table.rows.map((_, i) => i);
      idx.sort((a, b) => {
        const x = table.rows[a][op.column];
        const y = table.rows[b][op.column];
        if (isBlank(x) || isBlank(y)) return compareValues(x, y) || a - b;
        return sign * compareValues(x, y) || a - b;
      });
      idx.forEach((orig, pos) => {
        if (orig !== pos) p.summary.rowsAffected++;
      });
      p.orderBefore = table.rows.slice(0, ORDER_ROWS).map((values, row) => ({ row, values }));
      p.orderAfter = idx.slice(0, ORDER_ROWS).map((row) => ({ row, values: table.rows[row] }));
      return { table: { ...table, rows: idx.map((i) => table.rows[i]) }, preview: p };
    }
  }
}

export function hasChanges(p: PreviewData): boolean {
  const s = p.summary;
  return s.cellsChanged + s.rowsAffected + s.rowsRemoved + s.columnsRemoved + s.headersChanged > 0;
}
