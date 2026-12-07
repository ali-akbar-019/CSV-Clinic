import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { Histogram } from "../components/Histogram";
import { useProfile } from "../hooks/useProfile";
import type { ColumnProfile, ColumnType, DatasetProfile } from "../engine/profile";
import { useWorkspace } from "../state/workspace";
import styles from "./DataProfile.module.css";

const TYPE_LABEL: Record<ColumnType, string> = {
  integer: "Whole numbers",
  decimal: "Decimal numbers",
  formatted_number: "Numbers stored as text",
  boolean: "True or false",
  date: "Dates",
  text: "Text",
  mixed: "Mixed types",
  empty: "Empty",
};

const CLASS_LABEL: Record<string, string> = {
  integer: "Whole numbers",
  decimal: "Decimal numbers",
  formatted_number: "Numbers stored as text",
  boolean: "True or false",
  date: "Dates",
  text: "Text",
};

const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
const pct = (part: number, whole: number) => (whole === 0 ? "0%" : `${Math.round((part / whole) * 100)}%`);

function Summary({ p }: { p: DatasetProfile }) {
  const items: [string, string][] = [
    ["Rows", n(p.rowCount)],
    ["Columns", n(p.columnCount)],
    ["Missing cells", `${n(p.missingCells)} (${pct(p.missingCells, p.totalCells)})`],
    ["Duplicate rows", n(p.duplicateRows)],
    ["Empty rows", n(p.emptyRows)],
    ["Empty columns", n(p.emptyColumns)],
  ];
  return (
    <dl className={styles.summary} data-tour="summary">
      {items.map(([k, v]) => (
        <div key={k} className={styles.stat}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Detail({ c, rows }: { c: ColumnProfile; rows: number }) {
  const facts: [string, string][] = [
    ["Missing", `${n(c.missing)} (${pct(c.missing, rows)})`],
    ["Unique values", n(c.unique)],
    ["Values that repeat", `${n(c.repeatedValues)} values, ${n(c.duplicateCells)} repeated cells`],
  ];
  if (c.paddedCells > 0) facts.push(["Extra spaces", `${n(c.paddedCells)} cells start or end with a space`]);
  if (c.numeric) {
    facts.push(["Minimum", n(c.numeric.min)], ["Maximum", n(c.numeric.max)], ["Mean", n(c.numeric.mean)], ["Median", n(c.numeric.median)]);
  }
  if (c.dates) facts.push(["Date range", `${c.dates.min} to ${c.dates.max}`]);

  const mixed = c.type === "mixed" ? Object.entries(c.typeCounts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)) : [];
  const formats = c.dates ? Object.entries(c.dates.formats).sort((a, b) => b[1] - a[1]) : [];
  const topMax = c.topValues[0]?.count ?? 1;

  return (
    <div className={styles.detail} data-tour="detail">
      <h2 className={styles.colName}>{c.name}</h2>
      <p className={styles.muted}>{TYPE_LABEL[c.type]}, {n(c.nonEmpty)} filled cells</p>
      <div><Link className="btn" to={`/studio?column=${c.index}`}>Find issues in this column</Link></div>

      {c.type === "empty" ? (
        <p className={styles.note}>Every cell in this column is empty. You can remove it in Cleaning Studio.</p>
      ) : (
        <>
          <dl className={styles.facts}>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          {c.histogram && (
            <section>
              <h3>Distribution</h3>
              <Histogram data={c.histogram} />
            </section>
          )}

          {mixed.length > 0 && (
            <section>
              <h3>Types found in this column</h3>
              <table className={styles.mini}>
                <tbody>
                  {mixed.map(([k, v]) => (
                    <tr key={k}><td>{CLASS_LABEL[k]}</td><td className="data">{n(v ?? 0)}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {formats.length > 1 && (
            <section>
              <h3>Date formats found</h3>
              <table className={styles.mini}>
                <tbody>
                  {formats.map(([k, v]) => (
                    <tr key={k}><td className="data">{k}</td><td className="data">{n(v)}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section>
            <h3>Most common values</h3>
            {c.unique === c.nonEmpty ? (
              <p className={styles.muted}>Every value in this column is different.</p>
            ) : (
              <ul className={styles.top}>
                {c.topValues.map((t) => (
                  <li key={t.value}>
                    <span className={styles.bar} style={{ width: `${(t.count / topMax) * 100}%` }} aria-hidden="true" />
                    <span className={`data ${styles.val}`} title={t.value}>{t.value}</span>
                    <span className={`data ${styles.count}`}>{n(t.count)} ({pct(t.count, c.nonEmpty)})</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function DataProfile() {
  const { dataset, current, pointer } = useWorkspace();
  const { state, cancel, retry } = useProfile(current ?? undefined);
  const [selected, setSelected] = useState(0);

  useEffect(() => setSelected(0), [dataset]);

  if (!dataset) {
    return (
      <div className={styles.pad}>
        <h1>Data Profile</h1>
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to see its profile."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <div className={styles.pad}>
        <h1>Data Profile</h1>
        {state.status === "loading" && (
          <div className={styles.loading} role="status">
            <p>
              {state.done === 0
                ? "Checking rows."
                : `Profiling column ${Math.min(state.done, state.total - 1)} of ${state.total - 1}: ${state.label}`}
            </p>
            <progress value={state.done} max={state.total} aria-label="Profiling progress" />
            <button type="button" className="btn" onClick={cancel}>Cancel</button>
          </div>
        )}
        {state.status === "cancelled" && (
          <EmptyState
            title="Profiling cancelled"
            message="The profile was not finished. Run it again to see column details."
            action={<button type="button" className="btn primary" onClick={retry}>Profile again</button>}
          />
        )}
        {state.status === "error" && (
          <div role="alert" className={styles.error}>
            <strong>Profiling failed.</strong> {state.message}
            <div><button type="button" className="btn" onClick={retry}>Try again</button></div>
          </div>
        )}
      </div>
    );
  }

  const { profile } = state;
  const col = profile.columns[Math.min(selected, profile.columns.length - 1)];

  return (
    <div className={styles.page}>
      <div>
        <h1>Data Profile</h1>
        <p className={styles.muted}>Type, missing values and spread of every column in {dataset.name}{pointer > 0 ? ", after your cleaning steps" : ""}.</p>
      </div>
      <Summary p={profile} />
      <div className={styles.body}>
        <nav className={styles.list} aria-label="Columns">
          {profile.columns.map((c) => (
            <button
              key={c.index}
              type="button"
              className={`${styles.item} ${c.index === col.index ? styles.active : ""}`}
              aria-current={c.index === col.index}
              data-tour={`column:${c.name}`}
              onClick={() => setSelected(c.index)}
            >
              <span className={`data ${styles.itemName}`}>{c.name}</span>
              <span className={styles.itemMeta}>
                {TYPE_LABEL[c.type]}
                {c.missing > 0 && `, ${n(c.missing)} missing`}
              </span>
            </button>
          ))}
        </nav>
        {col && <Detail c={col} rows={profile.rowCount} />}
      </div>
    </div>
  );
}
