# Architecture

CSV Clinic separates what you see from how data is processed. The interface only talks to a small set of engine
functions and workers, and the engine knows nothing about React.

## Data flow

```mermaid
flowchart LR
  File[CSV file] --> Detect[Detection]
  Detect --> Parse[Import worker]
  Parse --> Original[(Original table, frozen)]
  Original --> History[History: steps and snapshots]
  History --> Current[Current table]
  Current --> Studio[Studio worker: profile, issues, preview, apply, replay]
  Current --> Export[Export worker]
  Studio --> History
  Original --> Validate[Validation]
  Current --> Validate
```

## Modules

| Planned module | Where it lives |
|---|---|
| File Importer | `components/ImportDialog.tsx`, `engine/importer.ts`, `engine/parse.worker.ts` |
| CSV Parser | `engine/csv.ts` |
| Dataset Profiler | `engine/profile.ts`, `engine/profile.worker.ts`, `engine/values.ts` |
| Quality Detector | `engine/issues.ts` |
| Transformation Engine | `engine/operations.ts` |
| Preview Engine | `applyOperation` preview data, `engine/studio.ts`, `components/PreviewPanel.tsx` |
| History Manager | `engine/history.ts`, `state/workspace.tsx`, `pages/History.tsx` |
| Validation Engine | `engine/validation.ts` |
| Export Engine | `engine/exportCsv.ts`, `engine/recipe.ts`, `engine/pythonScript.ts`, `engine/export.worker.ts` |
| Demo Dataset Manager | `demo/sample.ts`, `components/DemoBanner.tsx` |

## Guided demo

`src/tour` holds a script of steps and a runner. The runner does not replay a recording. It navigates to each page, finds
the real controls through `data-tour` attributes, highlights them and clicks them like a user would, then waits for the
app to finish its work in the background. Because it uses the real interface, the demo cannot drift away from what the
app does. `steps.test.ts` checks that every control the script uses still exists and that every problem it selects is
really in the demo data. While the demo runs, real clicks and keys are ignored so a stray touch cannot derail it.

## Key decisions

**Immutable original, replayable history.** The imported table is frozen. Each applied step produces a new table that
shares unchanged rows with the previous one, so snapshots are cheap. Undo and redo move a pointer. Removing a step
replays the remaining operations from the original, and is refused if a later step cannot run.

**Operations are plain data.** An operation is an object such as `{ type: "trim", columns: [1, 3] }`. `applyOperation`
is a pure function: the same table and operation always give the same result and the input is never changed. The same
objects become the recipe JSON (with column names instead of positions) and drive the Python script.

**Preview and apply use one code path.** The preview is the result of running the real operation, trimmed down to the
first changes and the counts. What you see is what is applied.

**Heavy work runs in Web Workers.** Import, profiling and issue detection, previews, applying, replaying, validation and
export all run off the main thread, report real progress, and can be cancelled. Cancelling restarts the worker, which
is the only reliable way to stop running JavaScript.

**Large tables are never rendered whole.** The Workspace table draws only the rows in view.

## Why TypeScript instead of Python and Polars

The first plan used a Python and Polars engine. A native Python process cannot run on a public web page, and the
requirement for a live demo that uses the real application logic would have meant writing the engine twice. The engine
is therefore TypeScript and runs in workers. The `Engine` boundary is narrow, so a Polars sidecar can be added for the
desktop build later. The exported Python script is a separate, dependency free implementation, and a test checks that
it produces the same file as the app.

## Quality checks in code

- `pythonScript.test.ts` runs the generated script and compares its output with the app, byte for byte.
- `history.test.ts` and `workspace.test.tsx` cover replay, undo, redo, restore and removal.
- `export.test.ts` covers quoting, encodings, round trips and refusing lossy encodings.
- `sample.test.ts` checks the demo contains every promised problem and can be cleaned end to end.
- `App.test.tsx` checks navigation, disabled states and the demo flow. `e2e/demo.spec.ts` does the same in a browser.
