import type { Issue } from "./issues";
import type { Operation, PreviewData } from "./operations";
import type { StudioResponse } from "./studio.worker";
import type { Table } from "./types";

export class PreviewCancelled extends Error {
  constructor() {
    super("Preview cancelled.");
  }
}

export interface PreviewJob {
  promise: Promise<PreviewData>;
  cancel: () => void;
}

interface Handlers {
  onProgress: (done: number, total: number, label: string) => void;
  onIssues: (issues: Issue[]) => void;
  onError: (message: string) => void;
}

interface Pending {
  resolve: (d: PreviewData) => void;
  reject: (e: Error) => void;
}

/** Owns the background worker that finds problems and builds previews. */
export class StudioEngine {
  private worker: Worker;
  private pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(private table: Table, detect: boolean, private handlers: Handlers) {
    this.worker = this.spawn(detect);
  }

  private spawn(detect: boolean): Worker {
    const w = new Worker(new URL("./studio.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<StudioResponse>) => this.handle(e.data);
    w.onerror = () => {
      this.handlers.onError("The cleaning engine stopped unexpectedly. Try again.");
      this.rejectAll(new Error("The cleaning engine stopped unexpectedly."));
    };
    w.postMessage({ type: "load", table: this.table, detect });
    return w;
  }

  private handle(m: StudioResponse) {
    if (m.type === "progress") return this.handlers.onProgress(m.done, m.total, m.label);
    if (m.type === "issues") return this.handlers.onIssues(m.issues);
    if (m.type === "preview") {
      this.pending.get(m.id)?.resolve(m.result);
      this.pending.delete(m.id);
      return;
    }
    if (m.id === undefined) return this.handlers.onError(m.message);
    this.pending.get(m.id)?.reject(new Error(m.message));
    this.pending.delete(m.id);
  }

  private rejectAll(error: Error) {
    for (const p of this.pending.values()) p.reject(error);
    this.pending.clear();
  }

  preview(op: Operation): PreviewJob {
    const id = this.nextId++;
    const promise = new Promise<PreviewData>((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.worker.postMessage({ type: "preview", id, op });
    return {
      promise,
      cancel: () => {
        if (!this.pending.has(id)) return;
        // The only way to stop running work is to restart the worker, then reload the table.
        this.worker.terminate();
        this.rejectAll(new PreviewCancelled());
        this.worker = this.spawn(false);
      },
    };
  }

  dispose() {
    this.worker.terminate();
    this.rejectAll(new PreviewCancelled());
  }
}
