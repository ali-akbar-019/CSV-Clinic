import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildTable, parseRows } from "./csv";
import { encodeCsv, type CsvExportOptions } from "./exportCsv";
import { replayOperations } from "./history";
import type { Operation } from "./operations";
import { buildPythonScript } from "./pythonScript";
import { buildRecipe } from "./recipe";
import type { HistoryEntry } from "./history";

const python = spawnSync("python3", ["--version"]).status === 0 ? "python3" : null;

const SOURCE = [
  "customer_id,name,email,city,signup_date,monthly_spend,notes,empty",
  '1, Ali Raza ,ali@example.com,lahore,2024-01-05,"$1,200.50",plain,',
  '2,Sara Khan,sara@example,LAHORE,05/03/2024,20,"has, comma",',
  '3,Omar,,Lahore,25/03/2024,30,"two',
  'lines",',
  "3,Omar,,Lahore,25/03/2024,30,\"two",
  'lines",',
  "4,Zain Ahmed,zain@example.com,karachi,5 Jan 2024,abc,quote \"\"x\"\",",
  "05,Ayesha,,Karachi,05-Jan-2024,45%,,",
  ",,,,,,,",
  "6,Bilal,bilal@example.com,Lahore,Mar 7 2024,7,Zebra,",
  "7,Hina,hina@example.com,Lahore,2024-03-08,10,apple,",
  "",
].join("\n");

const OPS: Operation[] = [
  { type: "trim", columns: [1] },
  { type: "case", columns: [3], mode: "title" },
  { type: "remove_empty_rows" },
  { type: "dedupe_rows", columns: null },
  { type: "convert_type", column: 5, to: "decimal" },
  { type: "normalize_dates", column: 4, output: "YYYY-MM-DD", slashOrder: "dmy" },
  { type: "replace_missing", columns: [2], value: "Unknown" },
  { type: "standardize_categories", column: 3, mapping: { Karachi: "KHI" } },
  { type: "remove_empty_columns" },
  { type: "rename_column", column: 6, name: "comment" },
  { type: "filter_rows", column: 1, condition: "not_contains", value: "zzz" },
  { type: "sort_rows", column: 6, dir: "asc" },
];

describe.skipIf(!python)("python script", () => {
  it("produces the same file as the app", () => {
    const original = buildTable(parseRows(SOURCE, ","), true);
    const replay = replayOperations(original, OPS);
    const states = [original, ...replay.tables];
    const entries: HistoryEntry[] = OPS.map((op, i) => ({
      id: String(i), op, label: op.type, at: 0, summary: replay.summaries[i], warnings: [],
    }));
    const recipe = buildRecipe("it's a test.csv", { encoding: "utf-8", delimiter: ",", hasHeader: true }, entries, states, OPS.length, []);
    const out: CsvExportOptions = { delimiter: ";", encoding: "utf-8", includeHeader: true, lineEnding: "lf" };

    const dir = mkdtempSync(join(tmpdir(), "csvclinic-"));
    writeFileSync(join(dir, "in.csv"), SOURCE);
    writeFileSync(join(dir, "clean.py"), buildPythonScript(recipe, out));
    const run = spawnSync(python as string, [join(dir, "clean.py"), join(dir, "in.csv"), "-o", join(dir, "out.csv")], { encoding: "utf-8" });
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);

    const expected = new TextDecoder().decode(encodeCsv(states[states.length - 1], out));
    expect(readFileSync(join(dir, "out.csv"), "utf-8")).toBe(expected);
  });

  it("refuses to overwrite the input", () => {
    const dir = mkdtempSync(join(tmpdir(), "csvclinic-"));
    const original = buildTable(parseRows("a\n1\n", ","), true);
    const recipe = buildRecipe("a.csv", undefined, [], [original], 0, []);
    writeFileSync(join(dir, "in.csv"), "a\n1\n");
    writeFileSync(join(dir, "clean.py"), buildPythonScript(recipe, { delimiter: ",", encoding: "utf-8", includeHeader: true, lineEnding: "lf" }));
    const run = spawnSync(python as string, [join(dir, "clean.py"), join(dir, "in.csv"), "-o", join(dir, "in.csv")], { encoding: "utf-8" });
    expect(run.status).not.toBe(0);
  });
});
