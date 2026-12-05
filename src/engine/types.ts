export type Delimiter = "," | ";" | "\t" | "|";

export interface Table {
  columns: string[];
  rows: string[][];
  /** Rows whose field count differed from the header. They are padded, never dropped. */
  malformedRows: number;
  /** True when a quoted value was never closed before the end of the file. */
  unterminatedQuote: boolean;
}

export interface ImportOptions {
  encoding: string;
  delimiter: Delimiter;
  hasHeader: boolean;
}

export interface Detection extends ImportOptions {}

export type ImportErrorKind = "encoding" | "memory" | "parse" | "cancelled";

export interface WorkerRequest extends ImportOptions {
  file: File;
}

export type WorkerResponse =
  | { type: "progress"; rows: number }
  | { type: "done"; table: Table }
  | { type: "error"; kind: ImportErrorKind; message: string };
