# Screenshots

The images in this folder are used by the README. They are made by the app itself: the script plays the guided demo
in a real browser and saves a picture at each scene, so they always match the current interface and use only the
fictional demo data.

```bash
npx playwright install chromium   # first time only
npm run screenshots
```

This writes six files here: `home.png`, `workspace.png`, `data-profile.png`, `cleaning-studio.png`, `history.png`
and `export.png`. Commit them with the code.

Run it again after any visible interface change. To use a different browser, set `CHROME_PATH` to its executable.

How it works: the demo calls `window.__tourReady(stepId, n)` at each scene when that function exists, and waits for it to
finish. The script provides that function, takes the picture, and the demo carries on. The script also hides the caption
panel and highlight ring, so the pictures show only the app.
