# Contributing to CSV Clinic

Thanks for helping. Small, focused changes are the easiest to review.

## Set up

```bash
npm install
npm run dev        # http://localhost:1420
npm test           # unit and component tests
npm run typecheck
```

The browser test needs a one time `npx playwright install chromium`, then `npm run e2e`.

## Before you open a pull request

- Run `npm run typecheck`, `npm test` and `npm run build`. All three must pass.
- Add or update tests for engine changes. Operations must stay pure and deterministic.
- Keep the original dataset immutable. Cleaning works on copies.
- Never log cell values, and never add network requests.
- If you change what an operation does, update the Python script in `src/engine/pythonScript.ts`. The test in
  `pythonScript.test.ts` compares both outputs and will fail if they drift apart.
- Update `CHANGELOG.md` under an Unreleased heading.

## Interface rules

The full rules are in [docs/DESIGN_SPEC.md](docs/DESIGN_SPEC.md). The short version:

- Light theme, warm palette, IBM Plex Sans and IBM Plex Mono, corner radius of 4 to 8 pixels
- Every control must work. Disable it with a stated reason or leave it out
- No em dashes or en dashes in interface text, and no marketing phrases
- Show real progress only. Never invent percentages
- Every state needs a design: loading, empty, error and success
- Status is never shown by color alone

## Data in issues

Do not attach real data to issues. Use the demo data or a small made up file that shows the problem.

## Commit messages

Use one short line in the imperative, for example `fix: keep leading zeros when converting types`.
