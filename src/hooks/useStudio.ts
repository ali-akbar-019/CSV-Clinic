import { useCallback, useEffect, useRef, useState } from "react";
import type { Issue } from "../engine/issues";
import { StudioEngine } from "../engine/studio";
import type { Table } from "../engine/types";

export type StudioLoad =
  | { status: "loading"; done: number; total: number; label: string }
  | { status: "ready"; issues: Issue[] }
  | { status: "cancelled" }
  | { status: "error"; message: string };

const issueCache = new WeakMap<Table, Issue[]>();

/** One worker per mount. It follows whichever table is current. */
export function useStudio(table: Table | undefined) {
  const [load, setLoad] = useState<StudioLoad>({ status: "loading", done: 0, total: 1, label: "Starting" });
  const [engine, setEngine] = useState<StudioEngine | null>(null);
  const [settled, setSettled] = useState(false);
  const [readyFor, setReadyFor] = useState<Table | null>(null);
  const loadingFor = useRef<Table | null>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    let alive = true;
    const eng = new StudioEngine({
      onProgress: (done, total, label) => alive && setLoad({ status: "loading", done, total, label }),
      onIssues: (issues) => {
        if (!alive) return;
        setLoad({ status: "ready", issues });
        setReadyFor(loadingFor.current);
        setSettled(true);
      },
      onError: (message) => alive && setLoad({ status: "error", message }),
    });
    setEngine(eng);
    return () => {
      alive = false;
      eng.dispose();
      setEngine(null);
    };
  }, [run]);

  useEffect(() => {
    if (!table || !engine) return;
    const cached = issueCache.get(table);
    loadingFor.current = table;
    if (cached) {
      setLoad({ status: "ready", issues: cached });
      setReadyFor(table);
      setSettled(true);
      engine.load(table, false);
      return;
    }
    setLoad({ status: "loading", done: 0, total: (table.columns.length + 1) * 2, label: "Starting" });
    engine.load(table, true);
  }, [table, engine]);

  // Remember problems found for a table so undo and redo can reuse them.
  useEffect(() => {
    if (table && load.status === "ready") issueCache.set(table, load.issues);
  }, [table, load]);

  const cancel = useCallback(() => {
    engine?.dispose();
    setLoad({ status: "cancelled" });
  }, [engine]);
  const retry = useCallback(() => {
    setSettled(false);
    setRun((n) => n + 1);
  }, []);
  return { load, engine, settled, readyFor, cancel, retry };
}
