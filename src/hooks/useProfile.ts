import { useCallback, useEffect, useRef, useState } from "react";
import type { DatasetProfile } from "../engine/profile";
import { ProfileError, startProfile, type ProfileJob } from "../engine/profiler";
import type { Table } from "../engine/types";

export type ProfileState =
  | { status: "loading"; done: number; total: number; label: string }
  | { status: "ready"; profile: DatasetProfile }
  | { status: "cancelled" }
  | { status: "error"; message: string };

// Keyed by the table object, so a profile is reused until the data changes.
const cache = new WeakMap<Table, DatasetProfile>();

export function useProfile(table: Table | undefined) {
  const [state, setState] = useState<ProfileState>({ status: "loading", done: 0, total: 1, label: "Starting" });
  const [run, setRun] = useState(0);
  const jobRef = useRef<ProfileJob | null>(null);

  useEffect(() => {
    if (!table) return;
    const cached = cache.get(table);
    if (cached) {
      setState({ status: "ready", profile: cached });
      return;
    }
    let alive = true;
    setState({ status: "loading", done: 0, total: table.columns.length + 1, label: "Starting" });
    const job = startProfile(table, (done, total, label) => {
      if (alive) setState({ status: "loading", done, total, label });
    });
    jobRef.current = job;
    job.promise
      .then((profile) => {
        cache.set(table, profile);
        if (alive) setState({ status: "ready", profile });
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ProfileError && err.cancelled) setState({ status: "cancelled" });
        else setState({ status: "error", message: err instanceof Error ? err.message : "Profiling failed." });
      });
    return () => {
      alive = false;
      job.cancel();
    };
  }, [table, run]);

  const cancel = useCallback(() => jobRef.current?.cancel(), []);
  const retry = useCallback(() => setRun((n) => n + 1), []);
  return { state, cancel, retry };
}
