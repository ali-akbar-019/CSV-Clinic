import type { Table } from "./types";
import { classifyValue, formatDay, inferSlashOrder, parseDateValue, parseNumber, type ValueClass } from "./values";

export type ColumnType =
  | "integer"
  | "decimal"
  | "formatted_number"
  | "boolean"
  | "date"
  | "text"
  | "mixed"
  | "empty";

export interface Histogram {
  counts: number[];
  low: string;
  high: string;
}

export interface ColumnProfile {
  name: string;
  index: number;
  type: ColumnType;
  nonEmpty: number;
  missing: number;
  unique: number;
  /** Distinct values that appear more than once. */
  repeatedValues: number;
  /** Cells that repeat a value from an earlier row. */
  duplicateCells: number;
  /** Cells with spaces at the start or end. */
  paddedCells: number;
  typeCounts: Partial<Record<ValueClass, number>>;
  topValues: { value: string; count: number }[];
  numeric?: { min: number; max: number; mean: number; median: number };
  dates?: { min: string; max: string; formats: Record<string, number> };
  histogram?: Histogram;
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  totalCells: number;
  missingCells: number;
  duplicateRows: number;
  emptyRows: number;
  emptyColumns: number;
  columns: ColumnProfile[];
}

export type StepCallback = (done: number, total: number, label: string) => void;

const NUMERIC_TYPES = new Set<ColumnType>(["integer", "decimal", "formatted_number"]);

function decideType(counts: Partial<Record<ValueClass, number>>, nonEmpty: number): ColumnType {
  if (nonEmpty === 0) return "empty";
  const present = (Object.keys(counts) as ValueClass[]).filter((k) => (counts[k] ?? 0) > 0);
  if (present.length === 1) return present[0];
  const numberLike = present.every((k) => k === "integer" || k === "decimal" || k === "formatted_number");
  if (numberLike) return present.includes("formatted_number") ? "formatted_number" : "decimal";
  return "mixed";
}

function bin(values: number[], min: number, max: number, wholeNumbers: boolean): number[] {
  const bins = wholeNumbers ? Math.max(1, Math.min(10, max - min + 1)) : 10;
  const counts = new Array<number>(min === max ? 1 : bins).fill(0);
  if (min === max) {
    counts[0] = values.length;
    return counts;
  }
  const size = (max - min) / counts.length;
  for (const v of values) counts[Math.min(counts.length - 1, Math.floor((v - min) / size))]++;
  return counts;
}

function median(sorted: number[]): number {
  const n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

export function profileColumn(table: Table, c: number): ColumnProfile {
  const { rows, columns } = table;
  const freq = new Map<string, number>();
  const typeCounts: Partial<Record<ValueClass, number>> = {};
  let nonEmpty = 0;
  let duplicateCells = 0;
  let paddedCells = 0;

  for (let r = 0; r < rows.length; r++) {
    const raw = rows[r][c];
    const v = raw.trim();
    if (v === "") continue;
    nonEmpty++;
    if (raw !== v) paddedCells++;
    const seen = freq.get(raw);
    if (seen === undefined) freq.set(raw, 1);
    else {
      freq.set(raw, seen + 1);
      duplicateCells++;
    }
    const cls = classifyValue(v);
    typeCounts[cls] = (typeCounts[cls] ?? 0) + 1;
  }

  const type = decideType(typeCounts, nonEmpty);
  let repeatedValues = 0;
  for (const n of freq.values()) if (n > 1) repeatedValues++;

  const topValues = [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([value, count]) => ({ value, count }));

  const profile: ColumnProfile = {
    name: columns[c],
    index: c,
    type,
    nonEmpty,
    missing: rows.length - nonEmpty,
    unique: freq.size,
    repeatedValues,
    duplicateCells,
    paddedCells,
    typeCounts,
    topValues,
  };

  if (NUMERIC_TYPES.has(type)) {
    const nums: number[] = [];
    for (const raw of freq.keys()) {
      const n = parseNumber(raw);
      const count = freq.get(raw) ?? 1;
      for (let i = 0; i < count; i++) nums.push(n);
    }
    nums.sort((a, b) => a - b);
    const min = nums[0];
    const max = nums[nums.length - 1];
    profile.numeric = { min, max, mean: nums.reduce((s, n) => s + n, 0) / nums.length, median: median(nums) };
    profile.histogram = {
      counts: bin(nums, min, max, type === "integer"),
      low: String(min),
      high: String(max),
    };
  } else if (type === "date") {
    const order = inferSlashOrder(freq.keys());
    const formats: Record<string, number> = {};
    const times: number[] = [];
    for (const [raw, count] of freq) {
      const parsed = parseDateValue(raw, order);
      if (!parsed) continue;
      formats[parsed.format] = (formats[parsed.format] ?? 0) + count;
      for (let i = 0; i < count; i++) times.push(parsed.time);
    }
    times.sort((a, b) => a - b);
    if (times.length > 0) {
      const min = times[0];
      const max = times[times.length - 1];
      profile.dates = { min: formatDay(min), max: formatDay(max), formats };
      profile.histogram = { counts: bin(times, min, max, false), low: formatDay(min), high: formatDay(max) };
    }
  }
  return profile;
}

export function profileDataset(table: Table, onStep?: StepCallback): DatasetProfile {
  const { rows, columns } = table;
  const total = columns.length + 1;

  onStep?.(0, total, "Checking rows");
  const seen = new Set<string>();
  let duplicateRows = 0;
  let emptyRows = 0;
  for (const row of rows) {
    if (row.every((v) => v.trim() === "")) {
      emptyRows++;
      continue;
    }
    const key = row.join("\u0001");
    if (seen.has(key)) duplicateRows++;
    else seen.add(key);
  }

  const profiles: ColumnProfile[] = [];
  for (let c = 0; c < columns.length; c++) {
    onStep?.(c + 1, total, columns[c]);
    profiles.push(profileColumn(table, c));
  }
  onStep?.(total, total, "Done");

  return {
    rowCount: rows.length,
    columnCount: columns.length,
    totalCells: rows.length * columns.length,
    missingCells: profiles.reduce((s, p) => s + p.missing, 0),
    duplicateRows,
    emptyRows,
    emptyColumns: profiles.filter((p) => p.type === "empty").length,
    columns: profiles,
  };
}
