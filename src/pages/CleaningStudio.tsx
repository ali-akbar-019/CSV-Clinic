import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, Info, type LucideIcon } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { OperationForm } from "../components/OperationForm";
import { PreviewPanel, summarize, type PreviewState } from "../components/PreviewPanel";
import type { Issue, Severity } from "../engine/issues";
import { OPERATION_LABELS, OPERATION_TYPES, defaultOperation, type Operation, type OperationType } from "../engine/operations";
import { PreviewCancelled, type PreviewJob } from "../engine/studio";
import { useStudio } from "../hooks/useStudio";
import { useWorkspace } from "../state/workspace";
import styles from "./CleaningStudio.module.css";

const SEVERITY: Record<Severity, { label: string; icon: LucideIcon }> = {
  high: { label: "High", icon: AlertCircle },
  medium: { label: "Medium", icon: AlertTriangle },
  low: { label: "Low", icon: Info },
};

export function CleaningStudio() {
  const { dataset } = useWorkspace();
  const table = dataset?.original;
  const { load, engine, cancel, retry } = useStudio(table);
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<Issue | null>(null);
  const [draft, setDraft] = useState<Operation | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ status: "idle" });
  const jobRef = useRef<PreviewJob | null>(null);

  const columnParam = params.get("column");
  const columnFilter = columnParam !== null && Number.isInteger(Number(columnParam)) ? Number(columnParam) : null;

  useEffect(() => {
    setSelected(null);
    setDraft(null);
  }, [table]);

  // Build a preview whenever the draft operation changes.
  useEffect(() => {
    if (!draft || !engine || load.status !== "ready") {
      setPreview({ status: "idle" });
      return;
    }
    let alive = true;
    setPreview({ status: "loading" });
    const timer = window.setTimeout(() => {
      const job = engine.preview(draft);
      jobRef.current = job;
      job.promise
        .then((data) => alive && setPreview({ status: "ready", data }))
        .catch((err: unknown) => {
          if (!alive) return;
          if (err instanceof PreviewCancelled) setPreview({ status: "cancelled" });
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

  if (load.status !== "ready") {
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

  const issues = columnFilter === null ? load.issues : load.issues.filter((i) => i.column === columnFilter || i.column === null);

  const pickIssue = (issue: Issue) => {
    setSelected(issue);
    setDraft(issue.fix);
  };
  const pickManual = (type: OperationType) => {
    setSelected(null);
    setDraft(defaultOperation(type, columnFilter ?? 0));
  };
  const clear = () => {
    jobRef.current?.cancel();
    setSelected(null);
    setDraft(null);
  };

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1>Cleaning Studio</h1>
          <p className={styles.muted}>Find problems, preview each fix, then apply it. Nothing changes until you apply.</p>
        </div>
      </div>

      <div className={styles.body}>
        <section className={styles.left} aria-label="Problems">
          <div className={styles.leftTop}>
            <label className={styles.add}>
              <span>Add an operation</span>
              <select value="" onChange={(e) => e.target.value && pickManual(e.target.value as OperationType)}>
                <option value="">Choose an operation</option>
                {OPERATION_TYPES.map((t) => <option key={t} value={t}>{OPERATION_LABELS[t]}</option>)}
              </select>
            </label>
            {columnFilter !== null && (
              <p className={styles.filter}>
                Showing problems in <span className="data">{table.columns[columnFilter] ?? `column ${columnFilter + 1}`}</span>.{" "}
                <button type="button" className={styles.link} onClick={() => setParams({})}>Show all problems</button>
              </p>
            )}
          </div>
          {issues.length === 0 ? (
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

        <section className={styles.center} aria-label="Preview">
          <PreviewPanel state={preview} columns={table.columns} onCancel={() => jobRef.current?.cancel()} />
        </section>

        <aside className={styles.right} aria-label="Settings">
          {!draft && !selected && (
            <p className={styles.muted}>Settings for the selected fix appear here.</p>
          )}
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
            <div className={styles.form}>
              <h2>{OPERATION_LABELS[draft.type]}</h2>
              <OperationForm op={draft} table={table} onChange={setDraft} />
              {preview.status === "ready" && (
                <div className={styles.expected}>
                  <h3>Expected changes</h3>
                  <ul>{summarize(preview.data).map((s) => <li key={s}>{s}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          <div className={styles.actions}>
            <button type="button" className="btn primary" disabled title="Applying changes arrives in the next build step">
              Apply
            </button>
            <button type="button" className="btn" disabled={!draft && !selected} onClick={clear}>Cancel</button>
          </div>
        </aside>
      </div>
    </div>
  );
}
