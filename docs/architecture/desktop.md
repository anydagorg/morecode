# Desktop

`desktop/`: the Electron shell, and how MoreCode is packaged. It knows nothing about problems.

## Decisions

- **D2.** Electron spawns `morecode serve`, waits for it to be healthy, and loads the UI through a
  `morecode://` protocol.
- **D4.** The packages carry the bundled CPython and ruff.
- **D12.** The Docker image runs `morecode serve` and serves the app to a browser on port 4400.
- Wave 1 ships an AppImage, a .deb and the Docker image.

## The shell

The main process and one small preload, and the page has no Node. `src/main.ts` and
`src/preload.cts` are the files that import Electron, and the rest is tested without it. The updater
(wave 3) goes in `src/updates/`; its design is in [`updates.md`](updates.md).

| File | What |
|---|---|
| `main.ts` | single instance, the window, the menu, quitting |
| `server.ts` | finding or starting the server, health, stopping |
| `appimage.ts` | which descriptor keeps the AppImage mounted |
| `connection.ts` | the lifecycle: connecting, connected, failed, closed |
| `proxy.ts` | `morecode://app/…` to the server |
| `status-page.ts` | what covers the window without a server |
| `window-state.ts`, `links.ts`, `paths.ts` | the window's place, which links leave, where things are |
| `bridge.ts`, `preload.cts` | [the bridge](#the-bridge): its types and channels, and what the page gets |
| `updates/ipc.ts`, `updates/port.ts` | the bridge's handlers, and the type of what answers them |
| `backup.ts` | Export in Settings: the backup fetched from the server and written where the save dialog says |
| `updates/settings.ts` | `updates.json`: the toggle and the channel, and `MORECODE_UPDATES=off` |
| `updates/releases.ts` | which kind of install this is, and the channel rule over the release list |
| `updates/state.ts` | the updater's state machine, `apply(machine, event)` |
| `updates/updater.ts` | the updater: the checks and their timers, electron-updater, Restart to update |
| `updates/appimage.ts` | an AppImage update: the new file in the old one's place, and the `morecode` link |
| `updates/deb.ts` | a .deb update: its sha512 checked again, then one `apt-get` through `pkexec` |
| `updates/relaunch.ts` | starting the new version once the app has quit, [not with `app.relaunch`](updates.md#starting-the-new-version) |

Only one app runs per Electron profile; a second launch brings the first one's window forward.

### The server

The data directory is resolved [as `serve` does](core.md#where-the-data-lives). If its
[`server.json`](api.md#morecode-serve) names a server that answers `GET /api/health`, that one is
used. Otherwise the app starts `morecode serve` (a free port on 127.0.0.1, and a new token) and waits
up to 15 s for it to answer. If another client's server is just then starting or stopping on the
same data, the app looks again rather than failing. The server's stderr goes to `serve.log` in the
Electron profile (`~/.config/MoreCode/`); its stdout, which has the token, goes nowhere.

It is started through `bash`, which closes every inherited file descriptor above the standard three
and then becomes the server: Chromium's sockets would otherwise stay open in it, and keep the helper
processes of a killed app alive.

**In an AppImage one descriptor is kept.** The server's binary, runtime and packs are in the mounted
image. Its runtime serves that image from a process of its own, which holds the writing end of a pipe
and unmounts once nobody holds the reading end; the app is given the reading end. The server gets it
too (as descriptor 3, which `bash` then leaves open), so the image stays mounted until the app and
the server have both ended. `src/appimage.ts` finds it by what it is, not by its number: a pipe this
process has open for reading whose writing end is held by a process running the file `$APPIMAGE`.
So Chromium's descriptors are not taken for it, nor is the keepalive of another AppImage that the app
inherited. Chromium's helpers do not hold it, and the judge's runs do not inherit it. An AppImage run
with `--appimage-extract-and-run` has no such pipe.

**Who stops it.** Closing the window (or `SIGINT`, `SIGTERM`) stops a server the app started, and
leaves one the CLI, MCP or a person started. The profile keeps a hash of the token of the last server
the app started (`server-record`), so a server left by a killed or crashed app is still the app's:
the next launch uses it and stops it. A server the app started stops with the app even if a CLI or
MCP client is using it by then; the CLI starts one again at its next command.

### The bridge

The main window has a preload, `dist/preload.cjs`: sandboxed, with context isolation and no Node.
It exposes one object, `window.morecodeDesktop`, and the cover over the window gets none. Its types
are in `bridge.ts`, and `ui/src/shell/desktop.ts` is a copy of that file, which a test holds equal:
after a change, `cp desktop/src/bridge.ts ui/src/shell/desktop.ts`. The design is in
[`updates.md`](updates.md#the-bridge).

A sandboxed preload cannot require a file of ours, so `preload.cts` repeats the channel names, typed
as `bridge.ts` has them. The main process answers only the main frame of its own window on
`morecode://app/`, and checks every argument. The updater answers them: `updates/updater.ts`, made
by `main.ts` ([updates.md](updates.md)). `backup.ts` answers `data.saveBackup()`, the one thing
the page cannot do for itself: it asks for a file with the system's save dialog, then writes the
server's backup there ([updates.md](updates.md#the-bridge)). The smoke test stubs the dialog and
checks the file.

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
is no longer on a screen is dropped. The menu bar is hidden; its shortcuts (quit, editing, reload,
developer tools, full screen) work. It has no zoom: those shortcuts are the page's
([Text sizes](ui.md#text-sizes)), and a zoom that an older version left in the profile is undone
when the page loads.

### The icon

`desktop/build/icon.svg` is the mark of `ui/src/shell/Mark.tsx` on the paper theme's tile, with
its colours written in the file. `desktop/scripts/icon.sh` draws the PNG sizes from it into
`desktop/build/icons/` (16 to 512 px), and those PNGs are committed. electron-builder reads that
directory (`linux.icon`): the .deb installs them into `usr/share/icons/hicolor`, and the AppImage
takes the 512 px one as its `.DirIcon`. The window's icon is `icon.png` in the resources directory
of a package (copied there from the 512 px PNG), or the 512 px PNG of a checkout
(`windowIcon` in `paths.ts`). The UI's favicon is not this icon.

## Running it from a checkout

```
npm run desktop:dev                 # from the root: debug binary, UI and shell, data in .dev-home/
npm run smoke --prefix desktop      # the built app, headless, against the real server
```

The first run downloads Electron. `MORECODE_BIN` names another binary and `MORECODE_HOME` another
data directory. The unit tests are part of `scripts/checks.sh`; the smoke test is not, as it needs
Electron itself, nor is [the end-to-end test](#the-end-to-end-test).

## The end-to-end test

Wave 1 is done when [the plan's script](../plan.md#wave-1-is-done-when-this-passes-it-is-the-end-to-end-test)
passes, and `scripts/e2e.sh` runs it: it builds the UI, a release binary and the shell, lays the
binary out with `runtime/` and `packs/` beside it as a package does, and runs the test with **no
network**, in new user and network namespaces where only loopback is up (a second user namespace
gives back the same uid, so the sandbox has every layer it has outside). `--no-build` tests what is
built. It prints `morecode doctor`'s sandbox level, and in CI anything but `full` fails. A machine
without the cgroup layer fails step 5, which checks the memory figure.

The jobs of `.github/workflows/e2e.yml`:

| Job | When | Steps | On what |
|---|---|---|---|
| `e2e` | every pull request, the merge queue, pushes to `develop` | 1 to 10 | `scripts/e2e.sh`: the checkout's build, and its own `morecode serve` for step 10, then `layout.mjs` and `resize.mjs`; offline, under xvfb |
| `e2e (AppImage)` | `release/*`, `hotfix/*`, by hand | 1 to 9 | `scripts/e2e.sh --appimage`: the AppImage that `Build the AppImage` made on Ubuntu 22.04, as [`package.yml`](#the-package-workflow) does; offline, under xvfb |
| `e2e (Docker)` | `release/*`, `hotfix/*`, by hand | 10 | the [image](#the-docker-image) built there, run on port 4400, with `browser.mjs` given the token from its `/data/server.json`; this one has a network |

"By hand" is `gh workflow run e2e.yml --ref <branch>`.

`scripts/e2e.sh --appimage <file>` extracts the AppImage (`--appimage-extract`, as FUSE cannot mount
inside the test's namespaces) and starts its `AppRun`, as the AppImage itself would, with
`MORECODE_BIN` unset: the app has to find its own server. Steps 7 and 8 run
[the AppImage's `morecode`](#from-a-terminal-and-an-mcp-client): the same `AppRun`, with
`ARGV0=morecode`, which is what the runtime leaves there when the AppImage is run through a link of
that name (a link to the extracted `AppRun` would not set it, and would open the app). The
AppImage's own runtime and mount are not tried.

| Script | Steps |
|---|---|
| `desktop/e2e/wave1.mjs` | 1 to 9 in the Electron app with Playwright, step 7 with the CLI and step 8 with an MCP client over `morecode mcp`'s stdio, all on one data directory |
| `desktop/e2e/browser.mjs` | 10: the app in Chrome, from a `morecode serve` it starts, or from `MORECODE_E2E_URL` |
| `desktop/e2e/layout.mjs` | none of the script's: every screen in Chrome, then in the Electron app, through window sizes from 400 × 400 to 2560 × 1400 and text at 90, 100 and 150 %, checking that [the window never scrolls](ui.md#what-may-scroll) and that [no list cuts a name](ui.md#lists), nor one with names longer than the packs' |
| `desktop/e2e/resize.mjs` | none of the script's: the handles between a problem's [panes](ui.md#the-panes) in Chrome, dragged past both ends in a large and a small window and with text at 90, 100 and 150 %, checking that no control is lost, that the sizes are kept, and that the editor is drawn right |

Step 4 departs from the script's words: no example of Longest Substring expects 2, so a case of the
user's (`"abba"`, expected 2) makes a second buggy version fail with 3 against 2, and the case kept
is the failing example of the first (4 against 3); the next Run has to include it and pass it, and
step 6 finds both cases after the restart. Step 2 counts the Medium problems before it picks the
topic, as the pack's only Sliding Window problem would be the one row either way. Step 9 opens
the problem, and only then holds the machine with a Submit of another problem through the API (Run and Submit are off while the problem's own run goes on): the
held job ends at its time limit after a few seconds.

**Budgets**, printed with what was measured: the cold start (a new data directory and no server,
after a first launch elsewhere has read the files into the page cache) to the problem list under
1.5 s, a search keystroke under 16 ms (the median, in the page) and a Two Sum Run, queued to
verdict, under 300 ms (the median of five). Each is multiplied by
`MORECODE_E2E_FACTOR`: 4 in CI and 2 elsewhere by default, as a shared runner's timings are noisy.

`MORECODE_E2E_DISPLAY=xvfb` draws in an `xvfb-run` display (CI), `x11` on `$DISPLAY`; the default is
headless. A failure from the first window on leaves a screenshot in `MORECODE_E2E_ARTIFACTS`, and
the servers' logs are printed.

## Packages

What a person does with the packages (which one to take, the commands, no FUSE, updates) is in the
README's [Install](../../README.md#install) section, and the release notes carry a short form of it
([RELEASING.md](../RELEASING.md#what-ci-does-on-the-tag)). This part is how they are made and what
they need.

`npm run package --prefix desktop` builds the UI, the release binary and the shell, then, with
electron-builder ([`electron-builder.yml`](../../desktop/electron-builder.yml)), a .deb and an
AppImage of this machine's architecture in `desktop/out/`. x86_64 and aarch64 are built, each on its own
architecture. The binary needs the glibc it was built against or later, so build on the oldest
distribution the packages are for: CI uses Ubuntu 22.04. `MORECODE_PACKAGE_BIN` names a binary built
elsewhere.

```
resources/                  Electron's process.resourcesPath
  morecode                  the server, with the UI embedded
  runtime/python, ruff      as scripts/fetch-runtime.sh left it, `__pycache__` and `.pyc` included
  packs/                    every pack of the checkout's packs/
  app.asar                  the shell: package.json, dist/ and its runtime dependencies
                            (electron-updater, semver: plain JavaScript)
```

The three sit side by side, where the binary [looks for them](judge.md#resolution). Without the
`.pyc` files every run compiles the standard library again; `MORECODE_RUNTIME=<resources>/runtime
cargo test -p morecode-judge --test runtime_precompiled` checks them, and CI does. The script fails
when one of the parts is missing, which electron-builder only warns about.

What the machine needs:

- `/bin/bash`, through which the app starts the server.
- For the full sandbox, bubblewrap and a systemd user session. The .deb recommends `bubblewrap`;
  without it the app works and warns that runs are not fully isolated.
- The AppImage mounts itself with the system's `fusermount3` (or `fusermount`), or runs with
  `--appimage-extract-and-run`. Its runtime is static (`toolsets.appimage` in
  `electron-builder.yml`), so it needs neither libfuse2 nor zlib. Where unprivileged user
  namespaces are not available (Ubuntu 24.04 restricts them with AppArmor) its launcher starts
  Electron with `--no-sandbox`: the page is the app's own, but Chromium's sandbox is then off. The
  .deb installs AppArmor profiles instead, and keeps it
  ([the sandbox on Ubuntu 24.04](#the-sandbox-on-ubuntu-2404-and-later)).

The .deb installs into `/opt/MoreCode/`, with `morecode-desktop` as the command that opens the app.

### From a terminal and an MCP client

Both packages give a `morecode` command: the [CLI and the MCP server](cli-mcp.md), on the same data
as the app.

**The .deb** has it on `PATH` as soon as it is installed. `/usr/bin/morecode` is a link to
`/opt/MoreCode/resources/morecode`, and a file of the package:

```sh
sudo apt install ./MoreCode-*.deb
morecode --version
sudo apt remove morecode-desktop    # the app and the command; your data stays
```

**The AppImage** is the command when it is run by the name `morecode`, and the app by any other name.
Link it once, from the folder it was downloaded to:

```sh
chmod +x MoreCode-*.AppImage
mkdir -p ~/.local/bin
ln -sf "$PWD"/MoreCode-*.AppImage ~/.local/bin/morecode
morecode --version
```

If `morecode` is not found, log out and in once: Ubuntu puts `~/.local/bin` on `PATH` at login, and
only if the folder exists then. After moving or updating the AppImage, run the `ln` again.

**An MCP client** runs `morecode mcp`
([adding it to an agent](cli-mcp.md#adding-it-to-an-agent)), with either package:

```sh
claude mcp add --scope user morecode -- morecode mcp
```

A client that does not have your `PATH` takes the full path, `/usr/bin/morecode` or
`/home/<you>/.local/bin/morecode`.

### The sandbox on Ubuntu 24.04 and later

Ubuntu 24.04 and later restrict unprivileged user namespaces through AppArmor
(`kernel.apparmor_restrict_unprivileged_userns = 1`), and both Chromium's sandbox and the judge's
(bubblewrap, [judge.md](judge.md#sandbox)) need them. AppArmor allows them only to a program that a
profile names by its path.

| | Ubuntu 24.04 and later | Elsewhere |
|---|---|---|
| .deb, server started by the app, `morecode` or an MCP client | full | full |
| AppImage, however it is started | **degraded**, and says why | full |

**The .deb** installs `/etc/apparmor.d/morecode-desktop`, from
[`packaging/apparmor-profile.tpl`](../../desktop/packaging/apparmor-profile.tpl)
(`deb.appArmorProfile`). It holds two profiles: `morecode-desktop` for `/opt/MoreCode/morecode-desktop`
and `morecode-server` for `/opt/MoreCode/resources/morecode`, the binary `/usr/bin/morecode` links
to. Each names one path, which only root can write, leaves the program unconfined otherwise
(`flags=(unconfined)`) and adds the one rule `userns,`. The server gets its profile whoever starts
it, the app included, so the sandbox no longer depends on who started the server first. What it
starts keeps the profile, which is how bubblewrap makes its namespaces; the payload inside them
cannot make more (`--disable-userns`, from bubblewrap 0.8: Ubuntu 24.04 has 0.9).

electron-builder's own install script copies the file into place and loads it, but only where a dry
run of `apparmor_parser` accepts it: AppArmor 4, which the restriction came with. Elsewhere (Ubuntu
22.04, Debian 12's AppArmor 3, a system without AppArmor) it prints that it skips the profile, and
nothing there needs it. Its remove script unloads both profiles and deletes the file; an upgrade
replaces them. Should the server's profile not be loaded, `morecode doctor` says so and gives the
command (`sudo apparmor_parser -r /etc/apparmor.d/morecode-desktop`).

**The AppImage** cannot install a profile, which takes root, and none could be written for it: its
server runs from the mount the AppImage makes at each start, `/tmp/.mount_<random>` (or
`/tmp/appimage_extracted_<hash>` without FUSE), a path any user can create. A profile for that path,
or a pattern of it, would let any program put there make user namespaces too, which is little better
than lifting the restriction for the whole machine, and that is not advised either. So there the
sandbox is degraded, the app warns, and `morecode doctor` (and the server's start-up warning, in
`serve.log`) says why and what to use:

```
sandbox: DEGRADED: submitted code is not fully isolated; it may read what this user can (files, other processes' environments) and reach local sockets
  bubblewrap    no   AppArmor restricts unprivileged user namespaces (kernel.apparmor_restrict_unprivileged_userns = 1) and no profile allows them to /tmp/.mount_morecoCCGkOm/resources/morecode (AppArmor label: unconfined): Exited(1): bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted
  cgroup v2     yes  systemd-run --user scope with cpu, memory and pids delegated
  rlimits       yes  CPU seconds, file size and no core dumps
  separate uid  no   only in a container, for root or CAP_SETUID, CAP_SETGID, CAP_CHOWN and CAP_KILL (the server is not root and lacks those capabilities)
hint: this is the AppImage, whose server runs from /tmp/.mount_morecoCCGkOm, a temporary path that any user can create. A profile names a program by its path, so one for this path would let any program put there make namespaces too: nothing can allow the AppImage alone, and its sandbox stays degraded here. The .deb allows its own server, installed where only root can write: use it on this system
```

On Ubuntu 24.04 and later, use the .deb.

### How the .deb updates

The app updates itself from 0.2.0 on ([updates.md](updates.md)). An install from the .deb is
recognised by its resources in `/opt/MoreCode/resources`, `dpkg-query -W morecode-desktop` naming
the running version, and `/usr/bin/pkexec`; without `pkexec` the Settings say updates are
unavailable. The new .deb downloads on a click on the update button, as the AppImage does.
The next click, **Restart to update**, then:

1. copies it into a new folder of `$TMPDIR` (`/tmp`) that only you can write, and checks its sha512
   against the release's manifest once more;
2. runs `pkexec --disable-internal-agent /usr/bin/apt-get install -y <that copy>`, once. The system's
   password dialog names `/usr/bin/apt-get`, not MoreCode: there is no polkit policy of ours.
   `apt-get` also installs a dependency that the new version added;
3. on success, quits as any quit does (stopping the server it started) and starts
   `/opt/MoreCode/morecode-desktop` again, now the new version
   ([how](updates.md#starting-the-new-version)).

Cancelling the dialog changes nothing: the app goes on, and **Restart to update** stays. When the
dialog cannot be shown (no polkit agent, or you may not administer the machine) or `apt-get` fails,
the button shows why; when it cannot get permission, it also links the release page, which has the
.deb to install by hand (`sudo apt install ./MoreCode-*.deb`). Run as root, as in a container, the app
calls `apt-get` itself.

**How the AppImage does it.** Its runtime leaves the name it was run by in `$ARGV0`.
[`appimage-launcher.sh`](../../desktop/packaging/appimage-launcher.sh) stands where AppRun expects the
Electron binary, and becomes either `resources/morecode` or that binary. No Electron starts for a
command, so it needs no display, and standard input, output and the exit code are the binary's own.
The server that a command starts goes on after it, as with any install, and keeps the image mounted
until it stops. A server left by a killed app loses the image instead
([#150](https://github.com/timscave/morecode/issues/150)).

**Without FUSE** (no `fusermount3`), the AppImage does not start: it prints `Cannot mount AppImage,
please check your FUSE setup` and exits 127, and does not say what works. `fuse3` is the package
that provides `fusermount3` (apt, dnf and pacman alike). Or run the app with
`--appimage-extract-and-run`, and the command with `APPIMAGE_EXTRACT_AND_RUN=1` and `NO_CLEANUP=1`,
in the MCP client's environment too. The image is then unpacked into `$TMPDIR` (`/tmp`) and left
there (about 590 MB), as the server runs from those files. The .deb is the better choice on such a
machine. All of it is in the README, for people who have only that.

### Trying them

`desktop/scripts/package-smoke.sh` tries both on a clean Ubuntu 24.04 container with a virtual
display and no network: the .deb installs, opens its window on the problems, its own server accepts
Two Sum, and it goes through the rest of the smoke test; the AppImage opens and judges. Then each
`morecode` (the .deb's, and the link to the AppImage) submits, shows its history and serves MCP
([`cli-smoke.mjs`](../../desktop/scripts/cli-smoke.mjs)), and `apt remove` must leave no file of the
.deb's. The container has no bubblewrap and no FUSE, so neither the full sandbox nor the AppImage's
own mount is tried there.

A container has no AppArmor policy of its own either, so the .deb's profiles are tried on a machine:
`desktop/scripts/apparmor-smoke.sh <deb>`, as a user with sudo, leaves AppArmor's restriction as it
is. Where it is on, bubblewrap must be refused before the install, and the install must load the
app's profile and the server's. Wherever it runs, `morecode doctor` must say `full`, and so must the
server, whether `morecode` starts it and the app then uses it or the app starts it and `morecode`
then uses it; `apt remove` must unload both profiles and delete their file. It needs a systemd user
manager, python3 and `xvfb-run`, and installs bubblewrap. The `package` workflow runs it on Ubuntu
24.04 runners, with `MORECODE_REQUIRE_RESTRICTION=1` so that a runner without the restriction
fails.

### Trying the updates

`desktop/scripts/update-smoke.sh` updates the real packages on a clean Ubuntu 24.04 container, on a
virtual display, with no network once the packages are in it. It is `package-smoke.sh` for the
updater ([updates.md](updates.md#tests-all-offline)):

```sh
npm run package --prefix desktop     # the current packages, if desktop/out has none
desktop/scripts/update-smoke.sh      # builds the 99.0.0 ones, then runs the four cases below
```

It builds the same app again as version `99.0.0` into `desktop/out/99.0.0/`
(`MORECODE_PACKAGE_VERSION`, with the binary the first build made), so what is installed is the
real package and what it updates to is a real, newer one. Only the app's own version is bumped: the
server inside it still reports the current one. The fake feed of the unit tests
(`desktop/test/fake-feed.ts`) serves them as GitHub does, with manifests written by
`release.py manifest`, and the app is pointed at it with `MORECODE_UPDATE_FEED`. Each case has a
home of its own and starts the app as a person would, then drives its window over Chromium's
debugging port: Playwright's launcher would not survive the app's restart.

| Case | Runs as | Checks |
|---|---|---|
| `appimage` | the user | with `MORECODE_UPDATES=off` the feed sees no request. Then the AppImage, mounted through FUSE, solves Two Sum, finds the update and waits: no package is downloaded until **Download** (pressed through the bridge). On **Restart to update**: the old file is gone, the new one has another inode, the name of `99.0.0` and the served bytes, `~/.local/bin/morecode` points at it, and the app comes back on `99.0.0` with a new server from the new image |
| `appimage-extracted` | the user | the same on a machine with no `fusermount3` (removed from the container; the plain AppImage exits 127), run with `--appimage-extract-and-run` ([#242](https://github.com/timscave/morecode/issues/242)): the server runs from `/tmp/appimage_extracted_<md5>`, and after the click the new AppImage replaces the old, **comes back unpacked** (`APPIMAGE_EXTRACT_AND_RUN=1`, the new file's own folder, nothing mounted), and the `morecode` link works as README's has it |
| `deb` | the user, with a stand-in `pkexec` | off, as above. A dismissed dialog (exit 126): one `pkexec` call with the `apt-get` command, the app and its server still running, `dpkg-query` unchanged, **Restart to update** still there. Then a granted one, which runs the command through `sudo -n` (allowed only for `/usr/bin/apt-get`): installed, and the app comes back on `99.0.0` |
| `deb-root` | root | `apt-get` runs with no `pkexec` (the stand-in is never called), installed, back on `99.0.0` |

What comes back is the same in each: the new version in the bridge, a new server that answers and
judges, the solved problem in its history, `NoNewPrivs: 0` (see
[starting the new version](updates.md#starting-the-new-version)), and, after its own first check, `idle` with the
feed asked again and nothing offered.

The `appimage` case is **mounted**, as on a user's machine, so the container gets `/dev/fuse` and
`SYS_ADMIN`; the script stops without `/dev/fuse`. `appimage-extracted` runs after it, once the
script has deleted `fusermount3` from the container (nothing after it needs FUSE). `pkexec` is a script of the
container's, since a container has no polkit and no password dialog, which is what this cannot try
(the dialog is tried by hand on a desktop, [the .deb issue](https://github.com/timscave/morecode/issues/219)).
Like the others, it needs packages built on the oldest distribution they are for (Ubuntu 22.04
runs them in CI).

## The Docker image

[`Dockerfile`](../../Dockerfile): the UI, the release binary and the pinned runtime are built in
stages of their own, and the image holds the same three parts side by side in `/opt/morecode/`, on
Debian slim. It runs `morecode serve --host 0.0.0.0 --allow-remote --port 4400`.

```sh
docker build -t morecode:dev .      # from the root of the checkout
docker run -p 127.0.0.1:4400:4400 -v morecode:/data morecode:dev
```

A release pushes the same image as `ghcr.io/timscave/morecode:<version>`. The server listens on port
**4400** in the container. The log has the address to open, with its token (`docker logs`), which is
new at each start; a script reads it from `/data/server.json` (`docker exec <container> cat …`). Inside,
`docker exec <container> morecode …` is the CLI. `-p 4400:4400` also works, and then other machines
on the network reach the port too: the token is all that stands in the way.

**Data** is in `/data` (`MORECODE_HOME`). A named volume gets the right owner by itself; a bind
mounted folder must belong to uid 10001. A backup comes out and goes back through the CLI, as a
file in `/data` that `docker cp` moves: `docker exec <c> morecode backup /data/backup.db --force`,
then `docker cp <c>:/data/backup.db .`; and `docker cp backup.db <c>:/data/backup.db`, then
`docker exec -u root <c> chown morecode: /data/backup.db` (`docker cp` keeps the host's uid and
mode, and the backup is `0600`, so the server's user could not read it), then
`docker exec <c> morecode restore /data/backup.db --yes`. A shell that keeps bytes as they are can
pipe them instead, with `backup -` and `docker exec -i … restore - --yes`.

**Days** are the container's, UTC unless you say where you are, as in `-e TZ=Europe/Paris`. A review
[comes back](core.md#reviews) at midnight there.

**Not root, yet one uid per run.** The server is the user `morecode` (10001). The judge's
[separate uid](judge.md#layers) needs `CAP_SETUID`, `CAP_SETGID`, `CAP_CHOWN` and `CAP_KILL`, which
the binary carries as file capabilities; it is executable by the server's group only, and a run
holds none of them. They come from Docker's default set, so:

| `docker run` with | Then |
|---|---|
| nothing special, or `--cap-drop ALL` plus `--cap-add` of the four | container mode |
| `--cap-drop ALL` alone | the server does not start: `Operation not permitted` |
| `--security-opt no-new-privileges` | the capabilities are not granted: **degraded**, runs share the server's user and can read its data |
| `--user` another | it cannot execute the binary |

**What keeps runs apart** from the server and from each other:

- The entrypoint sets `umask 077`, so the database, the backups and `server.json` are the server's
  alone; `/data` itself is `0700`.
- `/tmp` and `/var/tmp` are `1771 root:morecode` and `/run/lock` is root's, so a run cannot write
  there; what it writes in `/dev/shm` or its own folder is removed when it ends.
- `tini` is the first process and reaps what runs leave behind.

**What does not:** the network is the container's, and open to submitted code by design. Run the
container on a network that reaches nothing you mind, if that matters.

`docker/smoke.sh <image>` starts an image on an empty volume and checks all of this, a Two Sum
submission included, and that the history outlives a restart and a new container on the same volume
(the README's update); `docker/test-sandbox.sh <image>` runs the judge's tests and its hostile corpus
inside it. Both also take `CONTAINER_ENGINE=podman`. CI runs both on amd64 and on a native arm64
runner, the image a Mac's Docker Desktop runs; under QEMU's user-mode emulation of arm64 a run fails
with `Function not implemented`, so emulation is no test of it.

The README's Docker steps for macOS and Windows were followed on Windows 11 Enterprise, build 26300
(an evaluation copy in a KVM virtual machine) with Docker Desktop 4.103.0, its WSL 2 back end and
its defaults: Docker Desktop asks for `wsl --install` on a new Windows, and its sign-in can be
skipped. They are not yet tried on a Mac (#346).

## The `package` workflow

[`package.yml`](../../.github/workflows/package.yml) runs on pull requests that touch packaging or
the sandbox, on `release/*` and `hotfix/*`, and on `v*` tags; it is not a required check. For x86_64
and aarch64 it builds and tries both packages, and [updates them](#trying-the-updates) (kept as
artifacts for 14 days), tries the .deb on an Ubuntu 24.04 runner with AppArmor's restriction on
([`apparmor-smoke.sh`](#trying-them)), and builds the image. Only a
`v*` tag pushes images: `ghcr.io/timscave/morecode:<version>` for both architectures, and `latest`
unless the version is a pre-release. The tag then creates the GitHub Release with the packages and
their checksums ([releasing](../RELEASING.md)).
