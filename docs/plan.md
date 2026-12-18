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

## The MVP redesign (agreed 2026-12-17)

Version 0.5.0 narrows the app to one loop: **learn a topic, solve its problems, come back to review
them**. The screens follow a redesign from a friend, the high-fidelity boards of "MoreCode MVP
low-fi wireframes" (the compact Home, Review queue, Problems, Learning path, Topic lesson, Solve
workspace, After submit, Settings; not its old Home high-fidelity board). The plan page, with each
screen as designed and as built and the picks below, is
https://claude.ai/artifact/Fn2NMLU4RdqKLJ4i5Rwn6i.

| ID | Decision |
|---|---|
| M1 | The design's palette becomes the light theme (white page, warm beige chrome `#F3EEE7`, deep green `#17694A` for the one main action, blue `#2563EB` for progress, amber for the streak and stars), with a dark theme drawn to match. Two theme keys are added, `action` and `callout`. Inter stays; code stays in Fira Code (D10). |
| M2 | A sidebar replaces the top bar: Search problems, Home, Review, Problems, Learn, the learning path, and Settings at the bottom. It folds to icons when the window is narrow, as the window must never scroll. |
| M3 | The sidebar's learning path shows eight topics around the current one (two done ones before it), and "See all". |
| M4 | Reviews come back on day 1, 3, 7 and 30, then the problem is mastered. A miss (today's struggle rule) starts it again at day 1. |
| M5 | Your own problem lists are cut, with their routes, commands and tools. Blind 75 and NeetCode 150 stay, as a Set filter on Problems. |
| M6 | The Progress tab is removed; solved per topic and the streak are on Today and Learn. The stats route stays for the CLI and MCP. |
| M7 | Today shows this week's seven days and the best streak, in place of the 16-week heat map. |
| M8 | A topic's lesson is the wiki's topic page, with its pattern pages as parts; no content is rewritten. |
| M9 | The learning path is in seven groups, written in the pack: Foundations, Core patterns, Data structures, Search and graphs, Ranges and choices, Dynamic programming, Extras. The pack's order of topics is the path; the Roadmap graph is removed. |
| M10 | A topic is Done when its lesson is read and every problem is solved, In progress as soon as either has started. |
| M11 | Search problems in the sidebar opens a jump box (Ctrl K from anywhere): type a name, Enter opens it. |
| M12 | Problems is one list in path order that scrolls in its pane; no pages. |
| M13 | No streak card after a submit. |
| M14 | Settings has the design's sections (Appearance, Your progress, About), Updates (D13), and the rest under Advanced. |
| M15 | Settings gets Reset all progress, with a backup taken first: a route, a CLI command and an MCP tool. |
| M16 | Cards (#356) and case studies (#357) are parked until 0.5.0 ships. |
| M17 | The redesign lands on `develop` one PR at a time and is released whole as 0.5.0. |

Stars (favorites) are kept. Out of the MVP: your own lists, the Roadmap graph, the full Settings
page, the heat map and charts, email or push reminders.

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
4. **MVP redesign** (0.5.0): the learn, solve, review loop above, in the new design.
5. **Author**: the problem editor, generators, pack import and export, the theme editor.
6. **Share**: more languages, self-hosting with accounts, multiplayer, the AnyDag module.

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
