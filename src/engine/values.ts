export type ValueClass = "integer" | "decimal" | "formatted_number" | "boolean" | "date" | "text";

const INTEGER = /^[-+]?\d+$/;
const DECIMAL = /^[-+]?(\d+\.\d*|\.\d+)(e[-+]?\d+)?$/i;
const FORMATTED = /^(?:[-+(]?[$€£¥₹]\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?\)?|[-+(]?[$€£¥₹]\s?\d+(?:\.\d+)?\)?|[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[-+]?\d+(?:\.\d+)?\s?%)$/;
const BOOLEAN = /^(true|false|yes|no)$/i;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export type SlashOrder = "dmy" | "mdy";

export interface ParsedDate {
  time: number;
  format: string;
}

function monthIndex(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase());
}

function make(y: number, m: number, d: number): number | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = Date.UTC(y, m - 1, d);
  const check = new Date(t);
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d ? t : null;
}

export const SLASH_FORMAT = "MM/DD/YYYY or DD/MM/YYYY";

/** Parses the date formats CSV Clinic knows about. Returns null for anything else. */
export function parseDateValue(raw: string, slashOrder: SlashOrder = "mdy"): ParsedDate | null {
  const v = raw.trim();
  let m: RegExpMatchArray | null;

  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/))) {
    const t = make(+m[1], +m[2], +m[3]);
    return t === null ? null : { time: t, format: "YYYY-MM-DD" };
  }
  if ((m = v.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/))) {
    const t = make(+m[1], +m[2], +m[3]);
    return t === null ? null : { time: t, format: "YYYY/MM/DD" };
  }
  if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    const [a, b, y] = [+m[1], +m[2], +m[3]];
    const primary = slashOrder === "dmy" ? make(y, b, a) : make(y, a, b);
    const either = primary ?? (slashOrder === "dmy" ? make(y, a, b) : make(y, b, a));
    return either === null ? null : { time: primary ?? either, format: SLASH_FORMAT };
  }
  if ((m = v.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/))) {
    const t = make(+m[3], +m[2], +m[1]);
    return t === null ? null : { time: t, format: "DD-MM-YYYY" };
  }
  if ((m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) {
    const t = make(+m[3], +m[2], +m[1]);
    return t === null ? null : { time: t, format: "DD.MM.YYYY" };
  }
  if ((m = v.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})\.?[ ,-]+(\d{4})$/))) {
    const mi = monthIndex(m[2]);
    const t = mi < 0 ? null : make(+m[3], mi + 1, +m[1]);
    return t === null ? null : { time: t, format: "D Mon YYYY" };
  }
  if ((m = v.match(/^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/))) {
    const mi = monthIndex(m[1]);
    const t = mi < 0 ? null : make(+m[3], mi + 1, +m[2]);
    return t === null ? null : { time: t, format: "Mon D, YYYY" };
  }
  return null;
}

/** Looks for a slash date that can only be day first or month first. Null when nothing settles it. */
export function detectSlashOrder(values: Iterable<string>): SlashOrder | null {
  for (const raw of values) {
    const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/\d{4}$/);
    if (!m) continue;
    if (+m[1] > 12 && +m[2] <= 12) return "dmy";
    if (+m[2] > 12 && +m[1] <= 12) return "mdy";
  }
  return null;
}

/** Same as detectSlashOrder but defaults to month first. */
export function inferSlashOrder(values: Iterable<string>): SlashOrder {
  return detectSlashOrder(values) ?? "mdy";
}

export function classifyValue(raw: string): ValueClass {
  const v = raw.trim();
  if (INTEGER.test(v)) return "integer";
  if (DECIMAL.test(v)) return "decimal";
  if (BOOLEAN.test(v)) return "boolean";
  if (parseDateValue(v) !== null) return "date";
  if (FORMATTED.test(v)) return "formatted_number";
  return "text";
}

export function parseNumber(raw: string): number {
  const v = raw.trim();
  const negative = /^\(.*\)$/.test(v) || v.startsWith("-");
  const n = Number(v.replace(/[^0-9.eE]/g, "").replace(/^e/i, ""));
  return negative ? -Math.abs(n) : n;
}

export function formatDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
