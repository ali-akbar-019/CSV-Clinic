# Changelog

All notable changes are listed here. The format follows Keep a Changelog and the project uses semantic versioning.

## [0.1.0] 2026-12-05

First public release.

### Added
- Import with encoding, delimiter and header detection, manual override and a preview
- Virtualized Workspace table with search and sorting of the view
- Data Profile with column types, missing and unique values, statistics, distributions and date formats
- Issue detection for missing values, duplicates, whitespace, capitalization, mixed types, numbers stored as text,
  date formats, invalid emails, empty rows and columns, and malformed rows
- Cleaning Studio with live preview and 12 operations
- History with undo, redo, restore, removable steps, and keyboard shortcuts
- Validation that compares the original with the cleaned data, plus custom column rules
- Export of cleaned CSV, recipe JSON, history JSON and a standard library Python script
- Offline demo mode with a synthetic dataset and a reset action
- Guided demo that plays the whole flow on the real app, with captions, pause, next and stop
- `npm run screenshots`, which plays the guided demo in a browser and saves the README images
- Unit, component and browser tests, a benchmark, and GitHub Actions workflows

### Known limitations
See the README.
