// Rewrites sample-data/sample_customer_records.csv from src/demo/sample.ts.
// Run from the project root: node scripts/generate-sample.mjs
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(tmpdir(), "csv-clinic-sample.cjs");
await build({ entryPoints: ["src/demo/sample.ts"], bundle: true, platform: "node", format: "cjs", outfile: out, logLevel: "error" });
const { sampleCsv } = createRequire(import.meta.url)(out);
writeFileSync("sample-data/sample_customer_records.csv", sampleCsv());
console.log("Wrote sample-data/sample_customer_records.csv");
