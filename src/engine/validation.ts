import { detectIssues, type Issue, type IssueKind, type Severity } from "./issues";
import { profileDataset, type DatasetProfile } from "./profile";
import type { Table } from "./types";
import { classifyValue, parseNumber } from "./values";

export type RuleType = "not_empty" | "unique" | "number_range" | "matches" | "one_of" | "max_length";

export interface ColumnRule {
  id: string;
  /** Column name in the cleaned data. */
  column: string;
  type: RuleType;
  min?: number;
  max?: number;
  pattern?: string;
  values?: string[];
  length?: number;
}

export interface RuleResult {
  rule: ColumnRule;
  label: string;
  checked: number;
  violations: number;
  examples: string[];
  /** First few row numbers (starting at 0) that break the rule. */
  rows: number[];
  error?: string;
}

export function describeRule(r: ColumnRule): string {
  switch (r.type) {
    case "not_empty": return `${r.column} must not be empty`;
    case "unique": return `${r.column} must be unique`;
    case "number_range":
      return r.min !== undefined && r.max !== undefined ? `${r.column} must be a number from ${r.min} to ${r.max}`
        : r.min !== undefined ? `${r.column} must be a number of at least ${r.min}`
        : `${r.column} must be a number of at most ${r.max}`;
    case "matches": return `${r.column} must match the pattern ${r.pattern}`;
    case "one_of": return `${r.column} must be one of ${(r.values ?? []).join(", ")}`;
    case "max_length": return `${r.column} must be at most ${r.length} characters`;
  }
}

const blank = (v: string) => v.trim() === "";
const short = (v: string) => (v.length > 28 ? `${v.slice(0, 27)}...` : v);

/** Checks one rule. Empty cells are ignored except by the "not empty" rule. */
export function evaluateRule(table: Table, rule: ColumnRule): RuleResult {
  const label = describeRule(rule);
  const base: RuleResult = { rule, label, checked: 0, violations: 0, examples: [], rows: [] };
  const c = table.columns.indexOf(rule.column);
  if (c < 0) return { ...base, error: `The column ${rule.column} no longer exists.` };

  let test: (v: string) => boolean;
  if (rule.type === "matches") {
    let re: RegExp;
    try {
      re = new RegExp(rule.pattern ?? "");
    } catch {
      return { ...base, error: "The pattern is not a valid regular expression." };
    }
    test = (v) => re.test(v.trim());
  } else if (rule.type === "number_range") {
    test = (v) => {
      const t = v.trim();
      const k = classifyValue(t);
      if (k !== "integer" && k !== "decimal" && k !== "formatted_number") return false;
      const n = parseNumber(t);
      return (rule.min === undefined || n >= rule.min) && (rule.max === undefined || n <= rule.max);
    };
  } else if (rule.type === "one_of") {
    const allowed = new Set(rule.values ?? []);
    test = (v) => allowed.has(v.trim());
  } else if (rule.type === "max_length") {
    test = (v) => v.length <= (rule.length ?? Infinity);
  } else {
    test = () => true;
  }

  const seen = new Set<string>();
  table.rows.forEach((row, r) => {
    const v = row[c];
    let bad: boolean;
    if (rule.type === "not_empty") {
      base.checked++;
      bad = blank(v);
    } else if (blank(v)) {
      return;
    } else {
      base.checked++;
      if (rule.type === "unique") {
        const k = v.trim();
        bad = seen.has(k);
        seen.add(k);
      } else bad = !test(v);
    }
    if (bad) {
      base.violations++;
      if (base.rows.length < 5) base.rows.push(r);
      if (base.examples.length < 3) base.examples.push(blank(v) ? "(empty)" : `"${short(v.trim())}"`);
    }
  });
  return base;
}

export interface Stats {
  rows: number;
  columns: number;
  missingCells: number;
  duplicateRows: number;
  emptyRows: number;
  emptyColumns: number;
  problems: number;
}

export interface IssueRow {
  key: string;
  kind: IssueKind;
  severity: Severity;
  title: string;
  affectedRows: number;
}

export interface ValidationReport {
  at: number;
  before: Stats;
  after: Stats;
  resolved: IssueRow[];
  remaining: { before: IssueRow; after: IssueRow }[];
  introduced: IssueRow[];
  rules: RuleResult[];
}

const stats = (p: DatasetProfile, issues: Issue[]): Stats => ({
  rows: p.rowCount, columns: p.columnCount, missingCells: p.missingCells, duplicateRows: p.duplicateRows,
  emptyRows: p.emptyRows, emptyColumns: p.emptyColumns, problems: issues.length,
});

/**
 * Runs every quality check on both datasets and compares them.
 * nameMap links original column names to their names in the cleaned data, so a renamed column is not
 * reported as one problem fixed and another one introduced.
 */
export function validateDatasets(
  original: Table,
  cleaned: Table,
  rules: ColumnRule[],
  nameMap: [string, string][],
  onStep?: (done: number, total: number, label: string) => void,
): ValidationReport {
  const total = (original.columns.length + 1) * 2 + (cleaned.columns.length + 1) * 2 + 1;
  let offset = 0;
  const step = (label: string) => (done: number) => onStep?.(offset + done, total, label);

  const bp = profileDataset(original, step("Original data"));
  offset += original.columns.length + 1;
  const bi = detectIssues(original, bp, step("Original data"));
  offset += original.columns.length + 1;
  const ap = profileDataset(cleaned, step("Cleaned data"));
  offset += cleaned.columns.length + 1;
  const ai = detectIssues(cleaned, ap, step("Cleaned data"));
  offset += cleaned.columns.length + 1;
  onStep?.(offset, total, "Column rules");

  const map = new Map(nameMap);
  const row = (i: Issue, columns: string[], mapNames: boolean): IssueRow => {
    const name = i.column === null ? "all" : columns[i.column];
    return {
      key: `${i.kind}:${mapNames ? (map.get(name) ?? name) : name}`,
      kind: i.kind, severity: i.severity, title: i.title, affectedRows: i.affectedRows,
    };
  };
  const before = bi.map((i) => row(i, original.columns, true));
  const after = ai.map((i) => row(i, cleaned.columns, false));
  const afterByKey = new Map(after.map((r) => [r.key, r]));
  const beforeKeys = new Set(before.map((r) => r.key));

  const report: ValidationReport = {
    at: Date.now(),
    before: stats(bp, bi),
    after: stats(ap, ai),
    resolved: before.filter((r) => !afterByKey.has(r.key)),
    remaining: before.filter((r) => afterByKey.has(r.key)).map((r) => ({ before: r, after: afterByKey.get(r.key) as IssueRow })),
    introduced: after.filter((r) => !beforeKeys.has(r.key)),
    rules: rules.map((r) => evaluateRule(cleaned, r)),
  };
  onStep?.(total, total, "Done");
  return report;
}
