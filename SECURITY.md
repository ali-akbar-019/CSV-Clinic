# Security Policy

## Supported versions

Only the latest 0.1.x release receives fixes.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private reporting instead: open the
**Security** tab of the repository and choose **Report a vulnerability**. Include the steps to reproduce, the version,
and what you expected to happen. You can expect a first reply within a week.

## What CSV Clinic does with your data

- Files are read and processed on your computer. The app makes no network requests.
- Cell values are not logged, and no analytics or telemetry are collected.
- The original file is never written to. Exports use a new file name, and the app refuses to reuse the source name.
- Demo data is fictional and is never saved.

## Things worth knowing

- Exported CSV files contain your values exactly as they are. A cell that starts with `=`, `+`, `-` or `@` can be read
  as a formula by spreadsheet programs. Review files from untrusted sources before opening them in a spreadsheet.
- Column rules accept regular expressions. A very expensive pattern can make validation slow. Validation runs in a
  background worker and can be cancelled.
- A Python script exported by the app runs with your permissions. Read it before running it on files you do not trust.

## Scope

Reports about the app, its build and its workflows are in scope. Problems in third party packages should be reported
to those projects, and to us if we can update or work around them.
