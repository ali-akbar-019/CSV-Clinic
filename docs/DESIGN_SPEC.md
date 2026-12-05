# CSV Clinic Design Spec (v0.1)

Author: Ali Akbar

## 1. Product in one line
Local first desktop app to inspect, clean, validate and export messy CSVs. Original data is never modified, every change is previewed, logged and reversible.

## 2. Information architecture
Sidebar with 6 items. Items after Home are disabled until a dataset is loaded (tooltip: "Import a CSV or open the demo first").

| Page | Responsibility | Reached from |
|---|---|---|
| Home | Import, recent datasets, Explore CSV Clinic demo | App start, sidebar |
| Workspace | Read only table of current dataset, column header menus, search | After import |
| Data Profile | Per column stats, type, missing, uniques, distributions | Workspace, sidebar |
| Cleaning Studio | Issue list, fix preview, apply | Profile, sidebar |
| History | Operation timeline, undo, redo, restore, remove one op | Sidebar |
| Export | Validation report, before and after, export options | Sidebar |

Returning users land on Home with recent datasets. If a session is open, Home shows a "Continue" action for it.

## 3. Visual identity
Taken directly from the project spec: warm editorial light theme.

- Colors: bg #F7F5F0, surface #FFFFFF, surface2 #F0EDE6, text #292722, text2 #77736B, accent #C45F38, accent hover #A94E2F, border #E6E1D8, success #52745D, warning #B77B35, error #B34C40, info uses text2 with an icon.
- Disabled: 45 percent opacity, no pointer. Focus: 2px accent outline, 2px offset.
- Fonts: IBM Plex Sans (UI), IBM Plex Mono (cells, numbers, code). Bundled locally, no CDN.
- Type scale: 24 page heading, 18 section, 14 body, 13 table and labels, 12 helper.
- Radius 4 and 8 only. Spacing scale 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Icons: lucide, 16px, 1.5 stroke, always paired with a label unless tooltip given.
- Copy rule: no em dashes, no en dashes, avoid hyphenated labels.
- Status is never color only: always icon plus text.

## 4. Pages

### Home
- Task: load a dataset.
- Layout: left drop zone with "Choose CSV file", right recent list, bottom strip with "Explore CSV Clinic".
- Actions: Choose file, drag and drop, open recent, start demo.
- Import dialog (not a page): encoding, delimiter, header row detection with raw preview of first 20 rows and manual override, then "Import".
- Loading: real parsed row count while reading, cancel button.
- Empty: "No recent datasets. Import a CSV to begin."
- Error: unsupported file, bad structure, encoding failure, permission denied, each with a recovery action.
- Success: toast "Imported 12,480 rows, 7 columns", goes to Workspace.

### Workspace
- Task: look at the data.
- Layout: top bar (file name, rows, columns, demo badge), virtualized table, right collapsible panel for selected column summary.
- Actions: sort view, search, column menu (rename, convert type, send to Cleaning Studio).
- Loading: skeleton rows. Empty: filter with no matches shows "No rows match" and Clear filter. Error: table render failure with Reload.
- Responsive: panel collapses below 1000px.

### Data Profile
- Task: understand the dataset.
- Layout: summary strip (rows, columns, missing cells, duplicate rows), column list on left, column detail on right.
- Column detail: detected type, missing, unique, min and max, top values, date range, small histogram (numeric and date only).
- Actions: "Find issues in this column" jumps to Cleaning Studio filtered.
- Loading: per column progress based on real processed columns. Empty: no dataset prompt. Error: profiling failed for column X, retry.

### Cleaning Studio
- Task: find problems, preview, apply.
- Layout: left issue list (severity icon plus text, affected rows, column), center before and after preview table with changed cells highlighted, right operation settings and summary.
- Summary shows rows affected, cells affected, rows removed.
- Actions: Apply, Cancel preview, Apply all safe fixes (whitespace, empty rows only).
- Operations: trim, capitalization, dedupe, empty rows and columns, replace missing, convert type, normalize dates, rename, standardize categories, filter, sort.
- Destructive ops (remove rows or columns) need a confirm dialog with exact counts.
- Loading: preview runs in background, cancellable. Empty: "No quality issues detected." Error: transformation failure with reason, dataset unchanged.
- Success: toast "Applied: Trim whitespace (312 cells). Undo".

### History
- Task: manage operations.
- Layout: vertical timeline (name, columns, timestamp, cells changed), current state marker.
- Actions: Undo, Redo, Restore to this step, Remove this step (disabled with reason if later steps depend on it).
- Empty: "No cleaning operations yet. Open Cleaning Studio."

### Export
- Task: verify and ship.
- Layout: left validation (original vs cleaned: resolved issues, remaining issues, optional column rules), right export settings.
- Settings: delimiter, encoding, include header, formats: cleaned CSV, recipe JSON, Python script, history file.
- Actions: Run validation, Export.
- Loading: real bytes written. Error: export failure with Choose another location. Success: "Exported to path" with Show in folder.
- Never overwrites original file; export path defaults to a new name.

## 5. Demo mode
Dataset: Sample Customer Records (synthetic, 7 columns) with all listed issues. Runs through the same engine and UI as real data, flagged with a "Demo data" badge, "Reset demo" in the top bar, no file writes except an explicit export.

## 6. Architecture decisions
- Shell: Tauri 2. UI: React + TypeScript + Vite, CSS Modules with a tokens.css file.
- Engine contract: one typed interface (`Engine`) with calls `parse`, `profile`, `detectIssues`, `preview`, `apply`, `validate`, `export`. UI only talks to this interface.
- Operations are pure, deterministic objects `{id, type, params}`. State = original + ordered op list. Undo and redo move a pointer, nothing is mutated.
- Heavy work runs in a worker or sidecar, never on the UI thread.
- Table virtualization with a windowed renderer.
- Never log cell values.

### Open decision (needs your call)
The spec says Python + Polars, but a public live demo on GitHub Pages cannot run a native Python sidecar. Options:
1. TypeScript engine (Web Worker, Papa Parse) used for both demo and desktop. Single logic, easy demo, lighter install.
2. Python Polars sidecar for desktop, and a TS engine for the web demo. Two implementations to keep in sync.
3. Polars via Pyodide for the web demo. One logic, but heavy download.

Recommendation: option 1 for v0.1, keep `Engine` interface so a Polars sidecar can be added later.

## 7. Build chunks
1. Scaffold, tokens, fonts, app shell, sidebar, routing, empty states
2. Engine interface, CSV parser, import dialog, Workspace table
3. Profiler and Data Profile page
4. Issue detectors and Cleaning Studio with preview
5. Operations, history, undo and redo
6. Validation and Export (CSV, JSON recipe, Python script)
7. Demo mode and sample dataset
8. Tests, CI, README, LICENSE, release files
