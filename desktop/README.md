# Project OS desktop

The Windows schedule app. It looks and works like a desktop scheduler: a ribbon, a task sheet beside a Gantt chart, a File screen, native Save and close prompts, and keyboard shortcuts.

## What it does

- **Without signing in:** create, open and save schedules on this computer (`.posx`), and open Microsoft Project XML files.
- **With Project OS:** sign in, pick a project you can edit and switch between projects from the title bar. The app keeps an offline copy of each one. Edits made offline sync when you are back online. If someone changed the same task on the platform, the app asks which version to keep, task by task, and sends nothing until you choose.
- **Leaving with changes:** closing the window, opening another file or signing out asks to save first. Changes saved offline but not yet synced are named before you leave.
- **Export:** Microsoft Project XML (opens in Project), Excel, CSV and PDF.

The app uses the platform's own scheduling engine (`public/engine.js`, copied in by `npm run shared`), so dates and links compute the same way on both sides.

## Run it

```
cd desktop
npm ci
npm start
```

`npm test` starts the real app with a throwaway profile, builds a two task schedule, saves it in every format and checks the files.

## Build the installer

`npm run dist` builds `dist/ProjectOS-Desktop-Setup.exe` on Windows. The `Desktop app` workflow does the same on every pull request that touches this folder and keeps the installer as a run artifact. Pushing a tag such as `desktop-v1.0.0` publishes a GitHub release. The platform's `/download/desktop/windows` address sends people to the latest release, or to `DESKTOP_DOWNLOAD_URL` when that is set.

## How sync works

The app sends the schedule it downloaded and the schedule as it is now to `POST /api/projects/:id/desktop/sync`. The server merges them with the current platform schedule:

- edits to different fields from both sides are both kept;
- the same field changed on both sides is a conflict, and nothing is saved until the project manager picks;
- dates of summary tasks and the start of linked tasks are calculated, so they never count as conflicts;
- new tasks carry temporary ids (`n1`, `n2`) and the server returns their real ids.

Only editors and managers of the project can sync, every value is checked like an edit in the web schedule, and each sync writes an audit row.

## Where things are

| Path | What |
|---|---|
| `main.js` | Window, native dialogs and menus, files, the only place that talks to the network |
| `preload.js` | The small bridge the page may use (`window.desktop`) |
| `lib/` | Settings and offline copies, sign in and API calls, Excel and PDF export |
| `renderer/` | The interface: `model.js` (document, undo, sync data), `views.js` (sheet, Gantt, board, print), `app.js` (ribbon, commands), `backstage.js` (File screen, dialogs, sync), `events.js` (mouse and keyboard) |
| `scripts/smoke.js` | The smoke test |
