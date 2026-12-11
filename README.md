# MoreCode

An offline desktop app for practising coding interview problems, for Linux. Pick a problem, write
Python, run it against test cases in a sandbox, submit, and keep your history and progress. No
account, no network, no AI inside the app.

> **Status:** waves 1 to 3 are shipped: the solve loop, the roadmap and problem sets, and the
> desktop app that updates itself. Download it from the
> [releases page](https://github.com/anydagorg/morecode/releases/latest); the plan is in
> [`docs/plan.md`](docs/plan.md).

## What it does

- Lists problems (a starter pack and the NeetCode 150) and searches them by name, difficulty,
  topic, status and stars.
- A workspace: the statement, hints, the solution article and your submissions on the left; a Python
  editor with ruff linting and formatting on the right; Run and Submit below.
- A sandboxed judge (bubblewrap, cgroup v2, rlimits, no network) with verdicts, per-case results,
  runtime and memory, compared with a reference solution on your machine.
- A roadmap of topics with your progress on each, problem sets of the packs' own and of yours, and a
  wiki that problems link to.
- Workers and a memory budget you set, never above what your machine has.
- A CLI and an MCP server that do everything the app does.
- Runs as a desktop app (.deb or AppImage) or in a browser from Docker, and the desktop app
  [updates itself](#updates).

## Install

Download from the [releases page](https://github.com/anydagorg/morecode/releases/latest). Each
release has the same files for x86_64 (`amd64` for the .deb) and for arm64:

| Your system | Take | Command |
|---|---|---|
| Ubuntu, Debian and others with `apt` | `MoreCode-<version>-amd64.deb`, or `-arm64.deb` | [below](#the-deb-recommended-on-ubuntu-2404-and-later) |
| Any other Linux (Fedora, Arch, …) | `MoreCode-<version>-x86_64.AppImage`, or `-arm64.AppImage` | [below](#the-appimage) |
| A browser, no desktop app | the Docker image | [below](#docker) |

To check what you downloaded, put `SHA256SUMS` in the same folder and run
`sha256sum -c SHA256SUMS --ignore-missing`.

### The .deb (recommended on Ubuntu 24.04 and later)

```sh
sudo apt install ./MoreCode-*-amd64.deb     # arm64: ./MoreCode-*-arm64.deb
```

Run it from the folder you downloaded to (`*` is the version). `apt` fetches what the app needs,
and it recommends `bubblewrap` for the judge's sandbox. Open **MoreCode** from your launcher, or run
`morecode-desktop`. The `morecode` command (the CLI and MCP server) is on your `PATH` at once.

Take the .deb on Ubuntu 24.04 and later. Ubuntu restricts unprivileged user namespaces there with
AppArmor, and the .deb installs a profile for the app that the AppImage cannot, so from the AppImage
the judge's sandbox is degraded: submitted code is less isolated from your files. `morecode doctor`
says what level your machine gets.

To remove it: `sudo apt remove morecode-desktop` (your data stays).

### The AppImage

```sh
chmod +x MoreCode-*.AppImage
./MoreCode-*.AppImage                       # opens the app
```

For the `morecode` command (the CLI and MCP server), link the AppImage once under that name. It runs
as the command when it is started by the name `morecode`, and as the app by any other:

```sh
mkdir -p ~/.local/bin
ln -sf "$PWD"/MoreCode-*.AppImage ~/.local/bin/morecode
morecode --version
```

If `morecode` is not found, log out and in once: Ubuntu puts `~/.local/bin` on `PATH` at login, and
only if the folder exists then. Keep the AppImage where the link points; if you move it, run the
`ln` again.

**Without FUSE.** The AppImage mounts itself with `fusermount3`. Where it is missing it prints
`Cannot mount AppImage, please check your FUSE setup`. Either install it (the package is `fuse3`:
`sudo apt install fuse3`, `sudo dnf install fuse3` or `sudo pacman -S fuse3`), or run the AppImage
unpacked, which needs nothing:

```sh
./MoreCode-*.AppImage --appimage-extract-and-run      # the app
APPIMAGE_EXTRACT_AND_RUN=1 NO_CLEANUP=1 morecode --version    # the command, through the link
```

`NO_CLEANUP=1` matters for the command: the server it starts runs from the unpacked files, which
stay in `/tmp` (about 590 MB) until it is cleared. Put both variables in your shell's profile, and in
the environment of an MCP client. On a machine with `apt`, the .deb needs no FUSE at all.

### Docker

For a browser, with no desktop app:

```sh
docker pull ghcr.io/anydagorg/morecode:latest      # or a version: …/morecode:0.2.0
docker run -p 127.0.0.1:4400:4400 -v morecode:/data ghcr.io/anydagorg/morecode:latest
```

Open the address it prints, token included (`docker logs <container>` shows it again). Your data is
in the `morecode` volume. The image does not update itself: pull a newer one.

More on what each package needs, and on how the image keeps submitted code apart, is in
[`docs/architecture/desktop.md`](docs/architecture/desktop.md).

### Updates

The desktop app updates itself. The top bar shows a dot when a newer version exists and downloads it
in the background, and a **Restart to update** button once it is ready. For an AppImage the new file
replaces the old one, and the `morecode` link keeps working (one run with `--appimage-extract-and-run`
comes back the same way, unpacked, and leaves another ~590 MB in `/tmp`). For a .deb, the system's
password dialog asks to install it. While a run is going, the button waits for it to end.

In **Settings** you choose the channel: **Stable** gets releases only, **Nightly** gets a build of
`develop` each night too (it can break), and you can turn **Check for updates** off, after which
MoreCode never goes online. `MORECODE_UPDATES=off` in the environment turns it off whatever the
Settings say. Without a network the app says nothing. More in
[`docs/architecture/updates.md`](docs/architecture/updates.md).

**0.1.x has no updater**, so if you have 0.1.0 or 0.1.1, install 0.2.0 by hand once as above; from
then on it updates itself. Your data stays where it is. The CLI, the MCP server and the Docker image
do not update themselves.

## Build it from source

You need Rust through rustup, the Node of `.nvmrc`, and `scripts/fetch-runtime.sh` once. To build the
packages:

```sh
npm run package --prefix desktop
./desktop/out/MoreCode-*.AppImage
```

To build the Docker image and run it:

```sh
docker build -t morecode:dev .
docker run -p 127.0.0.1:4400:4400 -v morecode:/data morecode:dev
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CLAUDE.md`](CLAUDE.md) have the rest: the checks, running
from a checkout, the layers.

## How it is built

One Rust binary, `morecode`, with three modes: `serve` (the HTTP API and the UI), `cli` and `mcp`.
Electron only draws the window. Problems are plain files in packs; your progress is in SQLite.
See [`docs/plan.md`](docs/plan.md) and [`AGENTS.md`](AGENTS.md).

## Licence

MIT. The starter pack's tests come from [openleetcode](https://github.com/mbucko/openleetcode) (MIT)
and its hints, articles and reference solutions from [NeetCode](https://github.com/neetcode-gh/leetcode)
(MIT); see `packs/starter/NOTICE` once it lands.
