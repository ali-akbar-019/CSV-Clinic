import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface DatasetInfo {
  name: string;
  rowCount: number;
  columnCount: number;
  isDemo: boolean;
}

interface WorkspaceValue {
  dataset: DatasetInfo | null;
  setDataset: (d: DatasetInfo | null) => void;
}

const Ctx = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const value = useMemo(() => ({ dataset, setDataset }), [dataset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return v;
}
