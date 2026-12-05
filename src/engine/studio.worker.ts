import { detectIssues, type Issue } from "./issues";
import { applyOperation, type Operation, type PreviewData } from "./operations";
import { profileDataset } from "./profile";
import type { Table } from "./types";

export type StudioRequest =
  | { type: "load"; table: Table; detect: boolean }
  | { type: "preview"; id: number; op: Operation };

export type StudioResponse =
  | { type: "progress"; done: number; total: number; label: string }
  | { type: "issues"; issues: Issue[] }
  | { type: "preview"; id: number; result: PreviewData }
  | { type: "error"; id?: number; message: string };

const ctx = self as unknown as {
  postMessage(m: StudioResponse): void;
  onmessage: ((e: MessageEvent<StudioRequest>) => void) | null;
};

let table: Table | null = null;

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === "load") {
    table = m.table;
    if (!m.detect) return;
    try {
      const steps = m.table.columns.length + 1;
      const total = steps * 2;
      const profile = profileDataset(m.table, (done, _t, label) =>
        ctx.postMessage({ type: "progress", done, total, label }));
      const issues = detectIssues(m.table, profile, (done, _t, label) =>
        ctx.postMessage({ type: "progress", done: steps + done, total, label: `Looking for problems: ${label}` }));
      ctx.postMessage({ type: "issues", issues });
    } catch (err) {
      ctx.postMessage({
        type: "error",
        message: err instanceof RangeError
          ? "Not enough memory to check this dataset. Close other apps or use a smaller file."
          : "Looking for problems failed. Try again.",
      });
    }
    return;
  }
  try {
    if (!table) throw new Error("The dataset is not loaded yet.");
    ctx.postMessage({ type: "preview", id: m.id, result: applyOperation(table, m.op).preview });
  } catch (err) {
    ctx.postMessage({ type: "error", id: m.id, message: err instanceof Error ? err.message : "The preview failed." });
  }
};
