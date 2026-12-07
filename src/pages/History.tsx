import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Redo2, Undo2 } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { summarize } from "../components/PreviewPanel";
import { removalBlockReason, type HistoryEntry } from "../engine/history";
import { JobCancelled, StudioEngine, type Job } from "../engine/studio";
import type { ReplayResult } from "../engine/history";
import { useWorkspace } from "../state/workspace";
import styles from "./History.module.css";

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function History() {
  const { dataset, entries, pointer, canUndo, canRedo, undo, redo, restoreTo, replaceHistory, startOver, notify } = useWorkspace();
  const [removing, setRemoving] = useState<number | null>(null);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const job = useRef<Job<ReplayResult> | null>(null);

  if (!dataset) {
    return (
      <div className={styles.pad}>
        <h1>History</h1>
        <EmptyState
          title="No history available"
          message="Import a CSV or open the demo to start a cleaning history."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      </div>
    );
  }

  const removeStep = async (index: number) => {
    setBusy(true);
    const engine = new StudioEngine({ onProgress: () => {}, onIssues: () => {}, onError: () => {} });
    engine.load(dataset.original, false);
    try {
      const ops = entries.filter((_, i) => i !== index).map((e) => e.op);
      const j = engine.replay(ops);
      job.current = j;
      const result = await j.promise;
      const kept = entries.filter((_, i) => i !== index);
      const next: HistoryEntry[] = kept.map((e, i) => ({ ...e, summary: result.summaries[i], warnings: result.warnings[i] }));
      replaceHistory(next, [dataset.original, ...result.tables], index < pointer ? pointer - 1 : pointer);
      notify(`Removed step: ${entries[index].label}`);
    } catch (err) {
      if (err instanceof JobCancelled) notify("Cancelled. History is unchanged.");
      else notify(`Could not remove this step. ${err instanceof Error ? err.message : ""} History is unchanged.`);
    } finally {
      job.current = null;
      engine.dispose();
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1>History</h1>
          <p className={styles.muted}>Every change made to the cleaned copy. Your original file is never changed.</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className="btn" data-tour="undo" disabled={!canUndo || busy} onClick={() => { const l = undo(); if (l) notify(`Undone: ${l}`); }}>
            <Undo2 size={16} strokeWidth={1.5} aria-hidden="true" /> Undo
          </button>
          <button type="button" className="btn" data-tour="redo" disabled={!canRedo || busy} onClick={() => { const l = redo(); if (l) notify(`Redone: ${l}`); }}>
            <Redo2 size={16} strokeWidth={1.5} aria-hidden="true" /> Redo
          </button>
          <button type="button" className="btn" disabled={entries.length === 0 || busy} onClick={() => setConfirmStartOver(true)}>Start over</button>
        </div>
      </div>

      {busy && (
        <div role="status" className={styles.busy}>
          <span>Rebuilding the later steps.</span>
          <button type="button" className="btn" onClick={() => job.current?.cancel()}>Cancel</button>
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState
          title="No cleaning operations yet"
          message="Applied operations will appear here. Open Cleaning Studio to start."
          action={<Link className="btn primary" to="/studio">Open Cleaning Studio</Link>}
        />
      ) : (
        <ol className={styles.timeline} data-tour="timeline">
          <li className={`${styles.step} ${pointer === 0 ? styles.here : ""}`}>
            <div className={styles.main}>
              <span className={styles.num}>0</span>
              <div>
                <strong>Imported dataset</strong>
                <span className={styles.meta}>{dataset.name}</span>
              </div>
            </div>
            <div className={styles.side}>
              {pointer === 0 ? <span className={styles.badge}>Current state</span> : (
                <button type="button" className="btn" disabled={busy} onClick={() => restoreTo(0)}>Restore to this step</button>
              )}
            </div>
          </li>
          {entries.map((e, i) => {
            const applied = i < pointer;
            const block = removalBlockReason(entries, i);
            return (
              <li key={e.id} className={`${styles.step} ${!applied ? styles.undone : ""} ${pointer === i + 1 ? styles.here : ""}`}>
                <div className={styles.main}>
                  <span className={styles.num}>{i + 1}</span>
                  <div>
                    <strong>{e.label}</strong>
                    <span className={styles.meta}>
                      {time(e.at)}. {summarize({ kind: "cells", summary: e.summary, cellChanges: [], changedColumns: [], removedRows: [], removedColumns: [], orderBefore: [], orderAfter: [], headerChanges: [], warnings: [], truncated: false }).join(". ")}.
                      {e.warnings.length > 0 && ` ${e.warnings[0]}`}
                    </span>
                    {block && <span className={styles.block}>Cannot be removed: {block}</span>}
                  </div>
                </div>
                <div className={styles.side}>
                  <span className={styles.badge}>{applied ? (pointer === i + 1 ? "Current state" : "Applied") : "Undone"}</span>
                  {pointer !== i + 1 && (
                    <button type="button" className="btn" disabled={busy} onClick={() => restoreTo(i + 1)}>Restore to this step</button>
                  )}
                  <button type="button" className="btn" disabled={busy || block !== null} onClick={() => setRemoving(i)}>Remove step</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {removing !== null && entries[removing] && (
        <ConfirmDialog
          title="Remove this step?"
          confirmLabel="Remove step"
          destructive
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const i = removing;
            setRemoving(null);
            void removeStep(i);
          }}
        >
          <p>{entries[removing].label}</p>
          <p>The later steps are rebuilt without it. If one of them cannot run, nothing changes.</p>
        </ConfirmDialog>
      )}
      {confirmStartOver && (
        <ConfirmDialog
          title="Start over?"
          confirmLabel="Start over"
          destructive
          onCancel={() => setConfirmStartOver(false)}
          onConfirm={() => {
            setConfirmStartOver(false);
            startOver();
            notify("History cleared. The data is back to the original import.");
          }}
        >
          <p>This clears all {entries.length} steps, including undone ones. Your original file is not changed.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
