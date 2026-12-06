import { useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PageShell } from "../components/PageShell";
import { ImportDialog } from "../components/ImportDialog";
import { useWorkspace } from "../state/workspace";
import type { ImportOptions, Table } from "../engine/types";
import styles from "./Home.module.css";

const ACCEPTED = /\.(csv|tsv|txt)$/i;

export function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { openDataset, notify } = useWorkspace();
  const navigate = useNavigate();

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!ACCEPTED.test(f.name)) {
      setError(`${f.name} is not supported. Choose a .csv, .tsv or .txt file.`);
      return;
    }
    setError(null);
    setFile(f);
  };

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
      <div className={styles.demo}>
        <div>
          <h2>Explore CSV Clinic</h2>
          <p className={styles.muted}>
            Try every feature on Sample Customer Records, a synthetic dataset with common problems.
          </p>
        </div>
        <button type="button" className="btn" disabled title="Demo mode arrives in a later build step">
          Open demo
        </button>
      </div>
      {file && <ImportDialog file={file} onClose={() => setFile(null)} onImported={onImported} />}
    </PageShell>
  );
}
