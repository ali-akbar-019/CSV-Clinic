import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { RulesEditor } from "../components/RulesEditor";
import { buildHistoryLog, buildNameMap, buildRecipe } from "../engine/recipe";
import { buildPythonScript } from "../engine/pythonScript";
import { startCsvExport } from "../engine/exporter";
import type { CsvExportOptions, ExportEncoding } from "../engine/exportCsv";
import { JobCancelled, StudioEngine, type Job } from "../engine/studio";
import type { Delimiter, Table } from "../engine/types";
import type { ValidationReport } from "../engine/validation";
import { downloadFile, formatBytes } from "../lib/download";
import { useWorkspace } from "../state/workspace";
import styles from "./Export.module.css";

type ValidationState =
  | { status: "idle" }
  | { status: "running"; done: number; total: number; label: string }
  | { status: "ready"; report: ValidationReport; table: Table; rulesKey: string }
  | { status: "cancelled" }
  | { status: "error"; message: string };

type ExportState =
  | { status: "idle" }
  | { status: "working"; label: string; rows?: number; total?: number }
  | { status: "done"; files: { name: string; size: number }[] }
  | { status: "error"; message: string };

const n = (v: number) => v.toLocaleString();
const change = (a: number, b: number) => (b === a ? "No change" : b < a ? `Down ${n(a - b)}` : `Up ${n(b - a)}`);

export function Export() {
  const { dataset, current, entries, pointer, states, rules, setRules, notify } = useWorkspace();
  const [engine, setEngine] = useState<StudioEngine | null>(null);
  const [validation, setValidation] = useState<ValidationState>({ status: "idle" });
  const [job, setJob] = useState<Job<unknown> | null>(null);
  const [exportJob, setExportJob] = useState<Job<unknown> | null>(null);

  const [delimiter, setDelimiter] = useState<Delimiter>(",");
  const [encoding, setEncoding] = useState<ExportEncoding>("utf-8");
  const [includeHeader, setIncludeHeader] = useState(true);
  const [lineEnding, setLineEnding] = useState<"lf" | "crlf">("lf");
  const [pick, setPick] = useState({ csv: true, recipe: false, script: false, history: false });
  const [csvName, setCsvName] = useState("");
  const [exporting, setExporting] = useState<ExportState>({ status: "idle" });

  useEffect(() => {
    const eng = new StudioEngine({ onProgress: () => {}, onIssues: () => {}, onError: () => {} });
    setEngine(eng);
    return () => eng.dispose();
  }, []);

  useEffect(() => {
    if (!dataset) return;
    const stem = dataset.name.replace(/\.[^.]*$/, "");
    setCsvName(`${stem}_cleaned.csv`);
  }, [dataset]);

  const rulesKey = JSON.stringify(rules);
  const results = useMemo(
    () => (validation.status === "ready" ? new Map(validation.report.rules.map((r) => [r.rule.id, r])) : null),
    [validation],
  );

  if (!dataset || !current) {
    return (
      <div className={styles.pad}>
        <h1>Export</h1>
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo before exporting."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      </div>
    );
  }

  const stale = validation.status === "ready" && (validation.table !== current || validation.rulesKey !== rulesKey);

  const runValidation = () => {
    if (!engine) return;
    setValidation({ status: "running", done: 0, total: 1, label: "Starting" });
    const j = engine.validate(
      { original: dataset.original, cleaned: current, rules, nameMap: buildNameMap(entries, states, pointer) },
      (done, total, label) => setValidation({ status: "running", done, total, label }),
    );
    setJob(j);
    j.promise
      .then((report) => setValidation({ status: "ready", report, table: current, rulesKey }))
      .catch((err: unknown) => {
        if (err instanceof JobCancelled) setValidation({ status: "cancelled" });
        else setValidation({ status: "error", message: err instanceof Error ? err.message : "Validation failed." });
      })
      .finally(() => setJob(null));
  };

  const cancelValidation = () => {
    job?.cancel();
    // The engine restarts its worker after a cancel, so it can be used again.
  };

  const stem = csvName.replace(/\.[^.]*$/, "") || "cleaned";
  const sameAsSource = csvName.trim().toLowerCase() === dataset.name.toLowerCase();
  const anyPicked = Object.values(pick).some(Boolean);
  const csvOptions: CsvExportOptions = { delimiter, encoding, includeHeader, lineEnding };
  const working = exporting.status === "working";

  const runExport = async () => {
    const files: { name: string; size: number }[] = [];
    const save = async (content: Uint8Array | string, name: string, mime: string) => {
      downloadFile(content, name, mime);
      files.push({ name, size: typeof content === "string" ? new TextEncoder().encode(content).length : content.length });
      await new Promise((r) => window.setTimeout(r, 350));
    };
    setExporting({ status: "working", label: "Starting" });
    try {
      const recipe = buildRecipe(dataset.name, dataset.source, entries, states, pointer, rules);
      if (pick.csv) {
        setExporting({ status: "working", label: "Writing rows", rows: 0, total: current.rows.length });
        const j = startCsvExport(current, csvOptions, (rows, total) => setExporting({ status: "working", label: "Writing rows", rows, total }));
        setExportJob(j);
        const bytes = await j.promise;
        setExportJob(null);
        await save(bytes, csvName.trim(), "text/csv");
      }
      if (pick.recipe) await save(JSON.stringify(recipe, null, 2), `${stem}_recipe.json`, "application/json");
      if (pick.script) await save(buildPythonScript(recipe, csvOptions), `${stem}_clean.py`, "text/x-python");
      if (pick.history) {
        await save(JSON.stringify(buildHistoryLog(dataset.name, entries, states, pointer), null, 2), `${stem}_history.json`, "application/json");
      }
      setExporting({ status: "done", files });
      notify(`Exported ${files.length} ${files.length === 1 ? "file" : "files"}.`);
    } catch (err) {
      setExportJob(null);
      if (err instanceof JobCancelled) {
        setExporting({ status: "idle" });
        notify(files.length > 0 ? `Export cancelled after ${files.length} files.` : "Export cancelled. No file was saved.");
      } else {
        setExporting({ status: "error", message: err instanceof Error ? err.message : "The export failed." });
      }
    }
  };

  const report = validation.status === "ready" ? validation.report : null;
  const ruleBreaks = report ? report.rules.filter((r) => r.error || r.violations > 0).length : 0;
  const passed = report && report.after.problems === 0 && ruleBreaks === 0;

  return (
    <div className={styles.page}>
      <div>
        <h1>Export</h1>
        <p className={styles.muted}>
          Cleaned data: {n(current.rows.length)} rows, {n(current.columns.length)} columns, {pointer} {pointer === 1 ? "step" : "steps"} applied.
          Your original file is never changed.
          {dataset.isDemo && " These exports contain fictional demo data."}
        </p>
      </div>

      <div className={styles.grid}>
        <section className={styles.panel} aria-labelledby="validate-title" data-tour="validation" data-tour-state={validation.status}>
          <h2 id="validate-title">Validate</h2>
          <p className={styles.muted}>Run every quality check again on the cleaned data and compare it with the original import.</p>

          <div className={styles.row}>
            <button type="button" className="btn primary" data-tour="validate" onClick={runValidation} disabled={validation.status === "running" || !engine}>
              {report ? "Run validation again" : "Run validation"}
            </button>
            {validation.status === "running" && <button type="button" className="btn" onClick={cancelValidation}>Cancel</button>}
          </div>

          {validation.status === "running" && (
            <div role="status" className={styles.progress}>
              <span>{validation.done === 0 ? "Starting." : `Checking ${validation.label}`}</span>
              <progress value={validation.done} max={validation.total} aria-label="Validation progress" />
            </div>
          )}
          {validation.status === "cancelled" && <p className={styles.muted}>Validation was cancelled. Run it again to see results.</p>}
          {validation.status === "error" && <p role="alert" className={styles.error}><strong>Validation failed.</strong> {validation.message}</p>}

          {report && (
            <div className={styles.results} data-tour="results">
              {stale && (
                <p className={styles.warn} role="status">
                  <AlertTriangle size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>These results are for an earlier state of the data or rules. Run validation again.</span>
                </p>
              )}
              <p className={passed ? styles.ok : styles.attention} role="status">
                {passed ? <CheckCircle2 size={18} strokeWidth={1.5} aria-hidden="true" /> : <AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" />}
                <span>
                  {passed
                    ? "All checks passed."
                    : `${n(report.after.problems)} ${report.after.problems === 1 ? "problem remains" : "problems remain"}${ruleBreaks > 0 ? `, and ${ruleBreaks} column ${ruleBreaks === 1 ? "rule is" : "rules are"} not met` : ""}.`}
                </span>
              </p>

              <table className={styles.table}>
                <caption>Original compared with cleaned</caption>
                <thead><tr><th scope="col">Measure</th><th scope="col">Original</th><th scope="col">Cleaned</th><th scope="col">Change</th></tr></thead>
                <tbody>
                  {([
                    ["Rows", "rows"], ["Columns", "columns"], ["Missing cells", "missingCells"], ["Duplicate rows", "duplicateRows"],
                    ["Empty rows", "emptyRows"], ["Empty columns", "emptyColumns"], ["Problems found", "problems"],
                  ] as const).map(([label, key]) => (
                    <tr key={key}>
                      <th scope="row">{label}</th>
                      <td className="data">{n(report.before[key])}</td>
                      <td className="data">{n(report.after[key])}</td>
                      <td>{change(report.before[key], report.after[key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className={styles.lists}>
                <div>
                  <h3>Resolved ({report.resolved.length})</h3>
                  {report.resolved.length === 0 ? <p className={styles.muted}>Nothing was resolved yet.</p> : (
                    <ul>{report.resolved.map((r) => <li key={r.key}>{r.title} <span className={styles.muted}>(was {n(r.affectedRows)} rows)</span></li>)}</ul>
                  )}
                </div>
                <div>
                  <h3>Remaining ({report.remaining.length})</h3>
                  {report.remaining.length === 0 ? <p className={styles.muted}>No earlier problem remains.</p> : (
                    <ul>{report.remaining.map((r) => <li key={r.after.key}>{r.after.title} <span className={styles.muted}>({n(r.after.affectedRows)} rows, was {n(r.before.affectedRows)})</span></li>)}</ul>
                  )}
                </div>
                {report.introduced.length > 0 && (
                  <div>
                    <h3>New in the cleaned data ({report.introduced.length})</h3>
                    <ul>{report.introduced.map((r) => <li key={r.key}>{r.title} <span className={styles.muted}>({n(r.affectedRows)} rows)</span></li>)}</ul>
                  </div>
                )}
              </div>
            </div>
          )}

          <h3 className={styles.sub}>Column rules</h3>
          <RulesEditor columns={current.columns} rules={rules} results={results} onChange={setRules} />
        </section>

        <section className={styles.panel} aria-labelledby="export-title" data-tour="export-panel">
          <h2 id="export-title">Export files</h2>
          <fieldset className={styles.fields} disabled={working}>
            <legend className={styles.legend}>What to export</legend>
            <label className={styles.check}><input type="checkbox" checked={pick.csv} onChange={(e) => setPick({ ...pick, csv: e.target.checked })} /> Cleaned CSV</label>
            <label className={styles.check}><input type="checkbox" checked={pick.recipe} onChange={(e) => setPick({ ...pick, recipe: e.target.checked })} /> Cleaning recipe (JSON)</label>
            <label className={styles.check}><input type="checkbox" checked={pick.script} onChange={(e) => setPick({ ...pick, script: e.target.checked })} /> Python cleaning script</label>
            <label className={styles.check}><input type="checkbox" checked={pick.history} onChange={(e) => setPick({ ...pick, history: e.target.checked })} /> Transformation history (JSON)</label>
          </fieldset>

          <fieldset className={styles.fields} disabled={working || !pick.csv && !pick.script}>
            <legend className={styles.legend}>CSV format</legend>
            <label className={styles.field}>
              <span>File name</span>
              <input value={csvName} onChange={(e) => setCsvName(e.target.value)} disabled={!pick.csv || working} aria-invalid={sameAsSource} />
            </label>
            {sameAsSource && pick.csv && <p role="alert" className={styles.error}>Choose a different name so the original file is not replaced.</p>}
            <label className={styles.field}>
              <span>Delimiter</span>
              <select value={delimiter} onChange={(e) => setDelimiter(e.target.value as Delimiter)}>
                <option value=",">Comma</option><option value=";">Semicolon</option><option value={"\t"}>Tab</option><option value="|">Pipe</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Encoding</span>
              <select value={encoding} onChange={(e) => setEncoding(e.target.value as ExportEncoding)}>
                <option value="utf-8">UTF-8</option>
                <option value="utf-8-bom">UTF-8 with byte order mark (for older Excel)</option>
                <option value="utf-16le">UTF-16 little endian</option>
                <option value="windows-1252">Windows 1252 (Western European)</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Line endings</span>
              <select value={lineEnding} onChange={(e) => setLineEnding(e.target.value as "lf" | "crlf")}>
                <option value="lf">LF (Mac, Linux)</option><option value="crlf">CRLF (Windows)</option>
              </select>
            </label>
            <label className={styles.check}><input type="checkbox" checked={includeHeader} onChange={(e) => setIncludeHeader(e.target.checked)} /> Include the header row</label>
          </fieldset>

          <div className={styles.row}>
            <button
              type="button"
              className="btn primary"
              onClick={() => void runExport()}
              disabled={!anyPicked || working || (pick.csv && (sameAsSource || csvName.trim() === ""))}
              title={!anyPicked ? "Choose at least one file" : undefined}
            >
              Export selected files
            </button>
            {working && <button type="button" className="btn" onClick={() => exportJob?.cancel()}>Cancel</button>}
          </div>
          {!anyPicked && <p className={styles.muted}>Choose at least one file to export.</p>}

          {exporting.status === "working" && (
            <div role="status" className={styles.progress}>
              <span>{exporting.rows !== undefined && exporting.total ? `${exporting.label}: ${n(exporting.rows)} of ${n(exporting.total)} rows` : exporting.label}</span>
              {exporting.rows !== undefined && exporting.total ? <progress value={exporting.rows} max={Math.max(1, exporting.total)} aria-label="Export progress" /> : null}
            </div>
          )}
          {exporting.status === "error" && (
            <p role="alert" className={styles.error}><strong>Export failed.</strong> {exporting.message}</p>
          )}
          {exporting.status === "done" && (
            <div role="status" className={styles.done}>
              <strong>Dataset exported successfully.</strong>
              <ul>{exporting.files.map((f) => <li key={f.name}><span className="data">{f.name}</span> <span className={styles.muted}>{formatBytes(f.size)}</span></li>)}</ul>
              <p className={styles.muted}>Files are saved to your browser's download folder.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
