# UI

`ui/`: React screens, themes and the API client. It does not touch the disk or run Python.

## Decisions

- **D5.** CodeMirror 6 is the editor; ruff gives diagnostics, formatting and quick fixes.
- **D10.** React, TypeScript and Vite, with AnyDag's theme format (`themes/<name>/theme.json`) and its
  Paper and Paper dark themes. Inter and Fira Code. Lucide icons at 1.8 stroke.
- **D11.** Wave 1 includes hints, the solution article, the timer, stars, and the submissions history
  as a tab in the workspace.
- No colour literal in `ui/src` outside the theme files: use the `--mc-*` variables.
- Offline: fonts and assets are bundled. Videos are links shown with their title.

## Layout

| Path | What it holds |
|---|---|
| `src/main.tsx` | Fonts, styles, the first theme, the hash router |
| `src/App.tsx`, `src/routes.tsx` | The providers and the route table |
| `src/shell/` | The top bar, the error boundary, the loading, empty and error states, `useLoad` |
| `src/screens/` | One file per screen |
| `src/api/` | The client, the SSE reader, the mock server, the generated `schema.d.ts` |
| `src/theme/` | The theme loader and `ThemeProvider` |
| `codegen/` | The type generator, a package of its own |
| `scripts/` | The colour check, and tests that read files from outside `src/` |

## Shell and screens

The routes are in the URL hash (`#/problems`, `#/workspace/<slug>`, `#/settings`), so one build works
from `morecode serve` and from Electron's `morecode://` without the server knowing any of them, and
asset paths are relative. Roadmap is a disabled button until wave 2.

A screen is a component in `src/screens/` with an entry in `src/routes.tsx`. It renders inside the
shell, under an error boundary that clears on navigation and a `Suspense` boundary for lazy screens.
`useLoad(load)` runs a request with `load` wrapped in `useCallback`, and `shell/states.tsx` shows
what it returns (`Loading`, `ErrorState`, `EmptyState`).

## Themes

The folders in the repository's `themes/` are bundled at build time; `paper` and `paper-dark` are
AnyDag's files unchanged. `theme/vars.ts` flattens one onto `<html>` the way AnyDag does, as
`--mc-*`: `color.successSoft` is `--mc-color-successSoft`, `ui.space.2` is `--mc-ui-space-2`, and
the theme's own `var(--dag-…)` references are renamed. Components use only these variables.

The choice is `system` (Paper or Paper dark, as the desktop is) or a theme's name. The shell takes it
from `GET /api/settings`; a copy in `localStorage` avoids a flash on the next start. `useTheme()`
gives `choice`, `theme` and `setChoice`, which changes the screen only: saving the setting is the
caller's job.

`scripts/check-colours.mjs`, part of `npm run lint`, rejects hex colours, colour functions and named
colours in `src/`. A test rejects a `--mc-*` variable that some theme does not define.

## API client

`createApi()` gives `client` (openapi-fetch, typed by `schema.d.ts`) and `events(path, onEvent,
signal)`; components get it from `useApi()`. `unwrap` turns a `{ code, message }` refusal into an
`ApiError`. The UI holds no token: the server's cookie or Electron's protocol adds it.

`events` reads server-sent events through `fetch` rather than `EventSource`, so the mock server can
serve them and they work on a custom scheme. It does not reconnect: it resolves when the server
closes the stream or the signal aborts, and rejects when the stream breaks.

`npm run gen:api` regenerates `schema.d.ts` from `docs/api/openapi.json`; the file is committed and a
test fails when it is stale. `openapi-typescript` needs the TypeScript 5 compiler API, which
TypeScript 7 does not have, so `codegen/` pins its own TypeScript 5 and lockfile.

Until the server lands, `docs/api/openapi.json` is a hand-written placeholder. `src/api/mock.ts` is a
`fetch` that answers its routes: tests pass `createMockApi().fetch` to `createApi`, and `npm run
dev:mock` runs the app against it. A build leaves it out.
