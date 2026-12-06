import { encodeCsv, ExportError, type CsvExportOptions } from "./exportCsv";
import type { Table } from "./types";

export interface ExportRequest {
  table: Table;
  options: CsvExportOptions;
}
export type ExportResponse =
  | { type: "progress"; rows: number; total: number }
  | { type: "done"; bytes: Uint8Array }
  | { type: "error"; message: string };

const ctx = self as unknown as {
  postMessage(m: ExportResponse, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ExportRequest>) => void) | null;
};

ctx.onmessage = (e) => {
  try {
    const bytes = encodeCsv(e.data.table, e.data.options, (rows, total) => ctx.postMessage({ type: "progress", rows, total }));
    ctx.postMessage({ type: "done", bytes }, [bytes.buffer]);
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof ExportError
        ? err.message
        : err instanceof RangeError
          ? "Not enough memory to write this file. Close other apps or export fewer columns."
          : "The file could not be written. Try again.",
    });
  }
};
