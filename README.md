# MoreCode

An offline desktop app for practising coding interview problems, for Linux. Pick a problem, write
Python, run it against test cases in a sandbox, submit, and keep your history and progress. No
account, no network, no AI inside the app.

> **Status:** wave 1 in progress — nothing to install yet. The plan is in [`docs/plan.md`](docs/plan.md).

## What it will do (wave 1)

- List problems and search them by name, difficulty, topic, status and stars.
- A workspace: the statement, hints, the solution article and your submissions on the left; a Python
  editor with ruff linting and formatting on the right; Run and Submit below.
- A sandboxed judge (bubblewrap, cgroup v2, rlimits, no network) with verdicts, per-case results,
  runtime and memory, compared with a reference solution on your machine.
- Workers and a memory budget you set, never above what your machine has.
- A CLI and an MCP server that do everything the app does.
- Runs as a desktop app (AppImage, .deb) or in a browser from Docker.

## How it is built

One Rust binary, `morecode`, with three modes: `serve` (the HTTP API and the UI), `cli` and `mcp`.
Electron only draws the window. Problems are plain files in packs; your progress is in SQLite.
See [`docs/plan.md`](docs/plan.md) and [`AGENTS.md`](AGENTS.md).

## Licence

MIT. The starter pack's tests come from [openleetcode](https://github.com/mbucko/openleetcode) (MIT)
and its hints, articles and reference solutions from [NeetCode](https://github.com/neetcode-gh/leetcode)
(MIT); see `packs/starter/NOTICE` once it lands.
