# MoreCode

An offline desktop app for practising coding interview problems, for Linux. Pick a problem, write
Python, run it against test cases in a sandbox, submit, and keep your history and progress. No
account, no network, no AI inside the app.

> **Status:** wave 1 in progress — no release yet, so build it yourself ([below](#run-it)). The plan
> is in [`docs/plan.md`](docs/plan.md).

## What it will do (wave 1)

- List problems and search them by name, difficulty, topic, status and stars.
- A workspace: the statement, hints, the solution article and your submissions on the left; a Python
  editor with ruff linting and formatting on the right; Run and Submit below.
- A sandboxed judge (bubblewrap, cgroup v2, rlimits, no network) with verdicts, per-case results,
  runtime and memory, compared with a reference solution on your machine.
- Workers and a memory budget you set, never above what your machine has.
- A CLI and an MCP server that do everything the app does.
- Runs as a desktop app (AppImage, .deb) or in a browser from Docker.

## Run it

In a browser, from Docker:

```sh
docker build -t morecode:dev .
docker run -p 127.0.0.1:4400:4400 -v morecode:/data morecode:dev
```

Open the address it prints, token included.

As a desktop app (needs Rust through rustup and the Node of `.nvmrc`):

```sh
npm run package --prefix desktop
./desktop/out/MoreCode-*.AppImage
```

The .deb puts the `morecode` CLI and MCP server on `PATH`. With the AppImage, link it as `morecode`
once:

```sh
mkdir -p ~/.local/bin
ln -sf "$PWD"/desktop/out/MoreCode-*.AppImage ~/.local/bin/morecode
```

[`docs/architecture/desktop.md`](docs/architecture/desktop.md) has what each needs and how the image
keeps submitted code apart.

## Updating

From 0.2.0 on, the desktop app updates itself: it downloads a newer version in the background and
installs it when you press **Restart to update**
([how](docs/architecture/updates.md)). 0.1.x has no updater, so download 0.2.0 by hand once from
the [releases page](https://github.com/anydagorg/morecode/releases). You can turn updates off in the
Settings. The Docker image does not update itself.

## How it is built

One Rust binary, `morecode`, with three modes: `serve` (the HTTP API and the UI), `cli` and `mcp`.
Electron only draws the window. Problems are plain files in packs; your progress is in SQLite.
See [`docs/plan.md`](docs/plan.md) and [`AGENTS.md`](AGENTS.md).

## Licence

MIT. The starter pack's tests come from [openleetcode](https://github.com/mbucko/openleetcode) (MIT)
and its hints, articles and reference solutions from [NeetCode](https://github.com/neetcode-gh/leetcode)
(MIT); see `packs/starter/NOTICE` once it lands.
