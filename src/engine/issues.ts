import type { DatasetProfile } from "./profile";
import type { Operation } from "./operations";
import type { Table } from "./types";
import { detectSlashOrder } from "./values";

export type IssueKind =
  | "missing_values" | "duplicate_rows" | "duplicate_key" | "whitespace" | "capitalization"
  | "mixed_types" | "numbers_as_text" | "date_formats" | "invalid_email"
  | "empty_rows" | "empty_columns" | "malformed_records" | "unclosed_quote";

export type Severity = "high" | "medium" | "low";

export interface Issue {
  id: string;
  kind: IssueKind;
  severity: Severity;
  column: number | null;
  title: string;
  description: string;
  affectedRows: number;
  affectedCells: number;
  examples: string[];
  /** Row numbers (starting at 0) of a few affected rows. */
  sampleRows: number[];
  fix: Operation | null;
  note?: string;
}

export type IssueStep = (done: number, total: number, label: string) => void;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const KEY_NAME = /(^|[\s_-])(id|uuid|code|sku|number|no)$|^id|e-?mail/i;
const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

const ratioSeverity = (part: number, whole: number): Severity => {
  const r = whole === 0 ? 0 : part / whole;
  return r >= 0.3 ? "high" : r >= 0.05 ? "medium" : "low";
};
const short = (v: string) => (v.length > 28 ? `${v.slice(0, 27)}...` : v);
const blank = (v: string) => v.trim() === "";
const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function detectIssues(table: Table, profile: DatasetProfile, onStep?: IssueStep): Issue[] {
  const issues: Issue[] = [];
  const { rows, columns } = table;
  const total = columns.length + 1;

  const add = (i: Omit<Issue, "id" | "examples" | "sampleRows" | "affectedCells" | "note"> & Partial<Issue>) =>
    issues.push({ examples: [], sampleRows: [], affectedCells: i.affectedRows, ...i, id: `${i.kind}:${i.column ?? "all"}` });

  onStep?.(0, total, "Checking rows");

  if (profile.emptyRows > 0) {
    const sampleRows: number[] = [];
    rows.forEach((r, i) => { if (sampleRows.length < 8 && r.every(blank)) sampleRows.push(i); });
    add({
      kind: "empty_rows", severity: "low", column: null,
      title: "Empty rows",
      description: `${plural(profile.emptyRows, "row has", "rows have")} no values in any column.`,
      affectedRows: profile.emptyRows, sampleRows, fix: { type: "remove_empty_rows" },
    });
  }
  if (profile.emptyColumns > 0) {
    const names = profile.columns.filter((c) => c.type === "empty").map((c) => c.name);
    add({
      kind: "empty_columns", severity: "low", column: null,
      title: "Empty columns",
      description: `${plural(profile.emptyColumns, "column has", "columns have")} no values: ${names.slice(0, 4).join(", ")}.`,
      affectedRows: rows.length, affectedCells: rows.length * profile.emptyColumns, fix: { type: "remove_empty_columns" },
    });
  }

  // Rows that exactly repeat an earlier row.
  const exactDupes = new Set<number>();
  const seenRows = new Map<string, number>();
  rows.forEach((row, r) => {
    if (row.every(blank)) return;
    const k = row.join("\u0001");
    if (seenRows.has(k)) exactDupes.add(r);
    else seenRows.set(k, r);
  });
  if (exactDupes.size > 0) {
    add({
      kind: "duplicate_rows", severity: ratioSeverity(exactDupes.size, rows.length) === "low" ? "medium" : "high", column: null,
      title: "Duplicate rows",
      description: `${plural(exactDupes.size, "row repeats", "rows repeat")} an earlier row exactly. The first copy is kept.`,
      affectedRows: exactDupes.size, affectedCells: exactDupes.size * columns.length,
      sampleRows: [...exactDupes].slice(0, 8), fix: { type: "dedupe_rows", columns: null },
    });
  }
  if (table.malformedRows > 0) {
    add({
      kind: "malformed_records", severity: "high", column: null,
      title: "Rows with an unexpected number of fields",
      description: `${plural(table.malformedRows, "row has", "rows have")} more or fewer values than the header. Short rows were filled with empty cells. Check the delimiter and quoting in the source file.`,
      affectedRows: table.malformedRows, fix: null,
    });
  }
  if (table.unterminatedQuote) {
    add({
      kind: "unclosed_quote", severity: "high", column: null,
      title: "A quoted value was never closed",
      description: "The end of the file may be merged into one cell. Fix the quote in the source file and import it again.",
      affectedRows: 1, fix: null,
    });
  }

  profile.columns.forEach((c, i) => {
    onStep?.(i + 1, total, c.name);
    if (c.type === "empty") return;
    const col = c.index;
    const name = c.name;

    if (c.missing > 0) {
      const email = KEY_NAME.test(name) && /e-?mail/i.test(name);
      const numeric = c.type === "integer" || c.type === "decimal";
      const sampleRows: number[] = [];
      rows.forEach((r, ri) => { if (sampleRows.length < 8 && blank(r[col])) sampleRows.push(ri); });
      add({
        kind: "missing_values", severity: ratioSeverity(c.missing, rows.length), column: col,
        title: `Missing values in ${name}`,
        description: `${plural(c.missing, "cell is", "cells are")} empty.`,
        affectedRows: c.missing, sampleRows,
        fix: email ? null : { type: "replace_missing", columns: [col], value: numeric ? "" : "Unknown" },
        note: email
          ? "Missing addresses need real values, so there is no automatic fix. Find these rows in the Workspace search."
          : numeric ? "Enter the number to use. It is not guessed for you." : undefined,
      });
    }

    if (c.paddedCells > 0) {
      const examples: string[] = [];
      const sampleRows: number[] = [];
      rows.forEach((r, ri) => {
        if (r[col] !== r[col].trim() && !blank(r[col])) {
          if (examples.length < 3) examples.push(`"${short(r[col])}"`);
          if (sampleRows.length < 8) sampleRows.push(ri);
        }
      });
      add({
        kind: "whitespace", severity: "low", column: col,
        title: `Extra spaces in ${name}`,
        description: `${plural(c.paddedCells, "value starts", "values start")} or ends with a space.`,
        affectedRows: c.paddedCells, examples, sampleRows, fix: { type: "trim", columns: [col] },
      });
    }

    if (c.type === "text" || c.type === "mixed") {
      const groups = new Map<string, Map<string, number>>();
      const rawGroup = new Map<string, string>();
      for (const row of rows) {
        const raw = row[col];
        const t = raw.trim();
        if (t === "") continue;
        const key = t.toLowerCase().replace(/\s+/g, " ");
        const g = groups.get(key) ?? new Map<string, number>();
        g.set(t, (g.get(t) ?? 0) + 1);
        groups.set(key, g);
        rawGroup.set(raw, key);
      }
      const canonical = new Map<string, string>();
      for (const [key, g] of groups) {
        if (g.size < 2) continue;
        const best = [...g.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
        canonical.set(key, best);
      }
      if (canonical.size > 0) {
        const mapping: Record<string, string> = {};
        let cells = 0;
        const examples: string[] = [];
        const freq = new Map<string, number>();
        for (const row of rows) freq.set(row[col], (freq.get(row[col]) ?? 0) + 1);
        for (const [raw, key] of rawGroup) {
          const to = canonical.get(key);
          if (to === undefined || raw === to) continue;
          mapping[raw] = to;
          cells += freq.get(raw) ?? 0;
          if (examples.length < 3) examples.push(`"${short(raw.trim())}" to "${short(to)}"`);
        }
        const sampleRows: number[] = [];
        rows.forEach((r, ri) => { if (sampleRows.length < 8 && r[col] in mapping) sampleRows.push(ri); });
        if (cells > 0) {
          add({
            kind: "capitalization", severity: "medium", column: col,
            title: `Inconsistent capitalization in ${name}`,
            description: `${plural(canonical.size, "value is", "values are")} written in more than one way. Each one will use its most common spelling.`,
            affectedRows: cells, examples, sampleRows,
            fix: { type: "standardize_categories", column: col, mapping },
          });
        }
      }
    }

    if (c.type === "formatted_number") {
      const examples: string[] = [];
      for (const row of rows) {
        const t = row[col].trim();
        if (t && /[^0-9.\-+]/.test(t) && examples.length < 3) examples.push(`"${short(t)}"`);
      }
      add({
        kind: "numbers_as_text", severity: "medium", column: col,
        title: `Numbers stored as text in ${name}`,
        description: "Values include symbols such as currency signs, commas or percent marks, so they cannot be used as numbers.",
        affectedRows: c.nonEmpty, examples, fix: { type: "convert_type", column: col, to: "decimal" },
        note: "Values with a percent sign or leading zeros are left as they are.",
      });
    }

    if (c.type === "mixed") {
      const counts = c.typeCounts;
      const numbers = (counts.integer ?? 0) + (counts.decimal ?? 0) + (counts.formatted_number ?? 0);
      const dates = counts.date ?? 0;
      const other = c.nonEmpty - Math.max(numbers, dates);
      const parts = Object.entries(counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([k, v]) => `${(v ?? 0).toLocaleString()} ${k.replace("_", " ")}`).join(", ");
      const sampleRows: number[] = [];
      const examples: string[] = [];
      if (numbers >= c.nonEmpty * 0.5 && numbers < c.nonEmpty) {
        rows.forEach((r, ri) => {
          const t = r[col].trim();
          if (t && !/^[-+$€£¥₹(]?[\d.,]+[)%]?$/.test(t)) {
            if (examples.length < 3) examples.push(`"${short(t)}"`);
            if (sampleRows.length < 8) sampleRows.push(ri);
          }
        });
      }
      const dateDominant = dates >= c.nonEmpty * 0.5 && dates > numbers;
      if (!dateDominant || Object.keys(c.dates?.formats ?? {}).length <= 1) {
        add({
          kind: "mixed_types", severity: ratioSeverity(other, c.nonEmpty) === "low" ? "medium" : "high", column: col,
          title: `Mixed data types in ${name}`,
          description: `This column holds more than one kind of value: ${parts}.`,
          affectedRows: other, examples, sampleRows,
          fix: numbers >= c.nonEmpty * 0.5 ? { type: "convert_type", column: col, to: "decimal" } : null,
          note: numbers >= c.nonEmpty * 0.5
            ? "Values that are not numbers stay as they are, so nothing is lost."
            : "There is no single type to convert to. Review the values in the Workspace.",
        });
      }
    }

    if (c.dates && Object.keys(c.dates.formats).length > 1) {
      const distinct = [...new Set(rows.map((r) => r[col]).filter((v) => !blank(v)))];
      const order = detectSlashOrder(distinct);
      const hasSlash = "MM/DD/YYYY or DD/MM/YYYY" in c.dates.formats;
      const minority = c.nonEmpty - Math.max(...Object.values(c.dates.formats));
      add({
        kind: "date_formats", severity: ratioSeverity(minority, c.nonEmpty) === "low" ? "medium" : "high", column: col,
        title: `Inconsistent date formats in ${name}`,
        description: `Dates are written in ${Object.keys(c.dates.formats).length} different formats: ${Object.keys(c.dates.formats).join(", ")}.`,
        affectedRows: minority,
        fix: { type: "normalize_dates", column: col, output: "YYYY-MM-DD", slashOrder: order ?? "mdy" },
        note: hasSlash && order === null
          ? "Some dates such as 03/04/2024 could be day first or month first. Check the date order before applying."
          : undefined,
      });
    }

    const emailLike = /e-?mail/i.test(name) ||
      (c.nonEmpty > 0 && rows.filter((r) => r[col].includes("@")).length >= c.nonEmpty * 0.6);
    if (emailLike) {
      const examples: string[] = [];
      const sampleRows: number[] = [];
      let invalid = 0;
      rows.forEach((r, ri) => {
        const t = r[col].trim();
        if (t === "" || EMAIL.test(t)) return;
        invalid++;
        if (examples.length < 3) examples.push(`"${short(t)}"`);
        if (sampleRows.length < 8) sampleRows.push(ri);
      });
      if (invalid > 0) {
        add({
          kind: "invalid_email", severity: ratioSeverity(invalid, c.nonEmpty) === "low" ? "medium" : "high", column: col,
          title: `Possibly invalid emails in ${name}`,
          description: `${plural(invalid, "value does not", "values do not")} look like an email address.`,
          affectedRows: invalid, examples, sampleRows, fix: null,
          note: "These need the real address, so there is no automatic fix. Find the rows in the Workspace search.",
        });
      }
    }

    if (KEY_NAME.test(name)) {
      const seen = new Set<string>();
      let keyDupes = 0;
      const sampleRows: number[] = [];
      rows.forEach((r, ri) => {
        const v = r[col].trim().toLowerCase();
        if (v === "") return;
        if (seen.has(v)) {
          if (!exactDupes.has(ri)) {
            keyDupes++;
            if (sampleRows.length < 8) sampleRows.push(ri);
          }
        } else seen.add(v);
      });
      if (keyDupes > 0) {
        add({
          kind: "duplicate_key", severity: "medium", column: col,
          title: `Repeated values in ${name}`,
          description: `${plural(keyDupes, "row reuses", "rows reuse")} a value from an earlier row, but the rest of the row is different. Removing them keeps the first row for each value.`,
          affectedRows: keyDupes, sampleRows, fix: { type: "dedupe_rows", columns: [col] },
          note: "Other columns in the removed rows are lost from the cleaned data. Check the preview first.",
        });
      }
    }
  });

  onStep?.(total, total, "Done");
  return issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.affectedRows - a.affectedRows);
}
