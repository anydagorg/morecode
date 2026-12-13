# The plan

The agreed design, wave by wave. The visual version, with the mock of every screen, the architecture
and judge diagrams and the data layout, is the plan artifact linked from `AGENTS.md`.

## Decisions (agreed 2026-12-10)

| ID | Decision |
|---|---|
| D1 | One Rust binary, `morecode`, with three modes: `serve`, `cli`, `mcp`. The CLI and MCP are thin clients of the same HTTP routes as the UI, so parity holds by construction and one queue owns the worker limit. They start `serve` in the background when it is not running. |
| D2 | Electron spawns `morecode serve`, waits for it to be healthy, and loads the UI through a `morecode://` protocol. The same server serves the same UI to a browser: that is the Docker build. |
| D3 | Problems are plain files in packs (`packs/<pack>/problems/<slug>/`). Progress, history, drafts, stars, custom cases and settings live in SQLite (`morecode.db`, WAL). The index tables rebuild from the packs; the user tables get versioned migrations and a daily backup copy. |
| D4 | Bundle CPython 3.12 (python-build-standalone) and ruff, pinned with checksums. Never depend on the host's Python. |
| D5 | CodeMirror 6 for the editor. ruff gives diagnostics, formatting and quick fixes. |
| D6 | Sandbox: bubblewrap (new user, PID and network namespaces; read-only system; only `/box` writable), cgroup v2 limits delegated with `systemd-run --user --scope`, and rlimits. Detected at start-up; falls back to rlimits with a visible warning. In Docker the container is the sandbox and each run gets its own uid. |
| D7 | A Submit runs the problem's reference solution beside the user's and compares CPU time and memory, so how fast the machine is cancels out. A correct solution that takes over 50 times the CPU time, or 100 MB more memory, is not accepted: it works, but is too slow or uses too much memory. (Until 0.3.0 a time limit came from a calibration of the machine, which let slow solutions through on small cases, #300.) |
| D8 | Workers and a memory budget are a scheduler admission rule: a run starts only when a worker and its memory are free; a problem that needs more memory takes several slots. The server works both out from what the machine has (in Docker, the container's limits), and a Submit runs alone. (Until 0.3.0 both were settings, which never made a solution faster, #301.) |
| D9 | Wave 1 uses an 18-problem starter pack chosen to exercise every case format and checker. Tests from openleetcode, hints, articles and reference solutions from NeetCode, statements rewritten in our own words. The bulk import waits for wave 2. |
| D10 | UI in React, TypeScript and Vite, with AnyDag's theme format (`themes/<name>/theme.json`) and its Paper and Paper dark themes. Inter and Fira Code. Icons are Lucide at 1.8 stroke. |
| D11 | Wave 1 includes hints, the solution article, the timer, stars, and the submissions history as a tab on the problem page. |
| D12 | The Docker image runs `morecode serve` and serves the app to a browser on port 4400. |
| D13 | (2026-12-11) The desktop app updates itself from this repository's GitHub releases, through electron-updater with each file's sha512 checked: on by default, at start-up and every few hours, silent without a network, with a Settings toggle that stops it ever going online. It is the one exception to "nothing at run time needs the network". The AppImage replaces itself; the .deb installs through `pkexec`. Two channels: Stable, and Nightly (nightly prereleases of `develop` and release candidates too). Never a downgrade, never during a run. The server, the CLI, MCP and Docker do not update themselves. See [`architecture/updates.md`](architecture/updates.md). |

## Repository layout (target)

```
crates/morecode-core    catalog, progress, scheduler, settings, store (SQLite); no HTTP
crates/morecode-judge   harness, codecs, checkers, sandbox, runtime resolution, comparison
crates/morecode-api     axum routes, SSE, token gate, OpenAPI, embedded UI
crates/morecode         the binary: serve | clap CLI | MCP (stdio)
ui/                     React + TypeScript + Vite
desktop/                Electron shell
packs/starter/          the starter pack
themes/                 paper, paper-dark
docs/architecture/      one file per area
docs/parity.json        every feature's route, command and tool
scripts/                checks.sh, fetch-runtime, release helpers
```

## Waves

1. **Solve** (done): the whole solve loop over the starter pack, from the app, the CLI and MCP;
   AppImage, .deb and Docker. Ended with a local test of the script below; no release.
2. **Learn** (done): the roadmap graph, problem sets, wiki, design-problem format, bulk import.
   Ended with a local test of the wave 1 and wave 2 features and the first release, `v0.1.0`.
3. **Update** (this milestone): the desktop app updates itself, on a Stable or Nightly channel (D13),
   and nightly prereleases of `develop`. Ships in `0.2.0`; users of 0.1.x install it by hand once.
4. **Author**: the problem editor, generators, pack import and export, the theme editor.
5. **Share**: more languages, self-hosting with accounts, multiplayer, the AnyDag module.

## Wave 1 is done when this passes (it is the end-to-end test)

1. Install the AppImage and open it; no sign-in, no network (the updater, D13, says nothing offline).
2. Filter Medium and Sliding Window, open Longest Substring, and star it.
3. Write a buggy version; ruff flags the unused import.
4. Run: a case fails with output 3 and expected 2. Keep it as a test case.
5. Fix it and Submit: Accepted, every case, with runtime and memory.
6. Quit and reopen: the draft, the star, the history and the solved status are still there.
7. `morecode history longest-substring` shows the same submissions.
8. An agent, through MCP, lists the unsolved Medium problems and submits one.
9. A Submit runs alone: a second one waits in the queue.
10. `docker run` serves the same app in a browser.
