import { buildTable, parseRows } from "../src/engine/csv";
import { encodeCsv } from "../src/engine/exportCsv";
import { detectIssues } from "../src/engine/issues";
import { applyOperation } from "../src/engine/operations";
import { profileDataset } from "../src/engine/profile";
import { sampleRows, SAMPLE_COLUMNS } from "../src/demo/sample";
import { quoteField } from "../src/engine/exportCsv";

const sizes = [10_000, 100_000, 500_000];
const base = sampleRows();
const ms = (t: number) => `${Math.round(performance.now() - t)} ms`;

console.log("rows,parse,profile,detect issues,trim all columns,dedupe,csv export");
for (const n of sizes) {
  const rows: string[][] = [];
  for (let i = 0; i < n; i++) {
    const r = base[i % base.length].slice();
    r[0] = `C${i}`;
    rows.push(r);
  }
  const line = (c: string[]) => c.map((v) => quoteField(v, ",", false)).join(",") + "\n";
  const text = line(SAMPLE_COLUMNS) + rows.map(line).join("");

  let t = performance.now();
  const table = buildTable(parseRows(text, ","), true);
  const parse = ms(t);
  t = performance.now();
  const profile = profileDataset(table);
  const prof = ms(t);
  t = performance.now();
  detectIssues(table, profile);
  const det = ms(t);
  t = performance.now();
  applyOperation(table, { type: "trim", columns: [0, 1, 2, 3, 4, 5, 6] });
  const trim = ms(t);
  t = performance.now();
  applyOperation(table, { type: "dedupe_rows", columns: null });
  const dedupe = ms(t);
  t = performance.now();
  encodeCsv(table, { delimiter: ",", encoding: "utf-8", includeHeader: true, lineEnding: "lf" });
  const exp = ms(t);
  console.log(`${n},${parse},${prof},${det},${trim},${dedupe},${exp}`);
}
