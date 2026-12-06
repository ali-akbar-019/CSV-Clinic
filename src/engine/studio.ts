import type { ReplayResult } from "./history";
import type { Issue } from "./issues";
import type { Operation, PreviewData } from "./operations";
import type { StudioRequest, StudioResponse } from "./studio.worker";
import type { ColumnRule, ValidationReport } from "./validation";
import type { Table } from "./types";

export class JobCancelled extends Error {
  constructor() {
    super("Cancelled.");
  }
}

export interface Job<T> {
  promise: Promise<T>;
  cancel: () => void;
}
export type PreviewJob = Job<PreviewData>;

export interface Handlers {
  onProgress: (done: number, total: number, label: string) => void;
  onIssues: (issues: Issue[]) => void;
  onError: (message: string) => void;
}

interface Pending {
  resolve: (v: never) => void;
  reject: (e: Error) => void;
}

/** Owns the background worker that finds problems, previews, applies and replays operations. */
export class StudioEngine {
  private worker: Worker;
  private pending = new Map<number, Pending>();
  private progress = new Map<number, (done: number, total: number, label: string) => void>();
  private nextId = 1;
  private epoch = 0;
  private table: Table | null = null;
  private detecting = false;

  constructor(private handlers: Handlers) {
    this.worker = this.spawn();
  }

  private spawn(): Worker {
    const w = new Worker(new URL("./studio.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<StudioResponse>) => this.handle(e.data);
    w.onerror = () => {
      this.handlers.onError("The cleaning engine stopped unexpectedly. Try again.");
      this.rejectAll(new Error("The cleaning engine stopped unexpectedly."));
    };
    if (this.table) w.postMessage({ type: "load", table: this.table, detect: this.detecting, epoch: this.epoch });
    return w;
  }

  /** Makes this table the one the worker works on. Pass detect to look for problems in it. */
  load(table: Table, detect: boolean) {
    this.epoch++;
    this.detecting = detect;
    if (table !== this.table) {
      this.table = table;
      this.worker.postMessage({ type: "load", table, detect, epoch: this.epoch } satisfies StudioRequest);
    } else if (detect) {
      this.worker.postMessage({ type: "detect", epoch: this.epoch } satisfies StudioRequest);
    }
  }

  private handle(m: StudioResponse) {
    switch (m.type) {
      case "progress":
        if (m.epoch === this.epoch) this.handlers.onProgress(m.done, m.total, m.label);
        return;
      case "issues":
        if (m.epoch !== this.epoch) return;
        this.detecting = false;
        this.handlers.onIssues(m.issues);
        return;
      case "error":
        if (m.id === undefined) {
          if (m.epoch === undefined || m.epoch === this.epoch) {
            this.detecting = false;
            this.handlers.onError(m.message);
          }
          return;
        }
        this.settle(m.id, (p) => p.reject(new Error(m.message)));
        return;
      case "jobProgress":
        this.progress.get(m.id)?.(m.done, m.total, m.label);
        return;
      case "validated":
        this.settle(m.id, (p) => p.resolve(m.report as never));
        return;
      case "preview":
        this.settle(m.id, (p) => p.resolve(m.result as never));
        return;
      case "applied":
        this.settle(m.id, (p) => p.resolve({ table: m.table, preview: m.preview } as never));
        return;
      case "replayed":
        this.settle(m.id, (p) => p.resolve({ tables: m.tables, summaries: m.summaries, warnings: m.warnings } as never));
    }
  }

  private settle(id: number, fn: (p: Pending) => void) {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    this.progress.delete(id);
    fn(p);
  }

  private rejectAll(error: Error) {
    for (const p of this.pending.values()) p.reject(error);
    this.pending.clear();
    this.progress.clear();
  }

  private send<T>(build: (id: number) => StudioRequest, onResult?: (r: T) => void): Job<T> {
    const id = this.nextId++;
    const raw = new Promise<T>((resolve, reject) => this.pending.set(id, { resolve: resolve as (v: never) => void, reject }));
    this.worker.postMessage(build(id));
    const promise = onResult ? raw.then((r) => (onResult(r), r)) : raw;
    return {
      promise,
      cancel: () => {
        if (!this.pending.has(id)) return;
        // Running work can only be stopped by restarting the worker, which reloads the last table.
        this.worker.terminate();
        this.rejectAll(new JobCancelled());
        this.worker = this.spawn();
      },
    };
  }

  preview(op: Operation): Job<PreviewData> {
    return this.send((id) => ({ type: "preview", id, op }));
  }

  /** Applies an operation. The worker keeps the result as its current table. */
  apply(op: Operation): Job<{ table: Table; preview: PreviewData }> {
    return this.send<{ table: Table; preview: PreviewData }>(
      (id) => ({ type: "apply", id, op }),
      (r) => { this.table = r.table; },
    );
  }

  /** Compares the original and cleaned data and checks the column rules. */
  validate(
    args: { original: Table; cleaned: Table; rules: ColumnRule[]; nameMap: [string, string][] },
    onProgress: (done: number, total: number, label: string) => void,
  ): Job<ValidationReport> {
    const job = this.send<ValidationReport>((id) => {
      this.progress.set(id, onProgress);
      return { type: "validate", id, ...args };
    });
    return job;
  }

  /** Runs operations in order from the loaded table without changing it. */
  replay(ops: Operation[]): Job<ReplayResult> {
    return this.send((id) => ({ type: "replay", id, ops }));
  }

  dispose() {
    this.worker.terminate();
    this.rejectAll(new JobCancelled());
  }
}
