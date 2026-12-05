import { parseRows } from "./csv";
import type { Delimiter } from "./types";

const CANDIDATES: Delimiter[] = [",", ";", "\t", "|"];
const NUMERIC = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

export function isNumeric(value: string): boolean {
  return NUMERIC.test(value.trim());
}

/** Looks at the byte order mark, then checks whether the sample is valid UTF-8. */
export function detectEncoding(bytes: Uint8Array, truncated = false): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  try {
    // When the sample is cut from a bigger file, tolerate a multibyte character split at the end.
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: truncated });
    return "utf-8";
  } catch {
    return "windows-1252";
  }
}

/** Picks the delimiter that gives the most consistent field count over the first lines. */
export function detectDelimiter(text: string): Delimiter {
  let best: Delimiter = ",";
  let bestScore = 0;
  for (const d of CANDIDATES) {
    const { rows } = parseRows(text, d, { limit: 20 });
    const counts = new Map<number, number>();
    for (const r of rows) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
    let modeWidth = 0;
    let modeCount = 0;
    for (const [w, c] of counts) {
      if (c > modeCount || (c === modeCount && w > modeWidth)) {
        modeWidth = w;
        modeCount = c;
      }
    }
    const score = modeWidth > 1 ? modeCount * 1000 + modeWidth : 0;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/** A first row of non empty, non numeric cells is treated as a header. */
export function detectHeader(rows: string[][]): boolean {
  const first = rows[0];
  if (!first || rows.length < 2) return true;
  return first.every((cell) => cell.trim() !== "" && !isNumeric(cell));
}
