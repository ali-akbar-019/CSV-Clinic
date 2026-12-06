import type { HistoryEntry } from "./history";
import type { Operation } from "./operations";
import type { ColumnRule } from "./validation";
import type { ImportOptions, Table } from "./types";

export const APP_NAME = "CSV Clinic";
export const APP_VERSION = "0.1.0";

export type NamedOperation = Record<string, unknown>;

/** Replaces column positions with column names so a recipe can be read and reused. */
export function toNamed(op: Operation, columns: string[]): NamedOperation {
  const out: NamedOperation = { ...op };
  if ("column" in op) out.column = columns[op.column];
  if ("columns" in op && Array.isArray(op.columns)) out.columns = op.columns.map((c) => columns[c]);
  return out;
}

export function fromNamed(named: NamedOperation, columns: string[]): Operation {
  const find = (name: unknown): number => {
    const i = columns.indexOf(String(name));
    if (i < 0) throw new Error(`Column not found: ${String(name)}`);
    return i;
  };
  const out: NamedOperation = { ...named };
  if ("column" in named) out.column = find(named.column);
  if (Array.isArray(named.columns)) out.columns = named.columns.map(find);
  return out as unknown as Operation;
}

export interface RecipeSource {
  name: string;
  hasHeader: boolean;
  delimiter: string;
  encoding: string;
  columns: string[];
}

export interface Recipe {
  format: "csv-clinic-recipe";
  version: 1;
  app: string;
  createdAt: string;
  source: RecipeSource;
  steps: { description: string; operation: NamedOperation }[];
  rules: ColumnRule[];
}

const DEFAULT_SOURCE: ImportOptions = { encoding: "utf-8", delimiter: ",", hasHeader: true };

/** Only steps that are currently applied go into the recipe. */
export function buildRecipe(
  datasetName: string,
  source: ImportOptions | undefined,
  entries: HistoryEntry[],
  states: Table[],
  pointer: number,
  rules: ColumnRule[],
): Recipe {
  const s = source ?? DEFAULT_SOURCE;
  return {
    format: "csv-clinic-recipe",
    version: 1,
    app: `${APP_NAME} ${APP_VERSION}`,
    createdAt: new Date().toISOString(),
    source: { name: datasetName, hasHeader: s.hasHeader, delimiter: s.delimiter, encoding: s.encoding, columns: states[0].columns },
    steps: entries.slice(0, pointer).map((e, i) => ({ description: e.label, operation: toNamed(e.op, states[i].columns) })),
    rules,
  };
}

/** The full log, including undone steps, with timestamps and what each step changed. */
export function buildHistoryLog(
  datasetName: string,
  entries: HistoryEntry[],
  states: Table[],
  pointer: number,
) {
  return {
    format: "csv-clinic-history",
    version: 1,
    app: `${APP_NAME} ${APP_VERSION}`,
    exportedAt: new Date().toISOString(),
    source: datasetName,
    currentStep: pointer,
    steps: entries.map((e, i) => ({
      step: i + 1,
      applied: i < pointer,
      at: new Date(e.at).toISOString(),
      description: e.label,
      operation: toNamed(e.op, states[i].columns),
      changes: e.summary,
      warnings: e.warnings,
    })),
  };
}

/** Links each original column name to its name after the applied steps. Removed columns are left out. */
export function buildNameMap(entries: HistoryEntry[], states: Table[], pointer: number): [string, string][] {
  const items = states[0].columns.map((c) => ({ orig: c, now: c }));
  let live = items.slice();
  for (let i = 0; i < pointer; i++) {
    const op = entries[i].op;
    if (op.type === "rename_column") {
      const from = states[i].columns[op.column];
      const to = op.name.trim();
      const hit = live.find((x) => x.now === from);
      if (hit && to) hit.now = to;
    } else if (op.type === "remove_empty_columns") {
      const kept = new Set(states[i + 1].columns);
      live = live.filter((x) => kept.has(x.now));
    }
  }
  return live.map((x) => [x.orig, x.now]);
}
