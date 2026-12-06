import type { CsvExportOptions } from "./exportCsv";
import type { Recipe } from "./recipe";

const PY_ENCODING: Record<string, string> = {
  "utf-8": "utf-8",
  "utf-8-bom": "utf-8-bom",
  "utf-16le": "utf-16-le",
  "windows-1252": "cp1252",
};

/** Keeps the recipe safe inside a Python raw string: ASCII only, no single quotes. */
function safeJson(value: unknown): string {
  return JSON.stringify(value, null, 2)
    .replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))
    .replace(/'/g, "\\u0027");
}

/**
 * A standard library only Python script that repeats the recipe on any CSV with the same columns.
 * It follows the same rules as the app, so the result matches what you saw in the preview.
 */
export function buildPythonScript(recipe: Recipe, out: CsvExportOptions): string {
  const inputEnc = PY_ENCODING[recipe.source.encoding] ?? recipe.source.encoding;
  const exportJson = safeJson({
    encoding: PY_ENCODING[out.encoding] ?? "utf-8",
    delimiter: out.delimiter,
    include_header: out.includeHeader,
    line_ending: out.lineEnding === "crlf" ? "\r\n" : "\n",
  });
  return String.raw`#!/usr/bin/env python3
"""
Cleaning script made by ${recipe.app} on ${recipe.createdAt.slice(0, 10)}.
Source file: ${recipe.source.name.replace(/[^\x20-\x7e]/g, "?")}

Repeats ${recipe.steps.length} cleaning step(s). Needs Python 3.8 or newer and no extra packages.

Usage:
    python clean_data.py input.csv
    python clean_data.py input.csv -o cleaned.csv

The input file is never changed. Sorting uses a simple natural order, so accented text
may sort slightly differently from the app.
"""
import argparse
import csv
import io
import json
import os
import re
import sys
import unicodedata
from datetime import date
from functools import cmp_to_key

RECIPE = json.loads(r'''${safeJson(recipe)}''')
EXPORT = json.loads(r'''${exportJson}''')
INPUT_ENCODING = "${inputEnc}"
INPUT_DELIMITER = json.loads(r'''${safeJson(recipe.source.delimiter)}''')
INPUT_HAS_HEADER = ${recipe.source.hasHeader ? "True" : "False"}

WS = " \t\n\r\x0b\x0c\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

INTEGER = re.compile(r"^[-+]?[0-9]+$")
DECIMAL = re.compile(r"^[-+]?([0-9]+\.[0-9]*|\.[0-9]+)(e[-+]?[0-9]+)?$", re.I)
NUMERIC = re.compile(r"^[-+]?([0-9]+\.?[0-9]*|\.[0-9]+)(e[-+]?[0-9]+)?$", re.I)
BOOLEAN = re.compile(r"^(true|false|yes|no)$", re.I)
FORMATTED = re.compile(
    r"^(?:[-+(]?[$€£¥₹]\s?[0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?\)?"
    r"|[-+(]?[$€£¥₹]\s?[0-9]+(?:\.[0-9]+)?\)?"
    r"|[-+]?[0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?"
    r"|[-+]?[0-9]+(?:\.[0-9]+)?\s?%)$"
)
ISO = re.compile(r"^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:[T ][0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?(?:\.[0-9]+)?Z?)?$")
YMD_SLASH = re.compile(r"^([0-9]{4})/([0-9]{1,2})/([0-9]{1,2})$")
SLASH = re.compile(r"^([0-9]{1,2})/([0-9]{1,2})/([0-9]{4})$")
DASH = re.compile(r"^([0-9]{1,2})-([0-9]{1,2})-([0-9]{4})$")
DOT = re.compile(r"^([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{4})$")
TEXT_DMY = re.compile(r"^([0-9]{1,2})[ -]([A-Za-z]{3,9})\.?[ ,-]+([0-9]{4})$")
TEXT_MDY = re.compile(r"^([A-Za-z]{3,9})\.? ([0-9]{1,2}),? ([0-9]{4})$")


def trim(s):
    return s.strip(WS)


def blank(s):
    return trim(s) == ""


def make_date(y, m, d):
    try:
        return date(y, m, d)
    except ValueError:
        return None


def month_number(name):
    key = name[:3].lower()
    return MONTHS.index(key) + 1 if key in MONTHS else 0


def parse_date(raw, slash_order="mdy"):
    v = trim(raw)
    m = ISO.match(v)
    if m:
        return make_date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = YMD_SLASH.match(v)
    if m:
        return make_date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = SLASH.match(v)
    if m:
        a, b, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if slash_order == "dmy":
            return make_date(y, b, a) or make_date(y, a, b)
        return make_date(y, a, b) or make_date(y, b, a)
    m = DASH.match(v)
    if m:
        return make_date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    m = DOT.match(v)
    if m:
        return make_date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    m = TEXT_DMY.match(v)
    if m:
        mo = month_number(m.group(2))
        return make_date(int(m.group(3)), mo, int(m.group(1))) if mo else None
    m = TEXT_MDY.match(v)
    if m:
        mo = month_number(m.group(1))
        return make_date(int(m.group(3)), mo, int(m.group(2))) if mo else None
    return None


def classify(raw):
    v = trim(raw)
    if INTEGER.match(v):
        return "integer"
    if DECIMAL.match(v):
        return "decimal"
    if BOOLEAN.match(v):
        return "boolean"
    if parse_date(v) is not None:
        return "date"
    if FORMATTED.match(v):
        return "formatted_number"
    return "text"


def parse_number(raw):
    v = trim(raw)
    negative = (v.startswith("(") and v.endswith(")")) or v.startswith("-")
    digits = re.sub(r"[^0-9.eE]", "", v)
    digits = re.sub(r"^[eE]", "", digits)
    try:
        n = float(digits)
    except ValueError:
        return float("nan")
    return -abs(n) if negative else n


def number_text(n):
    if n == int(n) and abs(n) < 1e21:
        return str(int(n))
    return repr(n)


def convert_number(v, integer_only):
    t = trim(v)
    if t == "":
        return v
    if classify(t) not in ("integer", "decimal", "formatted_number"):
        return None
    if t.endswith("%"):
        return None
    if re.match(r"^[-+]?0[0-9]", t):
        return None
    n = parse_number(t)
    if n != n or n in (float("inf"), float("-inf")):
        return None
    if integer_only and n != int(n):
        return None
    return number_text(n)


def title_case(v):
    return re.sub(r"(^|[\s-])([^\W\d_])", lambda m: m.group(1) + m.group(2).upper(), v.lower())


def format_date(d, output):
    if output == "DD/MM/YYYY":
        return "%02d/%02d/%04d" % (d.day, d.month, d.year)
    if output == "MM/DD/YYYY":
        return "%02d/%02d/%04d" % (d.month, d.day, d.year)
    return "%04d-%02d-%02d" % (d.year, d.month, d.day)


def matches(value, condition, target):
    v = trim(value).lower()
    t = trim(target).lower()
    if condition == "equals":
        return v == t
    if condition == "not_equals":
        return v != t
    if condition == "contains":
        return t in v
    if condition == "not_contains":
        return t not in v
    if condition == "is_empty":
        return v == ""
    return v != ""


def natural_key(s):
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).casefold()
    return [(0, int(p), "") if p.isdigit() else (1, 0, p) for p in re.split(r"([0-9]+)", s) if p != ""]


def compare_values(a, b):
    if a == "" and b == "":
        return 0
    if a == "":
        return 1
    if b == "":
        return -1
    if NUMERIC.match(trim(a)) and NUMERIC.match(trim(b)):
        x, y = float(trim(a)), float(trim(b))
        return (x > y) - (x < y)
    ka, kb = natural_key(a), natural_key(b)
    return (ka > kb) - (ka < kb)


def column_index(columns, name):
    if name not in columns:
        raise SystemExit("Column not found: %s" % name)
    return columns.index(name)


def apply_step(columns, rows, op):
    kind = op["type"]

    def indexes(names):
        return sorted(set(column_index(columns, n) for n in names))

    def map_cells(cols, fn):
        cs = set(cols)
        return [[fn(v) if i in cs else v for i, v in enumerate(r)] for r in rows]

    if kind == "trim":
        return columns, map_cells(indexes(op["columns"]), trim)
    if kind == "case":
        mode = op["mode"]
        fn = (lambda v: v.lower()) if mode == "lower" else (lambda v: v.upper()) if mode == "upper" else title_case
        return columns, map_cells(indexes(op["columns"]), fn)
    if kind == "dedupe_rows":
        cols = [column_index(columns, n) for n in op["columns"]] if op.get("columns") else None
        seen, kept = set(), []
        for r in rows:
            key = [r[c] for c in (cols if cols else range(len(r)))]
            if all(blank(k) for k in key):
                kept.append(r)
                continue
            k = "\u0001".join(key)
            if k in seen:
                continue
            seen.add(k)
            kept.append(r)
        return columns, kept
    if kind == "remove_empty_rows":
        return columns, [r for r in rows if not all(blank(v) for v in r)]
    if kind == "remove_empty_columns":
        keep = [i for i in range(len(columns)) if not all(blank(r[i]) for r in rows)]
        return [columns[i] for i in keep], [[r[i] for i in keep] for r in rows]
    if kind == "replace_missing":
        value = op["value"]
        return columns, map_cells(indexes(op["columns"]), lambda v: value if blank(v) else v)
    if kind == "convert_type":
        target = op["to"]

        def convert(v):
            if blank(v):
                return v
            if target == "boolean":
                t = trim(v).lower()
                if t in ("true", "yes", "1"):
                    return "true"
                if t in ("false", "no", "0"):
                    return "false"
                return v
            out = convert_number(v, target == "integer")
            return v if out is None else out

        return columns, map_cells([column_index(columns, op["column"])], convert)
    if kind == "normalize_dates":
        def normalize(v):
            if blank(v):
                return v
            d = parse_date(v, op["slashOrder"])
            return v if d is None else format_date(d, op["output"])

        return columns, map_cells([column_index(columns, op["column"])], normalize)
    if kind == "rename_column":
        i = column_index(columns, op["column"])
        name = trim(op["name"])
        if name == "" or name == columns[i]:
            return columns, rows
        return [name if j == i else c for j, c in enumerate(columns)], rows
    if kind == "standardize_categories":
        mapping = op["mapping"]
        return columns, map_cells([column_index(columns, op["column"])], lambda v: mapping.get(v, v))
    if kind == "filter_rows":
        c = column_index(columns, op["column"])
        return columns, [r for r in rows if matches(r[c], op["condition"], op["value"])]
    if kind == "sort_rows":
        c = column_index(columns, op["column"])
        sign = 1 if op["dir"] == "asc" else -1

        def cmp(a, b):
            x, y = rows[a][c], rows[b][c]
            if blank(x) or blank(y):
                return compare_values(x, y) or (a - b)
            return (sign * compare_values(x, y)) or (a - b)

        order = sorted(range(len(rows)), key=cmp_to_key(cmp))
        return columns, [rows[i] for i in order]
    raise SystemExit("Unknown step type: %s" % kind)


def read_table(path, encoding, delimiter, has_header):
    with open(path, "rb") as f:
        text = f.read().decode(encoding)
    if text.startswith("\ufeff"):
        text = text[1:]
    csv.field_size_limit(sys.maxsize)
    parsed = [r if r else [""] for r in csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)]
    width = max((len(r) for r in parsed), default=0)
    header = parsed[0] if has_header and parsed else []
    body = parsed[1:] if has_header else parsed
    body = [r + [""] * (width - len(r)) for r in body]
    columns = [header[i] if i < len(header) and trim(header[i]) != "" else "column_%d" % (i + 1) for i in range(width)]
    return columns, body


def quote_field(v, delimiter, single):
    if delimiter in v or '"' in v or "\n" in v or "\r" in v or (single and v == ""):
        return '"' + v.replace('"', '""') + '"'
    return v


def write_table(path, columns, rows, encoding, delimiter, include_header, eol):
    single = len(columns) == 1

    def line(cells):
        return delimiter.join(quote_field(c, delimiter, single) for c in cells) + eol

    text = ("" if not include_header else line(columns)) + "".join(line(r) for r in rows)
    bom = {"utf-8-bom": b"\xef\xbb\xbf", "utf-16-le": b"\xff\xfe"}.get(encoding, b"")
    codec = "utf-8" if encoding == "utf-8-bom" else encoding
    with open(path, "wb") as f:
        f.write(bom + text.encode(codec))


def main():
    p = argparse.ArgumentParser(description="Repeat the cleaning steps from CSV Clinic.")
    p.add_argument("input", help="CSV file to clean")
    p.add_argument("-o", "--output", help="where to save the result (default: next to the input)")
    p.add_argument("--input-encoding", default=INPUT_ENCODING)
    p.add_argument("--input-delimiter", default=INPUT_DELIMITER)
    p.add_argument("--no-input-header", action="store_true", help="the first row is data, not column names")
    args = p.parse_args()

    output = args.output or os.path.splitext(args.input)[0] + "_cleaned.csv"
    if os.path.abspath(output) == os.path.abspath(args.input):
        raise SystemExit("The output file must be different from the input file.")

    has_header = INPUT_HAS_HEADER and not args.no_input_header
    columns, rows = read_table(args.input, args.input_encoding, args.input_delimiter, has_header)
    start_rows = len(rows)
    for number, step in enumerate(RECIPE["steps"], 1):
        columns, rows = apply_step(columns, rows, step["operation"])
        print("Step %d: %s" % (number, step["description"]))
    write_table(output, columns, rows, EXPORT["encoding"], EXPORT["delimiter"], EXPORT["include_header"], EXPORT["line_ending"])
    print("Read %d rows, wrote %d rows and %d columns to %s" % (start_rows, len(rows), len(columns), output))


if __name__ == "__main__":
    main()
`;
}
