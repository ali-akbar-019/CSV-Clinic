import { AlertTriangle } from "lucide-react";
import { hasChanges, type PreviewData, type RowSample } from "../engine/operations";
import styles from "./PreviewPanel.module.css";

export type PreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: PreviewData }
  | { status: "cancelled" }
  | { status: "error"; message: string };

const n = (v: number) => v.toLocaleString();

export function summarize(p: PreviewData): string[] {
  const s = p.summary;
  const out: string[] = [];
  if (s.cellsChanged > 0) out.push(`${n(s.cellsChanged)} cells in ${n(s.rowsAffected)} rows will change`);
  if (s.rowsRemoved > 0) out.push(`${n(s.rowsRemoved)} rows will be removed`);
  if (s.columnsRemoved > 0) out.push(`${n(s.columnsRemoved)} columns will be removed`);
  if (s.headersChanged > 0) out.push("The column name will change");
  if (p.kind === "order" && s.rowsAffected > 0) out.push(`${n(s.rowsAffected)} rows will move`);
  if (out.length === 0) out.push("Nothing will change");
  return out;
}

function RowTable({ columns, rows, caption }: { columns: string[]; rows: RowSample[]; caption: string }) {
  return (
    <div className={styles.scroll} tabIndex={0} aria-label={caption}>
      <table className={styles.table}>
        <caption>{caption}</caption>
        <thead>
          <tr><th scope="col">Row</th>{columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.row}>
              <th scope="row">{n(r.row + 1)}</th>
              {r.values.map((v, i) => <td key={i}>{v === "" ? <span className={styles.empty}>empty</span> : v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface Props {
  state: PreviewState;
  columns: string[];
  onCancel: () => void;
}

export function PreviewPanel({ state, columns, onCancel }: Props) {
  if (state.status === "idle") {
    return (
      <div className={styles.message}>
        <h2>Preview</h2>
        <p>Pick a problem from the list, or add an operation, to see exactly what would change.</p>
      </div>
    );
  }
  if (state.status === "loading") {
    return (
      <div className={styles.message} role="status">
        <h2>Preview</h2>
        <p>Building the preview.</p>
        <button type="button" className="btn" onClick={onCancel}>Cancel preview</button>
      </div>
    );
  }
  if (state.status === "cancelled") {
    return (
      <div className={styles.message}>
        <h2>Preview</h2>
        <p>The preview was cancelled. Change a setting or pick the problem again to rebuild it.</p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className={styles.message}>
        <h2>Preview</h2>
        <p role="alert" className={styles.error}>{state.message}</p>
      </div>
    );
  }

  const p = state.data;
  return (
    <div className={styles.panel}>
      <div>
        <h2>Preview</h2>
        <p className={styles.summary}>{summarize(p).join(". ")}.</p>
      </div>

      {p.warnings.map((w) => (
        <p key={w} className={styles.warn} role="status">
          <AlertTriangle size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{w}</span>
        </p>
      ))}

      {!hasChanges(p) && p.warnings.length === 0 && (
        <p className={styles.muted}>This operation would not change the data with these settings.</p>
      )}

      {p.kind === "cells" && p.cellChanges.length > 0 && (
        <div className={styles.scroll} tabIndex={0} aria-label="Changed cells">
          <table className={styles.table}>
            <caption>Changed cells</caption>
            <thead>
              <tr><th scope="col">Row</th><th scope="col">Column</th><th scope="col">Before</th><th scope="col">After</th></tr>
            </thead>
            <tbody>
              {p.cellChanges.map((c) => (
                <tr key={`${c.row}:${c.col}`}>
                  <th scope="row">{n(c.row + 1)}</th>
                  <td>{columns[c.col]}</td>
                  <td className={styles.before}>{c.before === "" ? <span className={styles.empty}>empty</span> : <span className={styles.keepSpace}>{c.before}</span>}</td>
                  <td className={styles.after}>{c.after === "" ? <span className={styles.empty}>empty</span> : <span className={styles.keepSpace}>{c.after}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {p.kind === "rows_removed" && p.removedRows.length > 0 && (
        <RowTable columns={columns} rows={p.removedRows} caption="Rows that will be removed" />
      )}

      {p.kind === "columns_removed" && p.removedColumns.length > 0 && (
        <div>
          <h3>Columns that will be removed</h3>
          <ul className={styles.list}>{p.removedColumns.map((c) => <li key={c} className="data">{c}</li>)}</ul>
        </div>
      )}

      {p.kind === "headers" && p.headerChanges.length > 0 && (
        <table className={styles.table}>
          <caption>Column name</caption>
          <thead><tr><th scope="col">Before</th><th scope="col">After</th></tr></thead>
          <tbody>
            {p.headerChanges.map((h) => (
              <tr key={h.from}><td className={styles.before}>{h.from}</td><td className={styles.after}>{h.to}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {p.kind === "order" && p.orderAfter.length > 0 && (
        <div className={styles.pair}>
          <RowTable columns={columns} rows={p.orderBefore} caption="First rows now" />
          <RowTable columns={columns} rows={p.orderAfter} caption="First rows after sorting" />
        </div>
      )}

      {p.truncated && <p className={styles.muted}>Showing the first changes only. The full set will be applied.</p>}
    </div>
  );
}
