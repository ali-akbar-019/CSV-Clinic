import { useEffect, useMemo, useRef, useState } from "react";
import { parseRows } from "../engine/csv";
import { detectDelimiter, detectEncoding, detectHeader } from "../engine/detect";
import { ImportError, startImport, type ImportJob } from "../engine/importer";
import type { Delimiter, ImportOptions, Table } from "../engine/types";
import styles from "./ImportDialog.module.css";

const SAMPLE_BYTES = 64 * 1024;
const PREVIEW_ROWS = 15;

const ENCODINGS = [
  { value: "utf-8", label: "UTF-8" },
  { value: "utf-16le", label: "UTF-16 little endian" },
  { value: "utf-16be", label: "UTF-16 big endian" },
  { value: "windows-1252", label: "Windows 1252 (Western European)" },
];
const DELIMITERS: { value: Delimiter; label: string }[] = [
  { value: ",", label: "Comma" },
  { value: ";", label: "Semicolon" },
  { value: "\t", label: "Tab" },
  { value: "|", label: "Pipe" },
];

type Phase =
  | { kind: "reading" }
  | { kind: "ready" }
  | { kind: "importing"; rows: number }
  | { kind: "failed"; message: string };

interface Props {
  file: File;
  onClose: () => void;
  onImported: (table: Table, options: ImportOptions) => void;
}

export function ImportDialog({ file, onClose, onImported }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const jobRef = useRef<ImportJob | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "reading" });
  const [sample, setSample] = useState<Uint8Array | null>(null);
  const [encoding, setEncoding] = useState("utf-8");
  const [delimiter, setDelimiter] = useState<Delimiter>(",");
  const [hasHeader, setHasHeader] = useState(true);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  // Read a small sample and detect settings. The whole file is only read on import.
  useEffect(() => {
    let alive = true;
    file
      .slice(0, SAMPLE_BYTES)
      .arrayBuffer()
      .then((buf) => {
        if (!alive) return;
        const bytes = new Uint8Array(buf);
        if (bytes.length === 0) {
          setPhase({ kind: "failed", message: "This file is empty. Choose a file that contains data." });
          return;
        }
        const enc = detectEncoding(bytes, file.size > SAMPLE_BYTES);
        const text = new TextDecoder(enc).decode(bytes);
        const delim = detectDelimiter(text);
        setSample(bytes);
        setEncoding(enc);
        setDelimiter(delim);
        setHasHeader(detectHeader(parseRows(text, delim, { limit: 5 }).rows));
        setPhase({ kind: "ready" });
      })
      .catch(() => {
        if (alive) setPhase({ kind: "failed", message: "This file could not be opened. Check its permissions and try again." });
      });
    return () => {
      alive = false;
    };
  }, [file]);

  const preview = useMemo(() => {
    if (!sample) return null;
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(sample, { stream: file.size > SAMPLE_BYTES });
      let rows = parseRows(text, delimiter, { limit: PREVIEW_ROWS + 2 }).rows;
      if (sample.length >= SAMPLE_BYTES && rows.length > 1) rows = rows.slice(0, -1);
      return { rows: rows.slice(0, PREVIEW_ROWS), error: null };
    } catch {
      return { rows: [], error: "The file cannot be read with this encoding. Choose another one." };
    }
  }, [sample, encoding, delimiter, file.size]);

  const importing = phase.kind === "importing";

  const close = () => {
    jobRef.current?.cancel();
    onClose();
  };

  const runImport = async () => {
    setPhase({ kind: "importing", rows: 0 });
    const job = startImport(file, { encoding, delimiter, hasHeader }, (rows) =>
      setPhase({ kind: "importing", rows }),
    );
    jobRef.current = job;
    try {
      const table = await job.promise;
      jobRef.current = null;
      onImported(table, { encoding, delimiter, hasHeader });
    } catch (err) {
      jobRef.current = null;
      if (err instanceof ImportError && err.kind === "cancelled") return;
      setPhase({
        kind: "failed",
        message: err instanceof ImportError ? err.message : "The import failed. Try again.",
      });
    }
  };

  const header = hasHeader ? preview?.rows[0] : undefined;
  const body = hasHeader ? preview?.rows.slice(1) : preview?.rows;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="import-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id="import-title">Import {file.name}</h2>

      {phase.kind === "reading" && <p className={styles.muted}>Reading the start of the file.</p>}

      {phase.kind === "failed" && (
        <div role="alert" className={styles.error}>
          <strong>Import failed.</strong> {phase.message}
          {sample && (
            <div className={styles.retry}>
              <button type="button" className="btn" onClick={() => setPhase({ kind: "ready" })}>
                Change settings
              </button>
            </div>
          )}
        </div>
      )}

      {(phase.kind === "ready" || importing) && sample && (
        <>
          <div className={styles.options}>
            <label>
              Encoding
              <select value={encoding} disabled={importing} onChange={(e) => setEncoding(e.target.value)}>
                {ENCODINGS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label>
              Delimiter
              <select value={delimiter} disabled={importing} onChange={(e) => setDelimiter(e.target.value as Delimiter)}>
                {DELIMITERS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={hasHeader} disabled={importing} onChange={(e) => setHasHeader(e.target.checked)} />
              First row contains column names
            </label>
          </div>

          {preview?.error ? (
            <p role="alert" className={styles.error}>{preview.error}</p>
          ) : (
            <>
              <p className={styles.muted}>Preview of the first {Math.min(PREVIEW_ROWS, preview?.rows.length ?? 0)} rows.</p>
              <div className={styles.previewWrap} tabIndex={0} aria-label="Import preview">
                <table className={styles.preview}>
                  {header && (
                    <thead>
                      <tr>{header.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
                    </thead>
                  )}
                  <tbody>
                    {body?.map((r, ri) => (
                      <tr key={ri}>{r.map((c, ci) => <td key={ci}>{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {importing && (
        <p role="status" className={styles.muted}>
          {phase.rows > 0 ? `Read ${phase.rows.toLocaleString()} rows so far.` : "Reading file."}
        </p>
      )}

      <div className={styles.actions}>
        <button type="button" className="btn" onClick={close}>
          {importing ? "Cancel import" : "Cancel"}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={phase.kind !== "ready" || !!preview?.error}
          onClick={runImport}
        >
          Import
        </button>
      </div>
    </dialog>
  );
}
