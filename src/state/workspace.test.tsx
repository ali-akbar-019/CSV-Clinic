// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { applyOperation, type Operation } from "../engine/operations";
import type { Table } from "../engine/types";
import { WorkspaceProvider, useWorkspace } from "./workspace";

const table: Table = {
  columns: ["a", "b"],
  rows: [[" x ", "1"], [" x ", "1"], ["y", "2"]],
  malformedRows: 0,
  unterminatedQuote: false,
};
const wrapper = ({ children }: { children: ReactNode }) => <WorkspaceProvider>{children}</WorkspaceProvider>;

function setup() {
  const hook = renderHook(() => useWorkspace(), { wrapper });
  act(() => hook.result.current.openDataset("file.csv", table));
  const apply = (op: Operation, label: string) => {
    const base = hook.result.current.current as Table;
    const r = applyOperation(base, op);
    act(() => hook.result.current.commit(op, label, r.preview, r.table));
  };
  return { hook, apply };
}

describe("workspace history", () => {
  it("starts on the original data with nothing to undo", () => {
    const { hook } = setup();
    expect(hook.result.current.current).toBe(hook.result.current.dataset?.original);
    expect(hook.result.current.canUndo).toBe(false);
    expect(hook.result.current.canRedo).toBe(false);
  });

  it("commits, undoes and redoes without touching the original", () => {
    const { hook, apply } = setup();
    const original = hook.result.current.dataset?.original as Table;
    apply({ type: "trim", columns: [0] }, "Trim");
    apply({ type: "dedupe_rows", columns: null }, "Dedupe");
    expect(hook.result.current.current?.rows).toEqual([["x", "1"], ["y", "2"]]);
    expect(hook.result.current.pointer).toBe(2);

    let label: string | null = null;
    act(() => { label = hook.result.current.undo(); });
    expect(label).toBe("Dedupe");
    expect(hook.result.current.current?.rows).toHaveLength(3);
    expect(hook.result.current.canRedo).toBe(true);

    act(() => { label = hook.result.current.redo(); });
    expect(label).toBe("Dedupe");
    expect(hook.result.current.current?.rows).toHaveLength(2);

    expect(original.rows[0][0]).toBe(" x ");
    expect(hook.result.current.dataset?.original).toBe(original);
  });

  it("returns null when there is nothing to undo or redo", () => {
    const { hook } = setup();
    let result: string | null = "x";
    act(() => { result = hook.result.current.undo(); });
    expect(result).toBeNull();
    act(() => { result = hook.result.current.redo(); });
    expect(result).toBeNull();
  });

  it("drops undone steps when a new step is applied", () => {
    const { hook, apply } = setup();
    apply({ type: "trim", columns: [0] }, "Trim");
    apply({ type: "dedupe_rows", columns: null }, "Dedupe");
    act(() => { hook.result.current.undo(); });
    apply({ type: "sort_rows", column: 0, dir: "desc" }, "Sort");
    expect(hook.result.current.entries.map((e) => e.label)).toEqual(["Trim", "Sort"]);
    expect(hook.result.current.canRedo).toBe(false);
  });

  it("restores to any step and keeps later steps redoable", () => {
    const { hook, apply } = setup();
    apply({ type: "trim", columns: [0] }, "Trim");
    apply({ type: "dedupe_rows", columns: null }, "Dedupe");
    act(() => hook.result.current.restoreTo(0));
    expect(hook.result.current.current).toBe(hook.result.current.dataset?.original);
    expect(hook.result.current.canRedo).toBe(true);
    act(() => hook.result.current.restoreTo(99));
    expect(hook.result.current.pointer).toBe(2);
  });

  it("starts over and rejects mismatched history", () => {
    const { hook, apply } = setup();
    apply({ type: "trim", columns: [0] }, "Trim");
    act(() => hook.result.current.startOver());
    expect(hook.result.current.entries).toHaveLength(0);
    expect(hook.result.current.current).toBe(hook.result.current.dataset?.original);
    expect(() => hook.result.current.replaceHistory([], [table, table], 0)).toThrow();
  });
});
