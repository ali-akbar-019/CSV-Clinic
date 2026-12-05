import type { Table } from "./types";

export interface ParseResult {
  rows: string[][];
  unterminatedQuote: boolean;
}

interface ParseOptions {
  limit?: number;
  onProgress?: (rowsSoFar: number) => void;
}

/**
 * RFC 4180 style parser. Handles quoted fields, escaped quotes, embedded
 * delimiters and newlines, CRLF, LF, CR and a leading byte order mark.
 * Blank lines are kept as rows with one empty field so nothing is lost.
 */
export function parseRows(text: string, delimiter: string, opts: ParseOptions = {}): ParseResult {
  const rows: string[][] = [];
  const limit = opts.limit ?? Infinity;
  const n = text.length;
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  const endRow = () => {
    row.push(field);
    field = "";
    rows.push(row);
    row = [];
    if (opts.onProgress && rows.length % 5000 === 0) opts.onProgress(rows.length);
  };

  while (i < n) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        field += c;
        i++;
      }
      continue;
    }
    if (c === '"' && field === "") {
      inQuotes = true;
      i++;
    } else if (c === delimiter) {
      row.push(field);
      field = "";
      i++;
    } else if (c === "\n" || c === "\r") {
      endRow();
      if (c === "\r" && text[i + 1] === "\n") i++;
      i++;
      if (rows.length >= limit) return { rows, unterminatedQuote: false };
    } else {
      field += c;
      i++;
    }
  }
  const unterminatedQuote = inQuotes;
  if (field !== "" || row.length > 0) endRow();
  return { rows, unterminatedQuote };
}

function isBlankRow(r: string[]): boolean {
  return r.length === 1 && r[0] === "";
}

export function buildTable(parsed: ParseResult, hasHeader: boolean): Table {
  const { rows, unterminatedQuote } = parsed;
  const expected = rows[0]?.length ?? 0;
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const body = hasHeader ? rows.slice(1) : rows;

  let malformedRows = 0;
  const data = body.map((r) => {
    if (r.length !== expected && !isBlankRow(r)) malformedRows++;
    if (r.length === width) return r;
    return r.concat(new Array<string>(width - r.length).fill(""));
  });

  const header = hasHeader ? (rows[0] ?? []) : [];
  const columns = Array.from({ length: width }, (_, i) => {
    const name = header[i];
    return name !== undefined && name.trim() !== "" ? name : `column_${i + 1}`;
  });

  return { columns, rows: data, malformedRows, unterminatedQuote };
}
