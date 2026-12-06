import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectIssues } from "../engine/issues";
import { replayOperations } from "../engine/history";
import type { Operation } from "../engine/operations";
import { profileDataset } from "../engine/profile";
import { validateDatasets } from "../engine/validation";
import { SAMPLE_COLUMNS, sampleCsv, sampleTable } from "./sample";

describe("demo dataset", () => {
  const table = sampleTable();
  const issues = detectIssues(table, profileDataset(table));
  const kinds = new Set(issues.map((i) => i.kind));

  it("is deterministic and matches the committed sample file", () => {
    expect(sampleCsv()).toBe(sampleCsv());
    expect(readFileSync(join(__dirname, "../../sample-data/sample_customer_records.csv"), "utf-8")).toBe(sampleCsv());
  });

  it("has the documented columns and size", () => {
    expect(table.columns).toEqual(SAMPLE_COLUMNS);
    expect(table.rows.length).toBe(157);
    expect(table.malformedRows).toBe(0);
  });

  it("contains every problem the demo promises", () => {
    for (const k of ["missing_values", "duplicate_rows", "capitalization", "whitespace", "date_formats", "numbers_as_text", "invalid_email"]) {
      expect(kinds.has(k as never), k).toBe(true);
    }
    expect(issues.find((i) => i.kind === "missing_values" && i.column === 2)).toBeDefined();
  });

  it("only uses reserved example domains for emails", () => {
    for (const r of table.rows) expect(/@(?!@|example(\.|$)|$)/.test(r[2]), r[2]).toBe(false);
  });

  it("can be cleaned end to end with the app's own fixes", () => {
    const ops: Operation[] = [];
    for (const i of issues) if (i.fix && i.kind !== "missing_values") ops.push(i.fix);
    const replay = replayOperations(table, ops);
    const cleaned = replay.tables[replay.tables.length - 1];
    const report = validateDatasets(table, cleaned, [], []);
    const resolved = new Set(report.resolved.map((r) => r.kind));
    for (const k of ["duplicate_rows", "capitalization", "whitespace", "date_formats", "numbers_as_text"]) expect(resolved.has(k as never), k).toBe(true);
    // Emails need real values, so they stay in the Remaining list.
    expect(report.remaining.map((r) => r.after.kind)).toContain("invalid_email");
    expect(cleaned.rows.length).toBe(150);
  });
});
