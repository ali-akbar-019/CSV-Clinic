import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TOUR_STEPS } from "./steps";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(f) && !/\.test\./.test(f) && f !== "steps.ts" ? [readFileSync(p, "utf-8")] : [];
  });
}

describe("guided demo script", () => {
  const stepsSource = readFileSync(join(__dirname, "steps.ts"), "utf-8");
  const app = sources(join(__dirname, ".."));

  it("has unique ids and known routes", () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of TOUR_STEPS) expect(["/", "/workspace", "/profile", "/studio", "/history", "/export"]).toContain(s.route);
  });

  it("follows the interface copy rules", () => {
    for (const s of TOUR_STEPS) {
      for (const t of [s.title, s.text]) {
        expect(t, t).not.toMatch(/[\u2013\u2014]/);
        expect(t, t).not.toMatch(/ - /);
      }
    }
  });

  it("only uses controls that exist in the app", () => {
    const used = new Set([...stepsSource.matchAll(/data-tour(?:="|\\?=")([a-z-]+)[":]/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(10);
    for (const name of used) {
      const found = app.some((src) => src.includes(`data-tour="${name}"`) || src.includes(`data-tour={\`${name}:`));
      expect(found, `data-tour="${name}" is not in the app`).toBe(true);
    }
  });

  it("only selects problems the demo data really has", async () => {
    const { sampleTable } = await import("../demo/sample");
    const { detectIssues } = await import("../engine/issues");
    const { profileDataset } = await import("../engine/profile");
    const table = sampleTable();
    const ids = new Set(detectIssues(table, profileDataset(table)).map((i) => i.id));
    for (const m of stepsSource.matchAll(/"([a-z_]+:(?:\d+|all))"/g)) expect(ids.has(m[1]), m[1]).toBe(true);
  });
});
