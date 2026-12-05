import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Table } from "../engine/types";

export interface DatasetInfo {
  name: string;
  rowCount: number;
  columnCount: number;
  isDemo: boolean;
  /** The imported data. Treated as immutable, cleaning works on copies. */
  original: Table;
}

interface WorkspaceValue {
  dataset: DatasetInfo | null;
  openDataset: (name: string, table: Table, isDemo?: boolean) => void;
  closeDataset: () => void;
  toast: string | null;
  notify: (message: string) => void;
}

const Ctx = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number>();

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const openDataset = useCallback((name: string, table: Table, isDemo = false) => {
    setDataset({
      name,
      rowCount: table.rows.length,
      columnCount: table.columns.length,
      isDemo,
      original: Object.freeze(table) as Table,
    });
  }, []);
  const closeDataset = useCallback(() => setDataset(null), []);

  const value = useMemo(
    () => ({ dataset, openDataset, closeDataset, toast, notify }),
    [dataset, openDataset, closeDataset, toast, notify],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return v;
}
