import type { Delimiter, Table } from "./types";

export type ExportEncoding = "utf-8" | "utf-8-bom" | "utf-16le" | "windows-1252";

export interface CsvExportOptions {
  delimiter: Delimiter;
  encoding: ExportEncoding;
  includeHeader: boolean;
  lineEnding: "lf" | "crlf";
}

export class ExportError extends Error {
  constructor(public kind: "encoding" | "memory" | "other", message: string) {
    super(message);
  }
}

export function quoteField(value: string, delimiter: string, singleColumn: boolean): string {
  const needs =
    value.includes(delimiter) || value.includes('"') || value.includes("\n") || value.includes("\r") ||
    (singleColumn && value === "");
  return needs ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Serializes the table in pieces so progress can be reported while it runs. */
export function* csvChunks(
  table: Table,
  o: CsvExportOptions,
  chunkRows = 5000,
): Generator<{ text: string; rowsDone: number }> {
  const eol = o.lineEnding === "crlf" ? "\r\n" : "\n";
  const single = table.columns.length === 1;
  const line = (cells: string[]) => cells.map((c) => quoteField(c, o.delimiter, single)).join(o.delimiter) + eol;
  if (o.includeHeader) yield { text: line(table.columns), rowsDone: 0 };
  for (let start = 0; start < table.rows.length; start += chunkRows) {
    const end = Math.min(table.rows.length, start + chunkRows);
    let text = "";
    for (let i = start; i < end; i++) text += line(table.rows[i]);
    yield { text, rowsDone: end };
  }
}

const CP1252_HIGH = [
  0x20ac, -1, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, -1, 0x017d, -1,
  -1, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, -1, 0x017e, 0x0178,
];
const CP1252_REVERSE = new Map<number, number>();
CP1252_HIGH.forEach((cp, i) => cp >= 0 && CP1252_REVERSE.set(cp, 0x80 + i));

function encodeWindows1252(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  const bad = new Set<string>();
  let badCount = 0;
  let n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    let byte: number | undefined;
    if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) byte = cp;
    else byte = CP1252_REVERSE.get(cp);
    if (byte === undefined) {
      badCount++;
      if (bad.size < 5) bad.add(ch);
      continue;
    }
    out[n++] = byte;
  }
  if (badCount > 0) {
    throw new ExportError(
      "encoding",
      `${badCount.toLocaleString()} characters cannot be saved as Windows 1252, for example ${[...bad].join(" ")}. Choose UTF-8 so nothing is lost.`,
    );
  }
  return out.subarray(0, n);
}

function encodeUtf16le(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = c >> 8;
  }
  return out;
}

export function encodeText(text: string, encoding: ExportEncoding): Uint8Array {
  if (encoding === "windows-1252") return encodeWindows1252(text);
  if (encoding === "utf-16le") return encodeUtf16le(text);
  return new TextEncoder().encode(text);
}

const BOM: Record<ExportEncoding, number[]> = {
  "utf-8": [],
  "utf-8-bom": [0xef, 0xbb, 0xbf],
  "utf-16le": [0xff, 0xfe],
  "windows-1252": [],
};

export function encodeCsv(
  table: Table,
  o: CsvExportOptions,
  onProgress?: (rowsDone: number, total: number) => void,
): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array(BOM[o.encoding])];
  for (const chunk of csvChunks(table, o)) {
    parts.push(encodeText(chunk.text, o.encoding));
    onProgress?.(chunk.rowsDone, table.rows.length);
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
