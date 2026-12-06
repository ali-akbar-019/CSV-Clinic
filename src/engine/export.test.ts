import { describe, expect, it } from "vitest";
import { encodeCsv, ExportError, quoteField, type CsvExportOptions } from "./exportCsv";
import { parseRows, buildTable } from "./csv";
import type { Table } from "./types";

const t = (columns: string[], rows: string[][]): Table => ({ columns, rows, malformedRows: 0, unterminatedQuote: false });
const opts: CsvExportOptions = { delimiter: ",", encoding: "utf-8", includeHeader: true, lineEnding: "lf" };
const text = (table: Table, o: Partial<CsvExportOptions> = {}) => new TextDecoder().decode(encodeCsv(table, { ...opts, ...o }));

describe("csv export", () => {
  it("quotes only when needed", () => {
    expect(quoteField("plain", ",", false)).toBe("plain");
    expect(quoteField("a,b", ",", false)).toBe('"a,b"');
    expect(quoteField('say "hi"', ",", false)).toBe('"say ""hi"""');
    expect(quoteField("line\nbreak", ",", false)).toBe('"line\nbreak"');
    expect(quoteField("", ",", true)).toBe('""');
  });

  it("writes header, delimiter and line endings", () => {
    const table = t(["a", "b"], [["1", "x;y"], ["2", ""]]);
    expect(text(table, { delimiter: ";", lineEnding: "crlf" })).toBe('a;b\r\n1;"x;y"\r\n2;\r\n');
    expect(text(table, { includeHeader: false })).toBe("1,x;y\n2,\n");
  });

  it("round trips through the importer, including awkward values", () => {
    const table = t(["name", "note"], [["Ali", 'He said "hi", then left'], ["Sara", "two\nlines"], ["", " padded "]]);
    const back = buildTable(parseRows(text(table), ","), true);
    expect(back.columns).toEqual(table.columns);
    expect(back.rows).toEqual(table.rows);
  });

  it("writes byte order marks and other encodings", () => {
    const table = t(["a"], [["café"]]);
    const bom = encodeCsv(table, { ...opts, encoding: "utf-8-bom" });
    expect([...bom.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const u16 = encodeCsv(table, { ...opts, encoding: "utf-16le" });
    expect([...u16.slice(0, 2)]).toEqual([0xff, 0xfe]);
    expect(new TextDecoder("utf-16le").decode(u16.slice(2))).toBe("a\ncafé\n");
    const w = encodeCsv(table, { ...opts, encoding: "windows-1252" });
    expect(w[w.length - 2]).toBe(0xe9);
  });

  it("refuses to drop characters that the encoding cannot hold", () => {
    expect(() => encodeCsv(t(["a"], [["Ω"]]), { ...opts, encoding: "windows-1252" })).toThrow(ExportError);
    expect(encodeCsv(t(["a"], [["€"]]), { ...opts, encoding: "windows-1252" })).toContain(0x80);
  });

  it("reports real progress", () => {
    const rows = Array.from({ length: 12000 }, (_, i) => [String(i)]);
    const seen: number[] = [];
    encodeCsv(t(["n"], rows), opts, (done, total) => seen.push(done / total));
    expect(seen[seen.length - 1]).toBe(1);
    expect(seen.length).toBeGreaterThan(2);
  });
});
