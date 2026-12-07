import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, Info, Redo2, Undo2, type LucideIcon } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { OperationForm } from "../components/OperationForm";
import { PreviewPanel, summarize, type PreviewState } from "../components/PreviewPanel";
import type { Issue, Severity } from "../engine/issues";
import {
  OPERATION_LABELS, OPERATION_TYPES, defaultOperation, describeOperation, hasChanges,
  type Operation, type OperationType,
} from "../engine/operations";
import { JobCancelled, type Job } from "../engine/studio";
import { useStudio } from "../hooks/useStudio";
import { useWorkspace } from "../state/workspace";
import styles from "./CleaningStudio.module.css";

const SEVERITY: Record<Severity, { label: string; icon: LucideIcon }> = {
  high: { label: "High", icon: AlertCircle },
  medium: { label: "Medium", icon: AlertTriangle },
  low: { label: "Low", icon: Info },
};

export function CleaningStudio() {
  const { dataset, current, pointer, commit, undo, redo, canUndo, canRedo, notify } = useWorkspace();
  const table = current ?? undefined;
  const { load, engine, settled, readyFor, cancel, retry } = useStudio(table);
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<Issue | null>(null);
  const [draft, setDraft] = useState<Operation | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ status: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const previewJob = useRef<Job<unknown> | null>(null);
  const applyJob = useRef<Job<unknown> | null>(null);

  const columnParam = params.get("column");
  const columnFilter = columnParam !== null && Number.isInteger(Number(columnParam)) ? Number(columnParam) : null;

  // A different table (undo, redo, new import) invalidates whatever was selected.
  useEffect(() => {
    setSelected(null);
    setDraft(null);
    setApplyError(null);
  }, [table]);

  useEffect(() => {
    if (!draft || !engine || load.status !== "ready") {
      setPreview({ status: "idle" });
      return;
    }
    let alive = true;
    setPreview({ status: "loading" });
    const timer = window.setTimeout(() => {
      const job = engine.preview(draft);
      previewJob.current = job;
      job.promise
        .then((data) => alive && setPreview({ status: "ready", data }))
        .catch((err: unknown) => {
          if (!alive) return;
          if (err instanceof JobCancelled) setPreview({ status: "cancelled" });
          else setPreview({ status: "error", message: err instanceof Error ? err.message : "The preview failed." });
        });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [draft, engine, load.status]);

  if (!dataset || !table) {
    return (
      <div className={styles.pad}>
        <h1>Cleaning Studio</h1>
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to look for problems."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      </div>
    );
  }

  if (!settled || load.status === "cancelled" || load.status === "error") {
    return (
      <div className={styles.pad}>
        <h1>Cleaning Studio</h1>
        {load.status === "loading" && (
          <div className={styles.loading} role="status">
            <p>{load.done === 0 ? "Starting." : `Checking the data: ${load.label}`}</p>
            <progress value={load.done} max={load.total} aria-label="Checking progress" />
            <button type="button" className="btn" onClick={cancel}>Cancel</button>
          </div>
        )}
        {load.status === "cancelled" && (
          <EmptyState
            title="Check cancelled"
            message="Problems were not looked for. Run the check again to see them."
            action={<button type="button" className="btn primary" onClick={retry}>Check again</button>}
          />
        )}
        {load.status === "error" && (
          <div role="alert" className={styles.error}>
            <strong>The check failed.</strong> {load.message}
            <div><button type="button" className="btn" onClick={retry}>Try again</button></div>
          </div>
        )}
      </div>
    );
  }

  const allIssues = load.status === "ready" ? load.issues : [];
  const issues = columnFilter === null ? allIssues : allIssues.filter((i) => i.column === columnFilter || i.column === null);
  const checking = load.status === "loading";
  const fresh = load.status === "ready" && readyFor === table;

  const pickIssue = (issue: Issue) => {
    setSelected(issue);
    setDraft(issue.fix);
    setApplyError(null);
  };
  const pickManual = (type: OperationType) => {
    setSelected(null);
    setDraft(defaultOperation(type, columnFilter ?? 0));
    setApplyError(null);
  };
  const clear = () => {
    previewJob.current?.cancel();
    setSelected(null);
    setDraft(null);
    setApplyError(null);
  };

  const safeOps: Operation[] = [];
  const padded = allIssues.filter((i) => i.kind === "whitespace" && i.column !== null).map((i) => i.column as number);
  if (padded.length > 0) safeOps.push({ type: "trim", columns: padded });
  if (allIssues.some((i) => i.kind === "empty_rows")) safeOps.push({ type: "remove_empty_rows" });

  const runApply = async (ops: Operation[]) => {
    if (!engine) return;
    setApplying(true);
    setApplyError(null);
    let done = 0;
    let lastLabel = "";
    try {
      for (const op of ops) {
        const label = describeOperation(op, (current ?? table).columns);
        const job = engine.apply(op);
        applyJob.current = job;
        const res = await job.promise;
        commit(op, label, res.preview, res.table);
        done++;
        lastLabel = label;
      }
      setSelected(null);
      setDraft(null);
      notify(done === 1 ? `Applied: ${lastLabel}` : `Applied ${done} safe fixes`, {
        label: "Undo",
        run: () => {
          for (let i = 0; i < done; i++) undo();
        },
      });
    } catch (err) {
      if (err instanceof JobCancelled) {
        notify(done > 0 ? `Stopped after ${done} of ${ops.length} steps. Earlier steps are in History.` : "Apply cancelled. Nothing changed.");
      } else {
        setApplyError(err instanceof Error ? err.message : "The change could not be applied. Your data is unchanged.");
      }
    } finally {
      applyJob.current = null;
      setApplying(false);
    }
  };

  const onApply = () => {
    if (!draft || preview.status !== "ready") return;
    const s = preview.data.summary;
    if (s.rowsRemoved > 0 || s.columnsRemoved > 0) setConfirming(true);
    else void runApply([draft]);
  };

  const removed = preview.status === "ready" ? preview.data.summary : null;
  const canApply = !!draft && preview.status === "ready" && hasChanges(preview.data) && !applying;
  const applyHint = applying ? "Applying" : !draft ? "Choose a fix first"
    : preview.status !== "ready" ? "Wait for the preview"
    : !hasChanges(preview.data) ? "This would not change the data" : undefined;

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1>Cleaning Studio</h1>
          <p className={styles.muted}>Find problems, preview each fix, then apply it. Your original file is never changed.</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className="btn" disabled={!canUndo || applying} onClick={() => { const l = undo(); if (l) notify(`Undone: ${l}`); }}>
            <Undo2 size={16} strokeWidth={1.5} aria-hidden="true" /> Undo
          </button>
          <button type="button" className="btn" disabled={!canRedo || applying} onClick={() => { const l = redo(); if (l) notify(`Redone: ${l}`); }}>
            <Redo2 size={16} strokeWidth={1.5} aria-hidden="true" /> Redo
          </button>
        </div>
      </div>

      <div className={styles.body}>
        <section
          className={styles.left}
          aria-label="Problems"
          data-tour="issues"
          data-tour-state={fresh ? "ready" : "checking"}
          data-tour-version={pointer}
          data-tour-busy={applying ? "1" : undefined}
        >
          <div className={styles.leftTop}>
            <label className={styles.add}>
              <span>Add an operation</span>
              <select value="" disabled={applying} onChange={(e) => e.target.value && pickManual(e.target.value as OperationType)}>
                <option value="">Choose an operation</option>
                {OPERATION_TYPES.map((t) => <option key={t} value={t}>{OPERATION_LABELS[t]}</option>)}
              </select>
            </label>
            <button
              type="button"
              className="btn"
              data-tour="safe-fixes"
              disabled={safeOps.length === 0 || applying || checking}
              onClick={() => void runApply(safeOps)}
            >
              Apply safe fixes
            </button>
            <span className={styles.helperText}>
              {safeOps.length === 0
                ? "No safe fixes needed. Safe fixes only trim spaces and remove empty rows."
                : "Safe fixes only trim spaces and remove empty rows."}
            </span>
            {columnFilter !== null && (
              <p className={styles.filter}>
                Showing problems in <span className="data">{table.columns[columnFilter] ?? `column ${columnFilter + 1}`}</span>.{" "}
                <button type="button" className={styles.link} onClick={() => setParams({})}>Show all problems</button>
              </p>
            )}
          </div>
          {checking ? (
            <div className={styles.loading} role="status" style={{ padding: "var(--s4)" }}>
              <p>{`Checking the data: ${load.status === "loading" ? load.label : ""}`}</p>
              <progress value={load.status === "loading" ? load.done : 0} max={load.status === "loading" ? load.total : 1} aria-label="Checking progress" />
              <button type="button" className="btn" onClick={cancel}>Cancel</button>
            </div>
          ) : issues.length === 0 ? (
            <div className={styles.listEmpty}>
              <EmptyState
                title="No quality issues detected"
                message={columnFilter === null ? "The checks found nothing to fix. You can still add an operation above." : "No problems found in this column."}
                action={columnFilter === null ? <Link className="btn" to="/export">Go to Export</Link> : undefined}
              />
            </div>
          ) : (
            <ul className={styles.list}>
              {issues.map((issue) => {
                const sev = SEVERITY[issue.severity];
                const Icon = sev.icon;
                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      className={`${styles.issue} ${selected?.id === issue.id ? styles.active : ""}`}
                      aria-current={selected?.id === issue.id}
                      data-tour={`issue:${issue.id}`}
                      disabled={applying}
                      onClick={() => pickIssue(issue)}
                    >
                      <span className={styles.issueTitle}>{issue.title}</span>
                      <span className={`${styles.issueMeta} ${styles[issue.severity]}`}>
                        <Icon size={14} strokeWidth={1.5} aria-hidden="true" />
                        {sev.label}, {issue.affectedRows.toLocaleString()} {issue.affectedRows === 1 ? "row" : "rows"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.center} aria-label="Preview" data-tour="preview" data-tour-state={preview.status}>
          <PreviewPanel state={preview} columns={table.columns} onCancel={() => previewJob.current?.cancel()} />
        </section>

        <aside className={styles.right} aria-label="Settings" data-tour="settings">
          {!draft && !selected && <p className={styles.muted}>Settings for the selected fix appear here.</p>}
          {selected && (
            <div className={styles.issueInfo}>
              <h2>{selected.title}</h2>
              <p>{selected.description}</p>
              {selected.examples.length > 0 && (
                <p className={styles.muted}>For example: <span className="data">{selected.examples.join(", ")}</span></p>
              )}
              {selected.sampleRows.length > 0 && (
                <p className={styles.muted}>First rows affected: <span className="data">{selected.sampleRows.map((r) => r + 1).join(", ")}</span></p>
              )}
              {selected.note && <p className={styles.note}>{selected.note}</p>}
              {!selected.fix && <p className={styles.note}>There is no automatic fix for this problem.</p>}
            </div>
          )}
          {draft && (
            <fieldset className={styles.form} disabled={applying}>
              <h2>{OPERATION_LABELS[draft.type]}</h2>
              <OperationForm op={draft} table={table} onChange={setDraft} />
              {preview.status === "ready" && (
                <div className={styles.expected}>
                  <h3>Expected changes</h3>
                  <ul>{summarize(preview.data).map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              )}
            </fieldset>
          )}
          {applyError && <p role="alert" className={styles.error}><strong>Not applied.</strong> {applyError}</p>}
          {applying && (
            <div role="status" className={styles.applying}>
              <span>Applying changes.</span>
              <button type="button" className="btn" onClick={() => applyJob.current?.cancel()}>Cancel</button>
            </div>
          )}
          <div className={styles.actions}>
            <button type="button" className="btn primary" data-tour="apply" disabled={!canApply} title={applyHint} onClick={onApply}>Apply</button>
            <button type="button" className="btn" disabled={(!draft && !selected) || applying} onClick={clear}>Cancel</button>
          </div>
          {applyHint && !canApply && draft && <span className={styles.helperText}>{applyHint}.</span>}
        </aside>
      </div>

      {confirming && draft && removed && (
        <ConfirmDialog
          title="Remove data from the cleaned copy?"
          confirmLabel="Apply and remove"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void runApply([draft]);
          }}
        >
          <p>
            {removed.rowsRemoved > 0 && `${removed.rowsRemoved.toLocaleString()} rows will be removed. `}
            {removed.columnsRemoved > 0 && `${removed.columnsRemoved.toLocaleString()} columns will be removed. `}
            Your original file is not changed, and you can undo this from History.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
