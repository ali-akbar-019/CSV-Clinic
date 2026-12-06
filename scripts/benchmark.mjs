// Times the engine on generated data. Run from the project root: npm run bench
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(tmpdir(), "csv-clinic-bench.cjs");
await build({ entryPoints: ["scripts/benchmark.ts"], bundle: true, platform: "node", format: "cjs", outfile: out, logLevel: "error" });
const run = spawnSync(process.execPath, ["--max-old-space-size=4096", out], { stdio: "inherit" });
process.exit(run.status ?? 1);
