import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { newEntryId, type HistoryEntry } from "../engine/history";
import type { Operation, PreviewData } from "../engine/operations";
import type { ImportOptions, Table } from "../engine/types";
import type { ColumnRule } from "../engine/validation";

export interface DatasetInfo {
  name: string;
  isDemo: boolean;
  /** How the file was read, so exported scripts can read it the same way. */
  source?: ImportOptions;
  /** The imported data. Never changed. Cleaning works on copies. */
  original: Table;
}

interface Cleaning {
  entries: HistoryEntry[];
  /** Number of entries that are currently applied. */
  pointer: number;
  /** states[i] is the data after the first i entries. states[0] is the original. */
  states: Table[];
}

export interface ToastAction {
  label: string;
  run: () => void;
}

interface WorkspaceValue {
  dataset: DatasetInfo | null;
  /** The data with all applied steps. Same as the original until something is applied. */
  current: Table | null;
  entries: HistoryEntry[];
  pointer: number;
  canUndo: boolean;
  canRedo: boolean;
  openDataset: (name: string, table: Table, isDemo?: boolean, source?: ImportOptions) => void;
  rules: ColumnRule[];
  setRules: (rules: ColumnRule[]) => void;
  states: Table[];
  closeDataset: () => void;
  commit: (op: Operation, label: string, preview: PreviewData, table: Table) => void;
  undo: () => string | null;
  redo: () => string | null;
  restoreTo: (pointer: number) => void;
  replaceHistory: (entries: HistoryEntry[], states: Table[], pointer: number) => void;
  startOver: () => void;
  toast: { message: string; action?: ToastAction } | null;
  notify: (message: string, action?: ToastAction) => void;
}

const Ctx = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [cleaning, setCleaning] = useState<Cleaning>({ entries: [], pointer: 0, states: [] });
  const [rules, setRules] = useState<ColumnRule[]>([]);
  const [toast, setToast] = useState<WorkspaceValue["toast"]>(null);
  const timer = useRef<number>();
  const latest = useRef(cleaning);
  latest.current = cleaning;

  const notify = useCallback((message: string, action?: ToastAction) => {
    setToast({ message, action });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 8000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const openDataset = useCallback((name: string, table: Table, isDemo = false, source?: ImportOptions) => {
    const original = Object.freeze(table) as Table;
    setDataset({ name, isDemo, source, original });
    setRules([]);
    setCleaning({ entries: [], pointer: 0, states: [original] });
  }, []);
  const closeDataset = useCallback(() => {
    setDataset(null);
    setCleaning({ entries: [], pointer: 0, states: [] });
  }, []);

  const commit = useCallback((op: Operation, label: string, preview: PreviewData, table: Table) => {
    setCleaning((c) => {
      const entry: HistoryEntry = {
        id: newEntryId(), op, label, at: Date.now(), summary: preview.summary, warnings: preview.warnings,
      };
      return {
        entries: [...c.entries.slice(0, c.pointer), entry],
        states: [...c.states.slice(0, c.pointer + 1), table],
        pointer: c.pointer + 1,
      };
    });
  }, []);

  const undo = useCallback(() => {
    const c = latest.current;
    if (c.pointer === 0) return null;
    const label = c.entries[c.pointer - 1].label;
    setCleaning({ ...c, pointer: c.pointer - 1 });
    return label;
  }, []);
  const redo = useCallback(() => {
    const c = latest.current;
    if (c.pointer >= c.entries.length) return null;
    const label = c.entries[c.pointer].label;
    setCleaning({ ...c, pointer: c.pointer + 1 });
    return label;
  }, []);
  const restoreTo = useCallback((pointer: number) => {
    setCleaning((c) => ({ ...c, pointer: Math.max(0, Math.min(pointer, c.entries.length)) }));
  }, []);
  const replaceHistory = useCallback((entries: HistoryEntry[], states: Table[], pointer: number) => {
    if (states.length !== entries.length + 1) throw new Error("History and data states do not match.");
    setCleaning({ entries, states, pointer: Math.max(0, Math.min(pointer, entries.length)) });
  }, []);
  const startOver = useCallback(() => {
    setCleaning((c) => ({ entries: [], pointer: 0, states: c.states.slice(0, 1) }));
  }, []);

  const value = useMemo<WorkspaceValue>(
    () => ({
      dataset,
      current: cleaning.states[cleaning.pointer] ?? null,
      entries: cleaning.entries,
      pointer: cleaning.pointer,
      canUndo: cleaning.pointer > 0,
      canRedo: cleaning.pointer < cleaning.entries.length,
      rules, setRules, states: cleaning.states,
      openDataset, closeDataset, commit, undo, redo, restoreTo, replaceHistory, startOver, toast, notify,
    }),
    [dataset, cleaning, openDataset, closeDataset, commit, undo, redo, restoreTo, replaceHistory, startOver, toast, notify],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return v;
}
