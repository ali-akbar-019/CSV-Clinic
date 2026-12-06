# Desktop packaging with Tauri

The app is a static web build, so it can be wrapped with Tauri 2. This repository does not include the Tauri project
yet. These steps create it. They have not been run as part of this release, so expect to adjust small details.

## Prerequisites

Install Rust and the platform libraries listed in the Tauri prerequisites guide: https://tauri.app/start/prerequisites/

## Create the wrapper

```bash
npm install
npm install -D @tauri-apps/cli@^2
npx tauri init
```

Answer the prompts like this:

| Prompt | Answer |
|---|---|
| App name | CSV Clinic |
| Window title | CSV Clinic |
| Web assets relative to src-tauri | ../dist |
| Dev server URL | http://localhost:1420 |
| Frontend dev command | npm run dev |
| Frontend build command | npm run build |

Then run `npx tauri dev` to try it and `npx tauri build` to create installers.

## Before a desktop release

1. **Native open and save dialogs.** Downloads made with an anchor tag do not behave like a normal save in a desktop
   webview. Add `@tauri-apps/plugin-dialog` and `@tauri-apps/plugin-fs`, use them in `src/lib/download.ts` and in the
   file picker on the Home page, and keep the browser path as the fallback.
2. **Recent datasets.** Store recent file paths (not contents) with the Tauri store plugin and show them on Home.
3. **Content security policy.** The app needs no network, so lock it down. A starting point in `tauri.conf.json`:
   `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'none'`.
   Test imports, previews and exports after setting it, because the workers must still load.
4. **Window.** Set a minimum size of about 960 by 640 pixels. The layout adapts below that, but the Studio is designed
   for a wide window.
5. **Releases.** The `tauri-apps/tauri-action` GitHub Action can build and attach installers for Windows, macOS and Linux
   when you push a version tag.
