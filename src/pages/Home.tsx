import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PageShell } from "../components/PageShell";
import { SAMPLE_DESCRIPTION, SAMPLE_NAME, sampleTable } from "../demo/sample";
import { ImportDialog } from "../components/ImportDialog";
import { useTour } from "../tour/TourProvider";
import { useWorkspace } from "../state/workspace";
import type { ImportOptions, Table } from "../engine/types";
import styles from "./Home.module.css";

const ACCEPTED = /\.(csv|tsv|txt)$/i;

export function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dataset, entries, openDataset, notify } = useWorkspace();
  const [pending, setPending] = useState<null | { what: string; run: () => void }>(null);
  const navigate = useNavigate();
  const tour = useTour();

  // Opening something new replaces the current dataset, so ask first when there are cleaning steps.
  const guard = (what: string, run: () => void) => {
    if (dataset && entries.length > 0) setPending({ what, run });
    else run();
  };

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!ACCEPTED.test(f.name)) {
      setError(`${f.name} is not supported. Choose a .csv, .tsv or .txt file.`);
      return;
    }
    setError(null);
    guard(f.name, () => setFile(f));
  };

  const playDemo = () => guard("the guided demo", tour.start);

  const openDemo = () =>
    guard(SAMPLE_NAME, () => {
      openDataset(SAMPLE_NAME, sampleTable(), true, { encoding: "utf-8", delimiter: ",", hasHeader: true });
      notify("Demo opened. It uses fictional data and works fully offline.");
      navigate("/workspace");
    });

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    choose(e.dataTransfer.files[0]);
  };

  const onImported = (table: Table, options: ImportOptions) => {
    if (!file) return;
    openDataset(file.name, table, false, options);
    notify(`Imported ${table.rows.length.toLocaleString()} rows, ${table.columns.length} columns.`);
    setFile(null);
    navigate("/workspace");
  };

  return (
    <PageShell
      title="Home"
      subtitle="Open a CSV file to inspect and clean it. Your data stays on this computer."
    >
      <div className={styles.grid}>
        <div
          className={`${styles.drop} ${dragging ? styles.dragging : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <h2>Import a CSV file</h2>
          <p>Drag a file here or choose one from your computer. The original file is never changed.</p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            hidden
            onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }}
          />
          <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
            Choose CSV file
          </button>
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>
        <div className={styles.side}>
          <h2>Recent datasets</h2>
          <p className={styles.muted}>No recent datasets. Import a CSV to begin.</p>
        </div>
      </div>
      <div className={styles.demo} data-tour="demo-card">
        <div>
          <h2>Explore CSV Clinic</h2>
          <p className={styles.muted}>
            {SAMPLE_DESCRIPTION}
          </p>
          <p className={styles.muted}>
            Play the guided demo to watch the whole flow run on the real app, or open the demo and try it yourself.
          </p>
        </div>
        <div className={styles.demoActions}>
          <button type="button" className="btn primary" onClick={playDemo}>
            Play guided demo
          </button>
          <button type="button" className="btn" onClick={openDemo}>
            Open demo
          </button>
        </div>
      </div>
      {pending && (
        <ConfirmDialog
          title="Replace the current dataset?"
          confirmLabel="Replace"
          destructive
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const run = pending.run;
            setPending(null);
            run();
          }}
        >
          <p>
            Opening {pending.what} closes the dataset you are working on. Its {entries.length} cleaning {entries.length === 1 ? "step is" : "steps are"} not saved.
            Export a recipe first if you want to keep them.
          </p>
        </ConfirmDialog>
      )}
      {file && <ImportDialog file={file} onClose={() => setFile(null)} onImported={onImported} />}
    </PageShell>
  );
}
