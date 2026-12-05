import type { ImportErrorKind, ImportOptions, Table, WorkerResponse } from "./types";

export class ImportError extends Error {
  constructor(public kind: ImportErrorKind, message: string) {
    super(message);
  }
}

export interface ImportJob {
  promise: Promise<Table>;
  cancel: () => void;
}

/** Parses the file in a Web Worker so the interface stays responsive. */
export function startImport(
  file: File,
  options: ImportOptions,
  onProgress: (rows: number) => void,
): ImportJob {
  const worker = new Worker(new URL("./parse.worker.ts", import.meta.url), { type: "module" });
  let rejectJob: (e: ImportError) => void = () => {};

  const promise = new Promise<Table>((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data;
      if (msg.type === "progress") {
        onProgress(msg.rows);
        return;
      }
      worker.terminate();
      if (msg.type === "done") resolve(msg.table);
      else reject(new ImportError(msg.kind, msg.message));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new ImportError("parse", "The import stopped unexpectedly. Try again."));
    };
    worker.postMessage({ file, ...options });
  });

  return {
    promise,
    cancel: () => {
      worker.terminate();
      rejectJob(new ImportError("cancelled", "Import cancelled."));
    },
  };
}
