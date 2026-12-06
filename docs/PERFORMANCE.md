# Performance

These numbers come from `npm run bench`, which times the engine functions on generated rows that look like the demo data
(7 columns). They were measured on Node.js 22 on a single core cloud machine, so a normal desktop should be faster.
They exclude the time to copy data between the page and a worker.

| Rows | Parse | Profile | Detect issues | Trim all columns | Remove duplicates | CSV export |
|---|---|---|---|---|---|---|
| 10,000 | 24 ms | 78 ms | 46 ms | 5 ms | 32 ms | 11 ms |
| 100,000 | 258 ms | 474 ms | 297 ms | 22 ms | 63 ms | 65 ms |
| 500,000 | 1,178 ms | 2,338 ms | 1,501 ms | 56 ms | 388 ms | 300 ms |

Run it yourself and compare: `npm run bench`.

## What is expensive

- Profiling and issue detection are the slowest parts. The Cleaning Studio runs both after every applied step, so on
  500,000 rows a step is followed by roughly four seconds of checking. It shows real progress and can be cancelled.
  Results are cached per table, so undo and redo do not repeat the work.
- Previews and applying copy the table between the page and a worker. This is not included above and grows with file size.
- The whole file is held in memory. There is no streaming import yet.

## What keeps the interface responsive

- All heavy work runs in workers, so typing and scrolling are never blocked.
- The Workspace table renders only the visible rows plus a small margin.
- Unchanged rows are shared between history snapshots instead of copied.

## Ideas for later

- Check only the columns an operation touched instead of the whole table
- Transfer tables to workers without copying, or keep a persistent copy in the worker
- Stream large files in chunks
