// Plays the guided demo in a real browser and saves the README screenshots.
// Run from the project root: npm run screenshots
//
// First time only: npx playwright install chromium
// To use another browser, set CHROME_PATH to its executable.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { build, preview } from "vite";

const OUT = "docs/screenshots";
const PORT = 4173;

// Demo step id to file name. The first scene of that step is captured.
const SHOTS = {
  "workspace-sort": "workspace",
  "profile-dates": "data-profile",
  "fix-capitalization": "cleaning-studio",
  history: "history",
  rules: "export",
};

mkdirSync(OUT, { recursive: true });
await build({ logLevel: "error" });
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: "error" });

const executablePath = process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const problems = [];
page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
page.on("console", (m) => m.type() === "error" && problems.push(`console error: ${m.text()}`));

const saved = [];
// Called by the demo at each scene. The demo waits for this to finish, so every picture shows a settled screen.
await page.exposeFunction("__tourReady", async (id, n) => {
  const name = SHOTS[id];
  if (name && n === 1) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    saved.push(`${name}.png`);
    console.log(`saved ${name}.png (step ${id})`);
  }
});

try {
  await page.goto(`http://localhost:${PORT}/`);
  // Pictures for the docs have no caption panel and no highlight ring.
  await page.evaluate(() => { document.body.dataset.tourCapture = "1"; });
  await page.waitForSelector('[data-tour="demo-card"]');
  await page.screenshot({ path: `${OUT}/home.png` });
  saved.push("home.png");
  console.log("saved home.png");

  await page.getByRole("button", { name: "Play guided demo" }).click();
  await page.getByText("That is the whole flow").waitFor({ timeout: 10 * 60_000 });
} finally {
  await browser.close();
  await server.close();
}

if (problems.length) console.log(`\nBrowser reported ${problems.length} problem(s):\n${problems.join("\n")}`);
const missing = ["home.png", ...Object.values(SHOTS).map((n) => `${n}.png`)].filter((f) => !saved.includes(f));
if (missing.length) {
  console.error(`Missing: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`\nDone. ${saved.length} screenshots are in ${OUT}/`);
