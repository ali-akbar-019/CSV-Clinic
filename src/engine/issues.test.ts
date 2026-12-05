import { describe, expect, it } from "vitest";
import { detectIssues } from "./issues";
import { profileDataset } from "./profile";
import type { Table } from "./types";

const table: Table = {
  columns: ["customer_id", "name", "email", "city", "signup_date", "monthly_spend", "empty_col"],
  rows: [
    ["1", "Ali", "ali@example.com", "Lahore", "2024-01-05", "$10", ""],
    ["2", "Sara ", "sara@example", "lahore", "05/03/2024", "20", ""],
    ["3", "Omar", "", "LAHORE", "25/03/2024", "30", ""],
    ["3", "Omar", "", "LAHORE", "25/03/2024", "30", ""],
    ["4", "Zain", "zain@example.com", "Karachi", "2024-02-02", "40", ""],
    ["", "", "", "", "", "", ""],
  ],
  malformedRows: 0,
  unterminatedQuote: false,
};

describe("detectIssues", () => {
  const issues = detectIssues(table, profileDataset(table));
  const kinds = issues.map((i) => i.kind);

  it("finds the expected problems", () => {
    for (const k of ["duplicate_rows", "empty_rows", "empty_columns", "missing_values", "whitespace", "capitalization",
      "date_formats", "invalid_email", "numbers_as_text"]) {
      expect(kinds).toContain(k);
    }
  });
  it("gives fixes only where one is safe", () => {
    expect(issues.find((i) => i.kind === "invalid_email")?.fix).toBeNull();
    expect(issues.find((i) => i.id === "missing_values:2")?.fix).toBeNull();
    expect(issues.find((i) => i.kind === "duplicate_rows")?.fix).toEqual({ type: "dedupe_rows", columns: null });
  });
  it("builds a capitalization mapping to the most common spelling", () => {
    const cap = issues.find((i) => i.kind === "capitalization")!;
    expect(cap.fix).toMatchObject({ type: "standardize_categories", mapping: { lahore: "LAHORE", Lahore: "LAHORE" } });
  });
  it("flags day first dates as unambiguous", () => {
    const d = issues.find((i) => i.kind === "date_formats")!;
    expect(d.fix).toMatchObject({ slashOrder: "dmy" });
    expect(d.note).toBeUndefined();
  });
  it("sorts high severity first", () => {
    const order = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < issues.length; i++) expect(order[issues[i - 1].severity]).toBeLessThanOrEqual(order[issues[i].severity]);
  });
});
