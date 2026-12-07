# CSV Clinic

Understand your data. Clean it with confidence.

[![CI](https://github.com/ali-akbar-019/csv-clinic/actions/workflows/ci.yml/badge.svg)](https://github.com/ali-akbar-019/csv-clinic/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-C45F38.svg)](LICENSE)

CSV Clinic is a local first app that helps you inspect, understand, clean, validate and export messy CSV files.
It finds common data quality problems, explains what is wrong, shows exactly how each fix would change your data, and
lets you apply, undo and repeat every step. Your original file is never modified, and your data never leaves your computer.

Built by Ali Akbar.

## Try it

Live demo: https://ali-akbar-019.github.io/csv-clinic/ (publish it with the GitHub Pages workflow, see below).

Two ways to use the demo, both on the Home page:

- **Play guided demo** runs the whole flow for you on the real app: import, profile, preview, apply, undo, validate and
  export. Captions explain each step. You can pause, skip ahead or stop at any time.
- **Open demo** loads the same data so you can try everything yourself.

The demo uses a fictional customer list with deliberate problems and the same code as a real import. It works offline and
never writes to your computer.

## Screenshots

| Home | Workspace | Data Profile |
|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Workspace](docs/screenshots/workspace.png) | ![Data Profile](docs/screenshots/data-profile.png) |

| Cleaning Studio | History | Export and validation |
|---|---|---|
| ![Cleaning Studio](docs/screenshots/cleaning-studio.png) | ![History](docs/screenshots/history.png) | ![Export](docs/screenshots/export.png) |

These images are captured automatically by playing the guided demo. See [docs/screenshots/README.md](docs/screenshots/README.md).

## What it does

| Step | What you get |
|---|---|
| Import | File picker or drag and drop, encoding, delimiter and header detection with manual override, and a preview before importing |
| Inspect | Row and column counts, detected column types, missing and unique values, repeated values, numeric and date ranges, common values and distributions |
| Understand | A list of detected problems with a severity, the affected rows, examples and a suggested fix when a safe one exists |
| Preview | A before and after view with changed cells highlighted, counts of what will change, and warnings. Nothing changes until you apply |
| Clean | 12 operations: trim, capitalization, duplicates, empty rows and columns, missing values, type conversion, dates, rename, categories, filter, sort |
| Validate | Every check runs again on the cleaned data and is compared with the original. Add your own column rules |
| Export | Cleaned CSV (delimiter, encoding, header, line endings), a recipe in JSON, a history log, and a Python script that repeats the cleaning |

Problems it detects: missing values, duplicate rows, repeated values in ID and email columns, extra spaces, inconsistent
capitalization, mixed data types, numbers stored as text, inconsistent date formats, possibly invalid emails, empty rows
and columns, and rows with an unexpected number of fields.

## Safety rules

- The original data is immutable. Cleaning always works on a copy.
- Every change is previewed first, recorded in History, and can be undone, redone or removed.
- Conversions never destroy values. Anything that cannot be converted stays as it was, and you are told how many.
- Values with leading zeros, such as IDs, are not turned into numbers.
- An export that cannot be written without losing characters fails with a message instead of saving a damaged file.
- There are no network requests and no analytics. Cell values are never logged.

## Run from source

You need Node.js 20 or newer.

```bash
git clone https://github.com/ali-akbar-019/csv-clinic.git
cd csv-clinic
npm install
npm run dev
```

Open http://localhost:1420. The same code builds a static site with `npm run build`.

Desktop installers are not published yet. Wrapping the app with Tauri is described in [docs/DESKTOP.md](docs/DESKTOP.md).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type check and build to `dist` |
| `npm test` | Run the unit and component tests |
| `npm run e2e` | Run the browser test that walks through the demo (needs `npx playwright install chromium` once) |
| `npm run typecheck` | Type check only |
| `npm run screenshots` | Play the guided demo in a browser and save the README screenshots to `docs/screenshots` |
| `npm run sample` | Regenerate `sample-data/sample_customer_records.csv` |
| `npm run bench` | Time the engine on 10 thousand to 500 thousand rows |

## Sample data

`sample-data/sample_customer_records.csv` has 157 fictional rows. It is generated from a fixed seed, uses only reserved
`example.com` and `example.org` addresses, and contains no real personal information.

## Project layout

```
src/
  engine/       parsing, profiling, issue detection, operations, history, validation, export, workers
  components/   shared interface pieces
  pages/        Home, Workspace, Data Profile, Cleaning Studio, History, Export
  state/        workspace store: dataset, history and column rules
  demo/         the synthetic demo dataset
docs/           design spec, architecture, desktop packaging, performance
e2e/            browser test
scripts/        sample generator and benchmark
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit together and
[docs/DESIGN_SPEC.md](docs/DESIGN_SPEC.md) for the product and interface rules.

## Publishing the live demo

The workflow in `.github/workflows/pages.yml` builds the app with the right base path and deploys it. In the repository
settings open Pages and choose **GitHub Actions** as the source, then push to `main`.

## Known limitations

- This release is the web app. The Tauri desktop wrapper is documented but not included, and desktop builds still need
  native open and save dialogs (the web build uses the browser's file picker and download folder). Recent datasets also
  need the desktop build, because browsers cannot remember file paths.
- The whole file is held in memory. There is no streaming yet, so the practical limit depends on your computer.
  See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for measured timings.
- Problems are checked again after every applied step, which takes a few seconds on very large files.
- Dates such as 03/04/2024 can be day first or month first. The app asks you to confirm the order when the data does not settle it.
- Column rules are saved in the recipe, but the Python script does not run them.
- The Python script sorts with a simple natural order, so accented text can sort slightly differently from the app.
- Four export encodings are supported: UTF-8, UTF-8 with byte order mark, UTF-16 little endian and Windows 1252.
- Cells that start with `=`, `+`, `-` or `@` are written as they are, so a spreadsheet may read them as formulas.
- The engine is written in TypeScript. The original plan named Python and Polars, see the architecture notes for why this changed.

## Roadmap

- Tauri desktop builds with native file dialogs and recent datasets
- Streaming import for files larger than memory
- Apply a saved recipe to another file inside the app
- Regex replacements and custom cleaning rules
- SQL export of the cleaning steps
- Dataset comparison and several datasets at once
- More import formats

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). To report a security problem see [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Ali Akbar.
