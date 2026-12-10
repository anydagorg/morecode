# Desktop

`desktop/`: the Electron shell, and how MoreCode is packaged. It knows nothing about problems.

## Decisions

- **D2.** Electron spawns `morecode serve`, waits for it to be healthy, and loads the UI through a
  `morecode://` protocol.
- **D4.** The packages carry the bundled CPython and ruff.
- **D12.** The Docker image runs `morecode serve` and serves the app to a browser on port 4400.
- Wave 1 ships an AppImage, a .deb and the Docker image.

## The shell

The main process only; there is no preload script, and the page has no Node. `src/main.ts` is the
one file that imports Electron, and the rest is tested without it.

| File | What |
|---|---|
| `main.ts` | single instance, the window, the menu, quitting |
| `server.ts` | finding or starting the server, health, stopping |
| `connection.ts` | the lifecycle: connecting, connected, failed, closed |
| `proxy.ts` | `morecode://app/…` to the server |
| `status-page.ts` | what covers the window without a server |
| `window-state.ts`, `links.ts`, `paths.ts` | the window's place, which links leave, where things are |

Only one app runs per Electron profile; a second launch brings the first one's window forward.

### The server

The data directory is resolved [as `serve` does](core.md#where-the-data-lives). If its
[`server.json`](api.md#morecode-serve) names a server that answers `GET /api/health`, that one is
used. Otherwise the app starts `morecode serve` (a free port on 127.0.0.1, and a new token) and waits
up to 15 s for it to answer. If another client's server is just then starting or stopping on the
same data, the app looks again rather than failing. The server's stderr goes to `serve.log` in the
Electron profile (`~/.config/MoreCode/`); its stdout, which has the token, goes nowhere.

It is started through `bash`, which closes every inherited file descriptor and then becomes the
server: Chromium's sockets would otherwise stay open in it, and keep the helper processes of a killed
app alive.

**Who stops it.** Closing the window (or `SIGINT`, `SIGTERM`) stops a server the app started, and
leaves one the CLI, MCP or a person started. The profile keeps a hash of the token of the last server
the app started (`server-record`), so a server left by a killed or crashed app is still the app's:
the next launch uses it and stops it. A server the app started stops with the app even if a CLI or
MCP client is using it by then; the CLI starts one again at its next command.

### `morecode://`

The window loads `morecode://app/`. Each request is sent on to the server with
`Authorization: Bearer <token>`, so the page never holds the token, and responses stream (run
events). The page's origin does not change when a restarted server has another port. Any other host
is 404. Without a server the answer is 503 (502 when it did not take the request), with
`{"code": "server_unreachable", …}` in the API's error shape.

Links elsewhere (`http`, `https`, `mailto`) open in the system's browser; nothing else is handed to
the system, and the window never leaves `morecode://app`.

### Without a server

A server the app spawned is seen to end at once; any other is asked every 2 s and counts as lost
after three unanswered checks. A "Reconnecting…" page then **covers** the app's page, which keeps
what was on it, while the app finds or starts a server, and lifts when one answers. If none can be
started, the same cover shows why, with **Try again**; this is also what a failed first start shows.

### The window

Its size, place and maximized state are kept in `window-state.json` in the profile, and a place that
is no longer on a screen is dropped. The menu bar is hidden; its shortcuts (quit, editing, zoom,
reload, developer tools, full screen) work.

## Running it from a checkout

```
npm run desktop:dev                 # from the root: debug binary, UI and shell, data in .dev-home/
npm run smoke --prefix desktop      # the built app, headless, against the real server
```

The first run downloads Electron. `MORECODE_BIN` names another binary and `MORECODE_HOME` another
data directory. The unit tests are part of `scripts/checks.sh`; the smoke test is not, as it needs
Electron itself.

## What a package must hold

Packaged, the app runs `morecode` from Electron's `process.resourcesPath`, so `morecode`, `runtime/`
and `packs/starter/` go side by side there, where the binary
[looks for them](judge.md#resolution). The shell is `package.json` and `dist/` (`npm run build`); it has no
runtime npm dependencies. It needs `/bin/bash`. Build the UI before the release binary, which
embeds it.
