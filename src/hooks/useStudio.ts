import { useCallback, useEffect, useState } from "react";
import type { Issue } from "../engine/issues";
import { StudioEngine } from "../engine/studio";
import type { Table } from "../engine/types";

export type StudioLoad =
  | { status: "loading"; done: number; total: number; label: string }
  | { status: "ready"; issues: Issue[] }
  | { status: "cancelled" }
  | { status: "error"; message: string };

const issueCache = new WeakMap<Table, Issue[]>();

export function useStudio(table: Table | undefined) {
  const [load, setLoad] = useState<StudioLoad>({ status: "loading", done: 0, total: 1, label: "Starting" });
  const [engine, setEngine] = useState<StudioEngine | null>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!table) return;
    const cached = issueCache.get(table);
    let alive = true;
    setLoad(
      cached
        ? { status: "ready", issues: cached }
        : { status: "loading", done: 0, total: (table.columns.length + 1) * 2, label: "Starting" },
    );
    const eng = new StudioEngine(table, !cached, {
      onProgress: (done, total, label) => alive && setLoad({ status: "loading", done, total, label }),
      onIssues: (issues) => {
        issueCache.set(table, issues);
        if (alive) setLoad({ status: "ready", issues });
      },
      onError: (message) => alive && setLoad({ status: "error", message }),
    });
    setEngine(eng);
    return () => {
      alive = false;
      eng.dispose();
      setEngine(null);
    };
  }, [table, run]);

  const cancel = useCallback(() => {
    engine?.dispose();
    setLoad({ status: "cancelled" });
  }, [engine]);
  const retry = useCallback(() => setRun((n) => n + 1), []);
  return { load, engine, cancel, retry };
}
