import { replayOperations, ReplayError, type ReplayResult } from "./history";
import { detectIssues, type Issue } from "./issues";
import { applyOperation, type Operation, type PreviewData } from "./operations";
import { profileDataset } from "./profile";
import { validateDatasets, type ColumnRule, type ValidationReport } from "./validation";
import type { Table } from "./types";

export type StudioRequest =
  | { type: "load"; table: Table; detect: boolean; epoch: number }
  | { type: "detect"; epoch: number }
  | { type: "preview"; id: number; op: Operation }
  | { type: "apply"; id: number; op: Operation }
  | { type: "replay"; id: number; ops: Operation[] }
  | { type: "validate"; id: number; original: Table; cleaned: Table; rules: ColumnRule[]; nameMap: [string, string][] };

export type StudioResponse =
  | { type: "progress"; epoch: number; done: number; total: number; label: string }
  | { type: "issues"; epoch: number; issues: Issue[] }
  | { type: "jobProgress"; id: number; done: number; total: number; label: string }
  | { type: "validated"; id: number; report: ValidationReport }
  | { type: "preview"; id: number; result: PreviewData }
  | { type: "applied"; id: number; table: Table; preview: PreviewData }
  | ({ type: "replayed"; id: number } & ReplayResult)
  | { type: "error"; id?: number; epoch?: number; message: string };

const ctx = self as unknown as {
  postMessage(m: StudioResponse): void;
  onmessage: ((e: MessageEvent<StudioRequest>) => void) | null;
};

let table: Table | null = null;

function detect(epoch: number) {
  if (!table) return;
  try {
    const steps = table.columns.length + 1;
    const total = steps * 2;
    const profile = profileDataset(table, (done, _t, label) =>
      ctx.postMessage({ type: "progress", epoch, done, total, label }));
    const issues = detectIssues(table, profile, (done, _t, label) =>
      ctx.postMessage({ type: "progress", epoch, done: steps + done, total, label: `Looking for problems: ${label}` }));
    ctx.postMessage({ type: "issues", epoch, issues });
  } catch (err) {
    ctx.postMessage({
      type: "error",
      epoch,
      message: err instanceof RangeError
        ? "Not enough memory to check this dataset. Close other apps or use a smaller file."
        : "Looking for problems failed. Try again.",
    });
  }
}

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === "load") {
    table = m.table;
    if (m.detect) detect(m.epoch);
    return;
  }
  if (m.type === "detect") {
    detect(m.epoch);
    return;
  }
  try {
    if (m.type === "validate") {
      const report = validateDatasets(m.original, m.cleaned, m.rules, m.nameMap, (done, total, label) =>
        ctx.postMessage({ type: "jobProgress", id: m.id, done, total, label }));
      ctx.postMessage({ type: "validated", id: m.id, report });
      return;
    }
    if (!table) throw new Error("The dataset is not loaded yet.");
    if (m.type === "preview") {
      ctx.postMessage({ type: "preview", id: m.id, result: applyOperation(table, m.op).preview });
    } else if (m.type === "apply") {
      const r = applyOperation(table, m.op);
      table = r.table;
      ctx.postMessage({ type: "applied", id: m.id, table: r.table, preview: r.preview });
    } else {
      ctx.postMessage({ type: "replayed", id: m.id, ...replayOperations(table, m.ops) });
    }
  } catch (err) {
    const message = err instanceof ReplayError
      ? err.message
      : err instanceof RangeError
        ? "Not enough memory for this operation."
        : err instanceof Error ? err.message : "The operation failed.";
    ctx.postMessage({ type: "error", id: m.id, message });
  }
};
