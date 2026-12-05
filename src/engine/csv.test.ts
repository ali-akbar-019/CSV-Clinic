import { describe, expect, it } from "vitest";
import { buildTable, parseRows } from "./csv";
import { detectDelimiter, detectEncoding, detectHeader } from "./detect";

describe("parseRows", () => {
  it("handles quotes, escaped quotes and embedded delimiters", () => {
    const { rows } = parseRows('a,b\n"x, y","say ""hi"""\n', ",");
    expect(rows).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
  });
  it("handles embedded newlines and CRLF", () => {
    const { rows } = parseRows('a,b\r\n"line1\nline2",2\r\n', ",");
    expect(rows).toEqual([["a", "b"], ["line1\nline2", "2"]]);
  });
  it("strips a byte order mark", () => {
    expect(parseRows("\ufeffa,b\n1,2", ",").rows[0]).toEqual(["a", "b"]);
  });
  it("keeps blank lines as rows", () => {
    expect(parseRows("a,b\n\n1,2\n", ",").rows).toHaveLength(3);
  });
  it("flags an unterminated quote without losing data", () => {
    const r = parseRows('a,b\n1,"oops\n2,3', ",");
    expect(r.unterminatedQuote).toBe(true);
    expect(r.rows).toHaveLength(2);
  });
});

describe("buildTable", () => {
  it("pads short rows, counts malformed rows and names blank columns", () => {
    const t = buildTable(parseRows("a,,c\n1,2\n1,2,3,4\n\n", ","), true);
    expect(t.columns).toEqual(["a", "column_2", "c", "column_4"]);
    expect(t.rows[0]).toEqual(["1", "2", "", ""]);
    expect(t.malformedRows).toBe(2);
    expect(t.rows).toHaveLength(3);
  });
  it("uses generated names without a header", () => {
    const t = buildTable(parseRows("1,2\n3,4", ","), false);
    expect(t.columns).toEqual(["column_1", "column_2"]);
    expect(t.rows).toHaveLength(2);
  });
});

describe("detection", () => {
  it("detects semicolons, tabs and pipes", () => {
    expect(detectDelimiter("a;b;c\n1;2;3\n4;5;6")).toBe(";");
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t");
    expect(detectDelimiter("a|b|c\n1|2|3")).toBe("|");
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
  });
  it("is not fooled by commas inside quoted semicolon files", () => {
    expect(detectDelimiter('a;b\n"1,5";2\n"2,5";3')).toBe(";");
  });
  it("detects encodings", () => {
    expect(detectEncoding(new TextEncoder().encode("café"))).toBe("utf-8");
    expect(detectEncoding(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe("windows-1252");
    expect(detectEncoding(new Uint8Array([0xff, 0xfe, 0x61, 0x00]))).toBe("utf-16le");
  });
  it("detects headers", () => {
    expect(detectHeader([["name", "age"], ["Sam", "30"]])).toBe(true);
    expect(detectHeader([["1", "2"], ["3", "4"]])).toBe(false);
  });
});
