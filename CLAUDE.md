# MoreCode

An offline Linux desktop app for practising coding interview problems in Python: a problem list, a
workspace with an editor, a sandboxed judge, history and progress, plus a CLI and an MCP server with
the same features. The design is in [`docs/plan.md`](docs/plan.md); the workflow every agent follows
is in [`AGENTS.md`](AGENTS.md). **Read both before your first change.**

## The layers, and what each may not know

| Layer | Owns | Must not know |
|---|---|---|
| `crates/morecode-core` | the store (SQLite, migrations), catalog and search, progress, drafts, stars, custom cases, settings, the scheduler, machine resources | HTTP, Python, the sandbox |
| `crates/morecode-judge` | pack-format types, case codecs, the harness, checkers, the sandbox, runtime resolution, the comparison with the reference | HTTP, SQLite |
| `crates/morecode-api` | axum routes, SSE, the token gate, OpenAPI, the embedded UI | how a run is sandboxed |
| `crates/morecode` | the binary: `serve`, the clap CLI, the MCP server; CLI and MCP only call HTTP routes | the store (every read and write is a route) |
| `ui/` | React screens, themes, the API client | the disk, Python |
| `desktop/` | Electron: spawn `serve`, the `morecode://` protocol, the window | anything about problems |

## Rules that matter most

- **Parity:** every feature has a route, a CLI command and an MCP tool, listed in `docs/parity.json`;
  a test fails when one is missing. What only the desktop app can do is in its `desktop_only` list.
- **Resources:** the server picks how many runs go at once and their memory, always within what the machine has; a Submit runs alone.
- **No colour literal in `ui/src`** outside the theme files: use the `--mc-*` variables.
- **Offline:** nothing at run time may need the network. Videos are links shown with their title.
  The one exception is the desktop app's updater ([`docs/architecture/updates.md`](docs/architecture/updates.md)):
  it asks GitHub for a newer version only while its Settings toggle is on, says nothing without a
  network, and no test, smoke test or e2e run reaches the network.
- **The judge's results travel on file descriptor 3**, never stdout, so user `print`s cannot forge them.

## Commands

| Command | What it does |
|---|---|
| `scripts/checks.sh` | The fast tier, the pre-push check and CI's `CI passed`: rustfmt, clippy, Rust tests, the fetch script's tests, the starter pack's references against their cases, the wiki's visuals against their sources, Biome, the colour check, `tsc`, Vitest |
| `scripts/fetch-runtime.sh` | Downloads the pinned Python 3.12 and ruff (`runtime.lock`) into `runtime/` and precompiles the stdlib; run it once in a new clone or worktree |
| `runtime/python/bin/python3 scripts/import-openleetcode.py --all` | Re-imports the starter pack's cases from the pinned openleetcode commit (needs the network; development only) |
| `runtime/python/bin/python3 -I -B scripts/content/scaffold.py <pack> <slug>…` | Writes a new problem's mechanical files and stages its upstream material in `.cache/content/` (needs the network once; development only) |
| `runtime/python/bin/python3 -I -B scripts/content/build_cases.py <pack> [slug…]` | Builds a problem's cases from its recipe in `content/<pack>/`, cross-checked against upstream solutions (see `docs/architecture/content.md`, "Building packs") |
| `runtime/python/bin/python3 -I -B scripts/content/build_visuals.py <pack> [name…]` | Records the animations and drawings of a pack's wiki from `content/<pack>/wiki/` (see `docs/architecture/content.md`, "Visuals"); `--check` says which are stale |
| `scripts/install-hooks.sh` | Installs the git pre-push hook that runs `scripts/checks.sh` |
| `scripts/secrets.sh` | gitleaks over the history of the checked-out commit (needs `gitleaks` on `PATH`) |
| `scripts/cut-release.sh X.Y.Z prepare\|branch\|tag` | The maintainer's release steps; read [`docs/RELEASING.md`](docs/RELEASING.md) first |
| `cargo build` / `cargo test --workspace` | Build and test the Rust workspace; the toolchain is pinned in `rust-toolchain.toml` |
| `MORECODE_HOSTILE=all cargo test -p morecode-judge --test hostile -- --nocapture` | The hostile-solution corpus in every sandbox mode; the fast tier runs it in the detected one (`docs/architecture/judge.md`, "Hostile corpus") |
| `PROPTEST_CASES=10000 PROPTEST_MAX_GLOBAL_REJECTS=10000 cargo test --workspace` | The deep property run, as `nightly.yml` does it (about 12 minutes on 12 cores) |
| `cargo run -p morecode -- --version` | Run the binary |
| `cargo run -p morecode -- serve` | Run the server, with the UI if `ui/dist` is built; it prints the address to open |
| `MORECODE_UPDATE_OPENAPI=1 cargo test -p morecode-api --test openapi` | Regenerate `docs/api/openapi.json` after changing a route or its types, then `npm run gen:api` |
| `cargo fmt --all` | Format the Rust code |
| `cd ui && npm ci` | Install the UI's dependencies; the Node version is in `.nvmrc` |
| `cd ui && npm run dev` / `build` | Vite dev server / production build into `ui/dist` |
| `cd ui && npm run dev:mock` | The dev server against the mock API, with no `morecode serve` |
| `cd ui && npm run gen:api` | Regenerate the API types from `docs/api/openapi.json` |
| `cd ui && npm run lint` / `typecheck` / `test` | Biome / `tsc --noEmit` / Vitest, once |
| `cd ui && npm run format` | Apply Biome's formatting and safe fixes |

A new crate under `crates/` and a new `*.test.ts(x)` under `ui/src` are picked up with no change to
the scripts. Others are added by the issues that create them and listed here as they land.

- `npm run desktop:dev`: build the debug binary, the UI and the shell, and open the desktop app on
  them, with its data in `.dev-home/`.
- `npm run smoke --prefix desktop`: drive the built app headless against the real server (start-up
  time, reconnecting, who stops the server). Run it after changing `desktop/`.
- `npm run screenshots --prefix desktop`: take the README's pictures (`docs/assets/`) again, from the
  built UI and release binary, on demo data of its own. Run it when a screen in them changes, and
  look at every picture; needs ImageMagick and Chrome.
- `scripts/e2e.sh`: the wave 1 script of `docs/plan.md` end to end, offline: builds the UI, a release
  binary and the shell, then drives the app (steps 1 to 9, with the CLI and an MCP client) and a
  browser (step 10), then resizes every screen in both, as the window itself must never scroll, and
  drags the handles between a problem's panes. CI's `e2e` job; `--no-build` tests what is built, and
  `--appimage <file>` runs steps 1 to 9 on a built AppImage, as a release does
  (`docs/architecture/desktop.md`).
- `npm run package --prefix desktop`: build the AppImage and the .deb into `desktop/out/`;
  `desktop/scripts/package-smoke.sh` tries them on a clean Ubuntu 24.04 container, offline.
- `desktop/scripts/apparmor-smoke.sh <deb>`: the .deb on this machine itself (not a container), with
  AppArmor's user-namespace restriction left as it is: its profiles load, `doctor` and the server
  say `full` whoever starts it, and removing it unloads them; needs sudo, a user session and
  `xvfb-run`. CI runs it on Ubuntu 24.04 runners.
- `desktop/scripts/update-smoke.sh`: the same container, offline, for the updater: builds the same
  packages again as `99.0.0` and updates the AppImage and the .deb to them (`desktop/out/` must
  hold the current ones, or it builds them); needs `/dev/fuse`.
- `docker build -t morecode:dev .`, then `docker/smoke.sh morecode:dev` (use the image) and
  `docker/test-sandbox.sh morecode:dev` (the judge's tests in container mode).
