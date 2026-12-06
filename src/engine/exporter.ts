import type { CsvExportOptions } from "./exportCsv";
import type { ExportResponse } from "./export.worker";
import { JobCancelled, type Job } from "./studio";
import type { Table } from "./types";

/** Writes the CSV in a worker. Progress counts rows really serialized. */
export function startCsvExport(
  table: Table,
  options: CsvExportOptions,
  onProgress: (rows: number, total: number) => void,
): Job<Uint8Array> {
  const worker = new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" });
  let rejectJob: (e: Error) => void = () => {};
  const promise = new Promise<Uint8Array>((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = (e: MessageEvent<ExportResponse>) => {
      const m = e.data;
      if (m.type === "progress") return onProgress(m.rows, m.total);
      worker.terminate();
      if (m.type === "done") resolve(m.bytes);
      else reject(new Error(m.message));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("The export stopped unexpectedly. Try again."));
    };
    worker.postMessage({ table, options });
  });
  return {
    promise,
    cancel: () => {
      worker.terminate();
      rejectJob(new JobCancelled());
    },
  };
}
