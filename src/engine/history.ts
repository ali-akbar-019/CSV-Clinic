import { applyOperation, type Operation, type PreviewData } from "./operations";
import type { Table } from "./types";

export interface HistoryEntry {
  id: string;
  op: Operation;
  label: string;
  at: number;
  summary: PreviewData["summary"];
  warnings: string[];
}

let counter = 0;
export function newEntryId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}`;
}

/** Operations that point at columns by position. */
export function referencesColumns(op: Operation): boolean {
  if (op.type === "remove_empty_rows" || op.type === "remove_empty_columns") return false;
  if (op.type === "dedupe_rows") return op.columns !== null;
  return true;
}

/** Returns why a step cannot be removed, or null when it can. */
export function removalBlockReason(entries: HistoryEntry[], index: number): string | null {
  const e = entries[index];
  if (!e) return "This step does not exist.";
  if (
    e.op.type === "remove_empty_columns" &&
    e.summary.columnsRemoved > 0 &&
    entries.slice(index + 1).some((x) => referencesColumns(x.op))
  ) {
    return "Later steps refer to columns by position, and this step changed which columns exist.";
  }
  return null;
}

export class ReplayError extends Error {
  constructor(public step: number, message: string) {
    super(message);
  }
}

export interface ReplayResult {
  tables: Table[];
  summaries: PreviewData["summary"][];
  warnings: string[][];
}

/** Runs operations in order from a base table. Stops at the first one that cannot run. */
export function replayOperations(base: Table, ops: Operation[]): ReplayResult {
  const tables: Table[] = [];
  const summaries: PreviewData["summary"][] = [];
  const warnings: string[][] = [];
  let current = base;
  ops.forEach((op, i) => {
    try {
      const r = applyOperation(current, op);
      current = r.table;
      tables.push(r.table);
      summaries.push(r.preview.summary);
      warnings.push(r.preview.warnings);
    } catch {
      throw new ReplayError(i, `Step ${i + 1} cannot run without the removed step.`);
    }
  });
  return { tables, summaries, warnings };
}
