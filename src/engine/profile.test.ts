import { describe, expect, it } from "vitest";
import { profileDataset } from "./profile";
import { classifyValue, parseDateValue, parseNumber } from "./values";
import type { Table } from "./types";

const t = (columns: string[], rows: string[][]): Table => ({ columns, rows, malformedRows: 0, unterminatedQuote: false });

describe("values", () => {
  it("classifies values", () => {
    expect(classifyValue("42")).toBe("integer");
    expect(classifyValue("3.14")).toBe("decimal");
    expect(classifyValue("$1,200.50")).toBe("formatted_number");
    expect(classifyValue("45%")).toBe("formatted_number");
    expect(classifyValue("Yes")).toBe("boolean");
    expect(classifyValue("2024-03-05")).toBe("date");
    expect(classifyValue("5 Jan 2024")).toBe("date");
    expect(classifyValue("05-Jan-2024")).toBe("date");
    expect(classifyValue("Jan 5, 2024")).toBe("date");
    expect(classifyValue("13/45/2024")).toBe("text");
    expect(classifyValue("hello")).toBe("text");
  });
  it("parses numbers and dates", () => {
    expect(parseNumber("$1,200.50")).toBe(1200.5);
    expect(parseNumber("(50)")).toBe(-50);
    expect(parseDateValue("25/03/2024", "dmy")?.format).toContain("DD/MM");
    expect(parseDateValue("2024-02-30")).toBeNull();
  });
});

describe("profileDataset", () => {
  const table = t(
    ["id", "city", "joined", "spend", "note"],
    [
      ["1", "Lahore", "2024-01-05", "$10", "a"],
      ["2", " lahore", "05/03/2024", "20", ""],
      ["3", "Lahore", "25/03/2024", "30", ""],
      ["3", "Lahore", "25/03/2024", "30", ""],
      ["", "", "", "", ""],
      ["x", "Karachi", "bad", "", ""],
    ],
  );
  const p = profileDataset(table);

  it("computes dataset summary", () => {
    expect(p.rowCount).toBe(6);
    expect(p.emptyRows).toBe(1);
    expect(p.duplicateRows).toBe(1);
    expect(p.missingCells).toBe(p.columns.reduce((s, c) => s + c.missing, 0));
  });
  it("detects types", () => {
    const types = p.columns.map((c) => c.type);
    expect(types).toEqual(["mixed", "text", "mixed", "formatted_number", "text"]);
  });
  it("counts values and padding", () => {
    const city = p.columns[1];
    expect(city.unique).toBe(3);
    expect(city.paddedCells).toBe(1);
    expect(city.topValues[0]).toEqual({ value: "Lahore", count: 3 });
  });
  it("computes numeric stats", () => {
    const spend = p.columns[3].numeric!;
    expect([spend.min, spend.max, spend.median]).toEqual([10, 30, 25]);
  });
  it("reports date formats and range", () => {
    const d = p.columns[2];
    expect(d.typeCounts.date).toBe(4);
    expect(Object.keys(d.typeCounts)).toContain("text");
  });
  it("reports progress", () => {
    const steps: number[] = [];
    profileDataset(table, (done) => steps.push(done));
    expect(steps[steps.length - 1]).toBe(table.columns.length + 1);
  });
});
