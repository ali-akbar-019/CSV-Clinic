import { useMemo, type ReactNode } from "react";
import type { CaseMode, DateOutput, FilterCondition, Operation, TargetType } from "../engine/operations";
import type { SlashOrder } from "../engine/values";
import type { Table } from "../engine/types";
import styles from "./OperationForm.module.css";

interface Props {
  op: Operation;
  table: Table;
  onChange: (op: Operation) => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function ColumnSelect({ label, value, columns, onChange }: { label: string; value: number; columns: string[]; onChange: (c: number) => void }) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {columns.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </Field>
  );
}

function ColumnChecks({ label, selected, columns, onChange }: { label: string; selected: number[]; columns: string[]; onChange: (c: number[]) => void }) {
  const toggle = (i: number) => onChange(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i].sort((a, b) => a - b));
  return (
    <fieldset className={styles.checks}>
      <legend>{label}</legend>
      <div className={styles.checkActions}>
        <button type="button" className={styles.link} onClick={() => onChange(columns.map((_, i) => i))}>Select all</button>
        <button type="button" className={styles.link} onClick={() => onChange([])}>Clear</button>
      </div>
      <div className={styles.checkList}>
        {columns.map((name, i) => (
          <label key={i}>
            <input type="checkbox" checked={selected.includes(i)} onChange={() => toggle(i)} />
            <span className="data">{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CategoryEditor({ table, op, onChange }: { table: Table; op: Extract<Operation, { type: "standardize_categories" }>; onChange: (o: Operation) => void }) {
  const values = useMemo(() => {
    const freq = new Map<string, number>();
    for (const r of table.rows) {
      const v = r[op.column];
      if (v.trim() !== "") freq.set(v, (freq.get(v) ?? 0) + 1);
    }
    return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [table, op.column]);

  const limit = 80;
  const mapped = values.filter(([v]) => v in op.mapping);
  const rest = values.filter(([v]) => !(v in op.mapping));
  const shown = [...mapped, ...rest].slice(0, limit);

  const set = (value: string, to: string) => {
    const mapping = { ...op.mapping };
    if (to === value) delete mapping[value];
    else mapping[value] = to;
    onChange({ ...op, mapping });
  };

  return (
    <div className={styles.categories}>
      <span className={styles.helper}>Type a new value next to any value you want to change.</span>
      <ul>
        {shown.map(([v, n]) => (
          <li key={v}>
            <span className={`data ${styles.catValue}`} title={v}>{v}</span>
            <span className={styles.catCount}>{n.toLocaleString()}</span>
            <input aria-label={`New value for ${v}`} value={op.mapping[v] ?? v} onChange={(e) => set(v, e.target.value)} />
          </li>
        ))}
      </ul>
      {values.length > limit && <span className={styles.helper}>Showing {limit} of {values.length.toLocaleString()} distinct values.</span>}
    </div>
  );
}

export function OperationForm({ op, table, onChange }: Props) {
  const columns = table.columns;

  switch (op.type) {
    case "trim":
      return <ColumnChecks label="Columns to trim" selected={op.columns} columns={columns} onChange={(c) => onChange({ ...op, columns: c })} />;

    case "case":
      return (
        <>
          <Field label="Capitalization">
            <select value={op.mode} onChange={(e) => onChange({ ...op, mode: e.target.value as CaseMode })}>
              <option value="title">Title Case</option>
              <option value="lower">lowercase</option>
              <option value="upper">UPPERCASE</option>
            </select>
          </Field>
          <ColumnChecks label="Columns to change" selected={op.columns} columns={columns} onChange={(c) => onChange({ ...op, columns: c })} />
        </>
      );

    case "dedupe_rows":
      return (
        <>
          <Field label="Match rows on">
            <select value={op.columns === null ? "all" : "some"} onChange={(e) => onChange({ ...op, columns: e.target.value === "all" ? null : [0] })}>
              <option value="all">Every column (exact copies)</option>
              <option value="some">Selected columns only</option>
            </select>
          </Field>
          {op.columns !== null && (
            <ColumnChecks label="Columns that must match" selected={op.columns} columns={columns} onChange={(c) => onChange({ ...op, columns: c })} />
          )}
          <p className={styles.helper}>The first row for each match is kept.</p>
        </>
      );

    case "remove_empty_rows":
      return <p className={styles.helper}>Removes rows where every cell is empty. No settings needed.</p>;
    case "remove_empty_columns":
      return <p className={styles.helper}>Removes columns where every cell is empty. No settings needed.</p>;

    case "replace_missing":
      return (
        <>
          <Field label="Replacement value">
            <input value={op.value} placeholder="For example Unknown" onChange={(e) => onChange({ ...op, value: e.target.value })} />
          </Field>
          <ColumnChecks label="Columns to fill" selected={op.columns} columns={columns} onChange={(c) => onChange({ ...op, columns: c })} />
        </>
      );

    case "convert_type":
      return (
        <>
          <ColumnSelect label="Column" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c })} />
          <Field label="Convert to">
            <select value={op.to} onChange={(e) => onChange({ ...op, to: e.target.value as TargetType })}>
              <option value="integer">Whole numbers</option>
              <option value="decimal">Decimal numbers</option>
              <option value="boolean">True or false</option>
            </select>
          </Field>
          <p className={styles.helper}>Values that cannot be converted stay as they are.</p>
        </>
      );

    case "normalize_dates":
      return (
        <>
          <ColumnSelect label="Column" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c })} />
          <Field label="Output format">
            <select value={op.output} onChange={(e) => onChange({ ...op, output: e.target.value as DateOutput })}>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </Field>
          <Field label="Dates like 03/04/2024 are">
            <select value={op.slashOrder} onChange={(e) => onChange({ ...op, slashOrder: e.target.value as SlashOrder })}>
              <option value="mdy">Month first (March 4)</option>
              <option value="dmy">Day first (3 April)</option>
            </select>
          </Field>
        </>
      );

    case "rename_column":
      return (
        <>
          <ColumnSelect label="Column" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c })} />
          <Field label="New name">
            <input value={op.name} onChange={(e) => onChange({ ...op, name: e.target.value })} />
          </Field>
        </>
      );

    case "standardize_categories":
      return (
        <>
          <ColumnSelect label="Column" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c, mapping: {} })} />
          <CategoryEditor table={table} op={op} onChange={onChange} />
        </>
      );

    case "filter_rows":
      return (
        <>
          <ColumnSelect label="Column" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c })} />
          <Field label="Keep rows where the value">
            <select value={op.condition} onChange={(e) => onChange({ ...op, condition: e.target.value as FilterCondition })}>
              <option value="equals">equals</option>
              <option value="not_equals">does not equal</option>
              <option value="contains">contains</option>
              <option value="not_contains">does not contain</option>
              <option value="is_empty">is empty</option>
              <option value="not_empty">is not empty</option>
            </select>
          </Field>
          {op.condition !== "is_empty" && op.condition !== "not_empty" && (
            <Field label="Value">
              <input value={op.value} onChange={(e) => onChange({ ...op, value: e.target.value })} />
            </Field>
          )}
        </>
      );

    case "sort_rows":
      return (
        <>
          <ColumnSelect label="Sort by" value={op.column} columns={columns} onChange={(c) => onChange({ ...op, column: c })} />
          <Field label="Direction">
            <select value={op.dir} onChange={(e) => onChange({ ...op, dir: e.target.value as "asc" | "desc" })}>
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </Field>
        </>
      );
  }
}
