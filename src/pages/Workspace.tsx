import { useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { DataTable, type SortState } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { compareValues as compare } from "../engine/compare";
import { useWorkspace } from "../state/workspace";
import styles from "./Workspace.module.css";

export function Workspace() {
  const { dataset, current, pointer } = useWorkspace();
  const [view, setView] = useState<"cleaned" | "original">("cleaned");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const deferred = useDeferredValue(query);

  const table = dataset ? (view === "original" ? dataset.original : current ?? dataset.original) : undefined;

  const order = useMemo(() => {
    if (!table) return [];
    const q = deferred.trim().toLowerCase();
    let idx: number[] = [];
    for (let i = 0; i < table.rows.length; i++) {
      if (!q || table.rows[i].some((v) => v.toLowerCase().includes(q))) idx.push(i);
    }
    if (sort) {
      const { col, dir } = sort;
      const sign = dir === "asc" ? 1 : -1;
      idx = idx.sort((a, b) => {
        const x = table.rows[a][col];
        const y = table.rows[b][col];
        // empty values always sort last, whatever the direction
        if (x === "" || y === "") return compare(x, y);
        return sign * compare(x, y) || a - b;
      });
    }
    return idx;
  }, [table, deferred, sort]);

  if (!dataset || !table) {
    return (
      <div className={styles.empty}>
        <h1>Workspace</h1>
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to see your data here."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      </div>
    );
  }

  const onSort = (col: number) =>
    setSort((s) => {
      if (!s || s.col !== col) return { col, dir: "asc" };
      return s.dir === "asc" ? { col, dir: "desc" } : null;
    });

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <div>
          <h1>Workspace</h1>
          <p className={styles.meta}>
            <span className={styles.file}>{dataset.name}</span>
            {dataset.isDemo && <span className={styles.badge}>Demo data</span>}
            <br />
            {table.rows.length.toLocaleString()} rows, {table.columns.length} columns
            {table.malformedRows > 0 && `, ${table.malformedRows.toLocaleString()} rows with an unexpected field count`}
          </p>
        </div>
        {pointer > 0 && (
          <label className={styles.view}>
            <span>Showing</span>
            <select data-tour="view-select" value={view} onChange={(e) => setView(e.target.value as "cleaned" | "original")}>
              <option value="cleaned">Cleaned data</option>
              <option value="original">Original data</option>
            </select>
          </label>
        )}
        <label className={styles.search}>
          <Search size={16} strokeWidth={1.5} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search all columns"
            aria-label="Search all columns"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {table.unterminatedQuote && (
        <p role="alert" className={styles.warn}>
          A quoted value was never closed, so the end of the file may be merged into one cell. Check the last rows.
        </p>
      )}

      <div className={styles.tableWrap}>
        {order.length === 0 ? (
          <div className={styles.none}>
            <EmptyState
              title="No rows match"
              message={`Nothing contains "${deferred}".`}
              action={<button type="button" className="btn" onClick={() => setQuery("")}>Clear search</button>}
            />
          </div>
        ) : (
          <DataTable columns={table.columns} rows={table.rows} order={order} sort={sort} onSort={onSort} />
        )}
      </div>
      <p className={styles.helper}>
        Showing {order.length.toLocaleString()} of {table.rows.length.toLocaleString()} rows. Sorting and search change the view only, not the data.
      </p>
    </div>
  );
}
