# Updates

How the desktop app updates itself (wave 3, from 0.2.0 on). The shell asks GitHub for a newer
version, downloads it in the background, and installs it when the user presses **Restart to
update**. It is the one part of MoreCode that goes online at run time, and only when the Settings
allow it. The server, the CLI, the MCP server and the Docker image do not update themselves.

Users of 0.1.x have no updater: they install 0.2.0 by hand once, and its release notes say so.

## Decisions (agreed 2026-12-11)

- **On by default.** The app checks at start-up and every few hours. Without a network it says
  nothing. A Settings toggle stops it ever going online.
- **AppImage:** downloads the new AppImage and replaces itself on **Restart to update**, with no
  password. **.deb:** downloads the new .deb and installs it through `pkexec`, the system's password
  dialog.
- **electron-updater** downloads both and checks each file's sha512 against the update manifest
  published with the release.
- **Channels:** Stable and Nightly, chosen on the Settings screen. Stable gets only releases that are
  not prereleases. Nightly also gets the nightly prereleases and the release candidates. Going back
  from Nightly to Stable never downgrades: the app waits for the next stable version above its own.
- **Nightly builds** come from a workflow that runs each night only if `develop` has new commits.
  Each one is a GitHub prerelease versioned above the last stable, and only the last 7 are kept.
  A nightly is not a release in [RELEASING.md](../RELEASING.md)'s sense: no changelog section, no
  Docker image, and `latest` does not move.
- **UI:** a button at the foot of the sidebar (on a problem, at the right end of its bar), hidden
  until an update exists. The UI reaches the
  shell through a preload bridge. Where there is no bridge (a browser, Docker, `npm run dev:mock`),
  the button never renders.

## Where each piece lives

| Piece | Where | Knows |
|---|---|---|
| The update settings | `desktop/src/updates/settings.ts`, the file `updates.json` in the Electron profile | the toggle and the channel |
| Choosing a release | `desktop/src/updates/releases.ts`, pure | the GitHub release list, semver, the channel rule |
| The state machine | `desktop/src/updates/state.ts`, pure `apply(state, event)` | the states below |
| The updater | `desktop/src/updates/updater.ts` | electron-updater, the timers, the queue check |
| The AppImage install | `desktop/src/updates/appimage.ts` | `$APPIMAGE`, the `morecode` link |
| The .deb install | `desktop/src/updates/deb.ts` | `pkexec`, `apt-get` |
| The bridge | `desktop/src/bridge.ts` (types, channel names), `desktop/src/preload.cts` | IPC only |
| The UI's copy of the bridge | `ui/src/shell/desktop.ts`, with `useDesktop()` | the types, nothing of Electron |
| The button | `ui/src/shell/UpdateButton.tsx`, in `Sidebar.tsx` and `WorkspaceBar.tsx` | the bridge's state |
| The Settings section | `ui/src/screens/settings/Updates.tsx` | the bridge's settings |
| The manifests | `scripts/release.py manifest` | the packages of one release |
| The nightly builds | `.github/workflows/nightly-build.yml`, `scripts/release.py nightly …` | `develop`, the tags |

`main.ts` and `preload.cts` are the only files that import `electron`. `updater.ts` is handed
electron-updater's updater and an app adapter by `main.ts`, so it is tested in Node without
Electron, like the rest of `desktop/src`. electron-updater is given an app adapter of ours
(`engineApp`) and Electron's HTTP client (Node's in the tests). Its `app-update.yml`, which
electron-builder writes only for an app that publishes with it, is written by the shell into
electron-updater's cache folder (`~/.cache/morecode-desktop-updater/`), where it names that folder.
Its `pending/` holds a download.

## Which kind of install

The shell decides once, at start-up:

| Condition | Kind |
|---|---|
| not packaged (a checkout, `npm run desktop:dev`) | `unsupported` |
| `$APPIMAGE` is set, absolute, its folder is writable by the user, and the runtime mounted the image | `appimage` |
| the same, run with `--appimage-extract-and-run` (see [below](#an-appimage-run-unpacked)) | `appimage`, started unpacked again |
| `$APPIMAGE` is set but its folder is not writable | `unsupported` ("the AppImage's folder is read-only") |
| `$APPIMAGE` is set, but `$APPDIR` names an unpacked image and is not what the runtime makes | `unsupported` ("it is not clear whether this AppImage was mounted or unpacked") |
| the resources directory is `/opt/MoreCode/resources`, `dpkg-query -W morecode-desktop` names the running version, and `/usr/bin/pkexec` exists | `deb` |
| the same without `pkexec` | `unsupported` ("pkexec is not installed") |
| anything else (an AppImage unpacked by hand and run from its `AppRun`, which has no `$APPIMAGE`; a copied folder) | `unsupported` |

### An AppImage run unpacked

A machine without `fusermount3` cannot mount the AppImage, and [the README](../../README.md#install)
tells it to run `./MoreCode-*.AppImage --appimage-extract-and-run` (or to set
`APPIMAGE_EXTRACT_AND_RUN=1`). The runtime then unpacks the image into `${TMPDIR:-/tmp}/appimage_extracted_<md5
of the file>`, and runs `AppRun` from there. It sets `$APPIMAGE` and `$APPDIR` as it does for a mount, so the updater sees an
`appimage`. It takes `--appimage-extract-and-run` out of the arguments before the app sees them, and
sets no `APPIMAGE_EXTRACT_AND_RUN` for the argument: the app cannot read how it was started from
its own arguments or from that variable.

Tried on Ubuntu 24.04 with no `fusermount3` ([#242](https://github.com/anydagorg/morecode/issues/242)),
the update was downloaded and installed, the app quit, and **nothing came back**: the new file
replaced `$APPIMAGE`, but it was started with neither the argument nor the variable, so it tried to
mount itself, found no `fusermount3`, and the runtime exited with 127, with no one to hear it. The
same AppImage started plain exits 127 there.

So the shell reads how it was started from what the runtime set: `$APPDIR` is
`${TMPDIR:-/tmp}/appimage_extracted_<32 hex digits>` exactly, and the resources directory is inside
it (`appImageRun` in `updates/releases.ts`). Then the new file is started with
`APPIMAGE_EXTRACT_AND_RUN=1` added to the environment ([how](#starting-the-new-version)), and
unpacks itself into the folder of its own hash. A `$APPDIR` with any part named
`appimage_extracted_…` that is not exactly that, or whose resources are elsewhere (another
AppImage's variables, inherited), is not guessed at: the install is `unsupported`. A mount (`$APPDIR`
is `/tmp/.mount_<random>`, or unset) is as before, and gets nothing added.

The new file unpacks beside the old one's folder, not into it (the name is the file's hash), so
the two do not meet. The AppImage's runtime (`toolsets.appimage` in `electron-builder.yml`)
leaves the folder it unpacked in `/tmp`, about 590 MB of it, when the app ends (the smoke test saw
it stay): an unpacked run leaves one for each version until `/tmp` is cleared, as it does for the
README's workaround today. A server that the CLI started from the old folder keeps running the old
version, as for any other install ([below](#starting-the-new-version)). The update smoke test has
the case (`appimage-extracted`).

It does not use electron-updater's own guess (`resources/package-type`), as `package.mjs` builds the
AppImage from the .deb's unpacked folder. It makes the `AppImageUpdater` or the `DebUpdater` itself.

`process.arch` picks the manifest: `x64` reads `latest-linux.yml`, `arm64` reads
`latest-linux-arm64.yml` (electron-updater's own names), and anything else is `unsupported`.

## The update settings

`~/.config/MoreCode/updates.json`, beside `window-state.json`:

```json
{ "enabled": true, "channel": "stable" }
```

A missing or unreadable file, or a value of the wrong type, is the default: on, Stable. It is
written whole to a temporary file and renamed. `MORECODE_UPDATES=off` in the environment forces it
off whatever the file says, and the Settings show the toggle off and disabled. Tests, the smoke
tests and `scripts/e2e.sh` set it.

Not in the server's store, because:

- the file must be read **before any update code runs**: a check must not depend on the server
  having started, and "off" must hold even when the server cannot start;
- only the shell updates anything. The server, the CLI, MCP and Docker would hold a setting they
  never use, and the server would have to know about the shell (`CLAUDE.md`'s layers);
- it belongs to this install. Two installs on one data directory (an AppImage and a .deb) each keep
  their own.

## Choosing a release

A channel is a rule over the list of releases, not a file of its own. The shell asks for the list
and picks the version. electron-updater then reads that release's manifest and downloads its file.

1. `GET https://api.github.com/repos/anydagorg/morecode/releases?per_page=50`, with no token. This
   is one request per check, and the limit for an address with no token is 60 an hour.
2. Keep each release whose tag, without a leading `v`, is semver, that is not a draft, and whose
   assets include this architecture's manifest. 0.1.x has none, so it is never offered.
3. **Stable** keeps those with `prerelease: false` and no `-` in the version. **Nightly** keeps them
   all: stable versions, release candidates (`v0.2.0-rc.1`) and nightlies (`0.2.0-nightly.20261211`).
4. The newest by semver precedence, if it is **strictly above** the running version, is the update.
   Otherwise there is none.
5. electron-updater gets the generic provider at
   `https://github.com/anydagorg/morecode/releases/download/<tag>/`, `autoDownload` on,
   `autoInstallOnAppQuit` off, `allowDowngrade` off and `disableDifferentialDownload` on. Its
   `channel` is never set, as setting it turns `allowDowngrade` on. A manifest whose version is not
   its tag's is a failed check.

**Why not electron-updater's GitHub provider as it is.** Its choice of release (electron-updater
6.8.11, `GitHubProvider.getLatestVersion`) cannot express the channels. With `allowPrerelease` and a
stable running version, it takes the newest release *by date*, which may be lower than another one.
On a nightly (`currentChannel` `nightly`), it takes only other `nightly` tags. A stable 0.2.0 or a
`0.2.0-rc.1` is then never offered. Choosing the tag ourselves and handing electron-updater that
release keeps everything else it does: the manifest, the sha512 check, the download, progress,
and the AppImage swap. The files still come only from this repository's GitHub releases.

So, with `0.2.0` installed on Nightly:

| Releases | Offered |
|---|---|
| `v0.2.0`, `0.3.0-nightly.20261220` | `0.3.0-nightly.20261220` |
| `v0.2.0`, `v0.2.1`, `0.3.0-nightly.20261220` | `0.3.0-nightly.20261220` (above `0.2.1`) |
| `v0.3.0-rc.1`, `0.3.0-nightly.20261222` | `0.3.0-rc.1` (`nightly` sorts before `rc`) |

And with `0.3.0-nightly.20261220` installed, after switching to Stable: nothing until `v0.3.0`.
`v0.2.1` is lower, so it is not offered.

After an rc is published, the nightlies of that version sort below it. A Nightly user stays on the
rc until the release, then takes the next minor's nightlies. That is what the rc is for.

## The state machine

| From | Event | To |
|---|---|---|
| start-up | not an install this can update | `unsupported`, for good |
| start-up | the toggle is off | `disabled` |
| start-up | the toggle is on | `idle` |
| any but `unsupported` | the toggle turned off | `disabled` |
| `disabled` | the toggle turned on | `idle`, then a check |
| `idle` | the timer, or Check now | `checking` |
| `checking` | no newer version, or the check failed | `idle` |
| `checking` | a newer version | `available` |
| `available` | the download starts (at once) | `downloading` |
| `downloading` | the file is whole and its sha512 matched | `ready` |
| `downloading` | the download failed, or the sha512 did not match | `error`, `stage: "download"` |
| `ready` | Restart to update, while a run is going | `ready` (the answer is `busy`) |
| `ready` | Restart to update | `installing` |
| `installing` | the user dismissed the password dialog | `ready` (the answer is `cancelled`) |
| `installing` | the install failed | `error`, `stage: "install"` |
| `installing` | the install succeeded | the app relaunches on the new version |
| `error` (download) | Retry, or the next timer | `checking` |
| `error` (install) | Retry | `ready` |
| `checking` to `error` | the channel changed | `idle`, then a check |

| State | Means | The button |
|---|---|---|
| `unsupported` | not an install this can update ([why](#which-kind-of-install)); never changes | none |
| `disabled` | the toggle is off: no timer, no request | none |
| `idle` | nothing to do; `checkedAt` is the last answered check | none |
| `checking` | asking GitHub | none |
| `available` | a newer version; its download starts at once | a dot |
| `downloading` | with `percent` | a ring that fills |
| `ready` | the file is downloaded and its sha512 matched | **Restart to update** |
| `installing` | after the click; for a .deb, the password dialog is open | **Installing…**, disabled |
| `error` | a download or an install failed, with `stage` and a short `message` | a warning, the message, **Retry** |

- **When it checks.** 10 s after the window shows, then every 4 hours, and on resume from sleep when
  the last check is older than that. "Check now" in the Settings checks at once. Nothing checks in
  `disabled`, `unsupported`, `downloading`, `ready` or `installing`.
- **A failed check is silent.** It goes back to `idle` and logs one line to `updates.log` in the
  profile: no network, a DNS failure, a timeout, a 403 or 429 from the rate limit, or a 5xx. Only
  "Check now" shows why it failed.
- **A failed download is not silent**, since the user has seen the dot: `error` with
  `stage: "download"` and **Retry**. A sha512 that does not match is such a failure, and the file is
  deleted. The next timed check also retries it.
- **A downloaded update survives a restart.** It stays in electron-updater's cache. The next launch
  checks again, finds the same version, matches the cached file's sha512 and goes straight to
  `ready`. Quitting never installs (`autoInstallOnAppQuit` off): a password dialog at quit would be
  a surprise.
- **Turning updates off** cancels a check or download under way, deletes the pending download and
  goes to `disabled`. Turning them on goes to `idle` and checks at once.
- **Changing the channel** cancels what is under way. It drops a downloaded update the new channel
  would not offer, such as a nightly when the channel is now Stable, and checks at once.

### Restart to update

1. **Not while a run is going.** The shell asks its server `GET /api/machine`. If `load.running` or
   `load.queued` is above 0, nothing happens, and the answer is `busy`. The UI says "A run is going:
   restart when it ends", and the button stays. This counts runs from the CLI and MCP too. With no
   server to ask, nothing is running.
2. **AppImage:** the new file replaces `$APPIMAGE`. The app quits and stops the server it started, as
   any quit does, and the new file starts **after** that, once this app has released its
   single-instance lock. electron-updater's own `quitAndInstall(…, true)` starts the new file
   before it quits, and that would race the lock: the new app would see this one, hand over and
   exit. So the shell installs without electron-updater's relaunch, and starts the new file itself
   from `will-quit` ([how](#starting-the-new-version)), with the same arguments. If the old
   name held a version (`MoreCode-0.2.0-x86_64.AppImage`), the new file takes the new name and the
   old one is removed. The new file is copied beside the old one and renamed into place, so no one
   sees half a file; the running app keeps the old inode. The shell then also points
   `~/.local/bin/morecode` at the new file, when that is a link to the old one
   ([the CLI link](desktop.md#from-a-terminal-and-an-mcp-client)), and leaves any other file alone.
3. **.deb:** see [below](#the-deb-and-pkexec). On success the app quits as above, and starts
   `/opt/MoreCode/morecode-desktop` again.

### Starting the new version

Not with Electron's `app.relaunch`, which the packaged apps showed to be wrong
([#237](https://github.com/anydagorg/morecode/issues/237)): on Linux its relauncher process sets
`no_new_privs`, and the new app inherits it. A setuid program then gets nothing from its bit, so
the new AppImage could not mount itself (the setuid `fusermount`) and the app closed for good, and a
new .deb app could not ask for its next update (the setuid `pkexec`).

`updates/relaunch.ts` starts it from the app's own process instead, in `will-quit` once the server
is stopped and the lock released: a detached `/bin/bash` that waits for the app's pid to end (at most
10 s), then `exec`s the new file with `process.argv.slice(1)`, the arguments this app had, and the
environment it has, but none of its file descriptors (a debugging port it listens on, or the
AppImage's keepalive pipe, would be held by the new app). The program and its arguments are
positional parameters of the script and are never parsed by a shell. The update smoke test checks that what comes back has `NoNewPrivs: 0`.

An AppImage that ran unpacked is started with `APPIMAGE_EXTRACT_AND_RUN=1` added to that environment
(`relaunchEnv` in `updates/releases.ts`), as the argument that did it was taken away by the runtime
([above](#an-appimage-run-unpacked)). A mounted AppImage and the .deb get nothing added.

A server that the CLI, MCP or a person started keeps running the old version until it stops. The
app uses it, as it uses any server it finds ([desktop.md](desktop.md#the-server)), so the page it
serves is the old one until then. A server of an old AppImage keeps that image mounted, as now.

## The .deb and pkexec

The download is electron-updater's `DebUpdater`, but not its install. Its install runs `dpkg -i`,
and when that fails for any reason (a cancelled dialog included) it runs
`apt-get install -f -y` through a second password dialog. `deb.ts` runs one command instead:

```
pkexec --disable-internal-agent /usr/bin/apt-get install -y <the downloaded .deb>
```

Before it runs, the shell copies the download into a new folder of `$TMPDIR` (`mkdtemp`, mode
0700) and checks the copy's sha512 against the manifest's, which the updater kept from the check
(`Downloaded.sha512`, not electron-updater's `update-info.json` on disk). The copy, and each folder
above it, must be the user's or root's and writable by no one else, unless sticky (`/tmp`), so no
other user can swap what `apt-get` reads as root. The argument is that copy's absolute, real path.
`pkexec` is spawned with its arguments as a list, never through a shell, and with no timeout: the
dialog waits for the user. The copy is removed afterwards, whatever the outcome; electron-updater's
download stays in its cache.

`apt-get` installs the missing dependencies that `dpkg -i` would leave broken. The new files
replace the running ones, which keep their old inodes, so the app goes on until it starts again
([how](#starting-the-new-version)) on the same `/opt/MoreCode/morecode-desktop`, after the usual
quit stopped the server it started. Run as root (a container), it calls `apt-get` directly, and its
126 or 127 are `apt-get`'s failures, not a cancel.

| `pkexec` exits | Then |
|---|---|
| 0 | relaunch |
| 126: the user dismissed the dialog | back to `ready`, "Update cancelled", no second dialog, nothing changed |
| 127: not authorized, or no authentication agent | `error`, `stage: "install"`, "Could not get permission to install", with `releasePage` set to the release's page |
| anything else (`apt-get` failed) | `error`, `stage: "install"`, with the last line of `apt-get`'s stderr |
| the copy's sha512 is not the manifest's, or its folder is not private | `error`, `stage: "install"`, "Not installed: …", and `pkexec` is not run |

The `pkexec` dialog names `/usr/bin/apt-get`, not MoreCode. There is no polkit policy of our own: it
would need root at install time, and the .deb's `postinst` stays as it is.

## The bridge

The main window gets a preload script, `dist/preload.cjs`. It is CommonJS, as a sandboxed preload
must be. It exposes one object with `contextBridge`, and the page still has no Node
(`contextIsolation`, `sandbox`, no `nodeIntegration`). The status page and other views get no
preload.

```ts
// desktop/src/bridge.ts; ui/src/shell/desktop.ts is the same file, and a test holds them equal.
export type Channel = "stable" | "nightly";

export interface UpdateSettings {
  readonly enabled: boolean;
  readonly channel: Channel;
  /** `MORECODE_UPDATES=off`: the toggle is shown off and cannot be changed. */
  readonly forcedOff: boolean;
}

export type UpdateState =
  | { readonly kind: "unsupported"; readonly reason: string }
  | { readonly kind: "disabled" }
  | { readonly kind: "idle"; readonly checkedAt: string | null }
  | { readonly kind: "checking" }
  | { readonly kind: "available"; readonly version: string }
  | { readonly kind: "downloading"; readonly version: string; readonly percent: number }
  | { readonly kind: "ready"; readonly version: string }
  | { readonly kind: "installing"; readonly version: string }
  | {
      readonly kind: "error";
      readonly version: string;
      readonly stage: "download" | "install";
      readonly message: string;
      /** The release page, when the .deb can be installed by hand. */
      readonly releasePage?: string;
    };

export type CheckResult =
  | { readonly ok: true; readonly state: UpdateState }
  | { readonly ok: false; readonly message: string };

export type RestartResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "busy" | "cancelled" | "failed"; readonly message: string };

export type SaveBackupResult =
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly reason: "cancelled" }
  | { readonly ok: false; readonly reason: "failed"; readonly message: string };

export interface DesktopBridge {
  /** Bumped when this interface changes; the UI uses only a version it knows. */
  readonly version: 3;
  readonly appVersion: string;
  readonly data: {
    /** Asks for a file with the system's save dialog, and writes the server's backup to it. */
    saveBackup(): Promise<SaveBackupResult>;
  };
  readonly updates: {
    state(): Promise<UpdateState>;
    /** Called with each new state; returns the function that stops it. */
    onState(listener: (state: UpdateState) => void): () => void;
    check(): Promise<CheckResult>;
    retry(): Promise<void>;
    restart(): Promise<RestartResult>;
    settings(): Promise<UpdateSettings>;
    setSettings(change: Partial<Pick<UpdateSettings, "enabled" | "channel">>): Promise<UpdateSettings>;
  };
}

declare global {
  interface Window {
    readonly morecodeDesktop?: DesktopBridge;
  }
}
```

- **IPC.** One `ipcMain.handle` per method (`updates:state`, `updates:check`, `updates:retry`,
  `updates:restart`, `updates:settings`, `updates:set-settings`). Each state change is sent to the
  window as `updates:changed`. A handler answers only the main window's main frame on
  `morecode://app/`. It checks the argument's shape and refuses anything else (`answerer` in
  `updates/ipc.ts`, which the backup's handler uses too).
- **Saving a backup** (`data:save-backup`, `desktop/src/backup.ts`). Settings' **Export…** in the
  desktop app calls `data.saveBackup()`. The main process fetches `GET /api/backup` with the token
  (the page has none), asks the system's save dialog for a place (`morecode-backup-<date>.db` in
  Downloads to start with), and writes the bytes there. Cancelling the dialog writes nothing and
  answers `cancelled`; any other failure answers `failed` with its words. The page cannot name the
  path: a browser has no such dialog and downloads the same route's answer instead.
- **The release page.** A 127 from `pkexec` gives the install error a `releasePage`: the release's
  page on GitHub, where the .deb can be downloaded by hand. No other install or download failure sets
  it. The UI offers it as a link that opens outside the app.
- **Versions apart.** The UI comes from the server and the bridge from the shell, and after an update
  they can differ for a while. A UI with no bridge, or with a `version` it does not know, renders no
  button and no Updates section. The 0.1.x shell has no bridge.
- `useDesktop()` returns the bridge or `null`. The mock API has none, so `npm run dev:mock` shows
  neither the button nor the Settings section. UI tests pass a fake bridge.

## The UI

**The button** is at the foot of the sidebar, above Settings, and the last item of a problem's bar
([ui.md](ui.md#the-update-button)). It renders nothing in `unsupported`, `disabled`, `idle` and
`checking`.

- `available`: a small dot on a download icon, with a tooltip and an accessible name, such as
  "MoreCode 0.2.1 is downloading".
- `downloading`: an SVG ring around the icon, filled to `percent`, with the same name and the
  percentage.
- `ready`: a text button, **Restart to update**. On `busy` or `cancelled` a short message shows
  beside it for a few seconds, and the button stays.
- `installing`: **Installing…**, disabled.
- `error`: a warning icon, the short message (the full one in the tooltip) and **Retry**, which calls
  `retry()`. When the shell gives a `releasePage`, a **Release page** link opens it in the system
  browser, outside the note whose message is cut with an ellipsis, so it stays visible and clickable
  at every width. A download error downloads again. An install error goes back to `ready`.

Its colours are `--mc-*` variables only, the ring's stroke included. It is never in the way of the
navigation. In the sidebar what it says (the error, a refused restart) takes a line of its own above
the button. At 900 px and below, which covers the app's smallest width (800 px), it shows only its
icon, the text moves to the tooltip, and the Release page link is an icon too; in the sidebar's
rail that icon sits over the button, and a refused restart is said beside the rail's foot, over the
screen, as the rail is too narrow to hold it.

**Settings** has an **Updates** section between Your progress and Advanced, shown only with the
bridge (`screens/settings/Updates.tsx`):

- **Look for updates**, a switch: "Asks GitHub for a newer version every few hours. When it is off,
  MoreCode never goes online." Disabled, with the reason, when `forcedOff`. With it off, the rows
  below are not shown;
- **Channel**: Stable, or Nightly, "a build of `develop` each night; it can break". Under it: "Going
  back to Stable keeps this version until a stable one is newer";
- **MoreCode up to date?**, with "Version X. Last checked …" and **Check now**, whose answer ("Up to
  date", the version found, or why the check failed) follows; an install error with a release page
  also links it;
- one line on what the shell is doing, and why updates are `unsupported` when they are. When an
  update is ready it says to use **Restart**, at the foot of the sidebar.

## Release assets and manifests

Every release, stable, rc or nightly, has the same files:

```
MoreCode-<version>-x86_64.AppImage
MoreCode-<version>-amd64.deb
MoreCode-<version>-arm64.AppImage
MoreCode-<version>-arm64.deb
SHA256SUMS
latest-linux.yml          the x86_64 AppImage and the amd64 .deb
latest-linux-arm64.yml    the arm64 AppImage and the arm64 .deb
```

`scripts/release.py manifest <version> <dir>` writes the two manifests from the packages. They are
not electron-builder's own, as `package.mjs` runs it once for each package and its second run would
overwrite the first one's manifest. The format is what electron-updater reads:

```yaml
version: 0.2.1
files:
  - url: MoreCode-0.2.1-x86_64.AppImage
    sha512: <base64 of the SHA-512 of the file>
    size: 187654321
  - url: MoreCode-0.2.1-amd64.deb
    sha512: <…>
    size: 123456789
path: MoreCode-0.2.1-x86_64.AppImage
sha512: <the AppImage's>
releaseDate: "2026-12-20T03:43:00.000Z"
```

`release.py publish` writes them for every tagged release. The nightly job writes them for each
nightly. There are no blockmaps, so a download is always the whole file.

## Nightly builds

`.github/workflows/nightly-build.yml`, separate from `nightly.yml`'s deep tests:

1. **Decide.** It runs at 03:43 UTC and by hand, one run at a time. It checks out `develop` with its
   tags. If the newest nightly's tag points at `develop`'s head (`release.py nightly changed`), it
   stops: nothing changed.
2. **Version.** `release.py nightly version` takes the highest `v*` tag without a `-` (`v0.1.1`),
   adds one to its minor version and appends the UTC date: `0.2.0-nightly.20261211`. A second build
   the same day (by hand) appends `.2`, `.3`… The tag is the version **without** `v`, so:
   - `package.yml` (`tags: v*`) does not run on it: no Docker image, no `latest`;
   - the ruleset that makes `v*` tags immutable does not hold it, so it can be deleted;
   - `release.py`'s changelog, which reads `v*` tags only, never counts it.
3. **Build.** It calls `package.yml` as a reusable workflow, with the commit decided on, the
   version and with Docker off. That builds and tries the AppImages and .debs on both architectures as for a release. The
   version is written into the checkout with `release.py bump` (not committed), so `--version`,
   `/api/health` and the packages agree.
4. **Publish.** It runs with `contents: write`, the only job that does. (The build job must *allow*
   `contents: write` and `packages: write` for GitHub to start the workflow at all, as
   `package.yml`'s tag-only jobs ask for them, but the jobs it runs are held to `contents: read`.)
   It writes the manifests and
   `SHA256SUMS` and creates the release with `gh release create <tag> --prerelease --latest=false
   --target <sha>`. The title is "MoreCode <version> (nightly)". The notes are the commit subjects
   since the previous nightly, under "A build of `develop` at `<sha>`. Not a release."
5. **Prune.** It deletes every nightly but the 7 newest by version (`gh release delete <tag>
   --cleanup-tag --yes`). It touches only tags that match `^\d+\.\d+\.\d+-nightly\.\d{8}(\.\d+)?$`.

A pull request that changes the workflow runs only its decide and version steps, with nothing
published.

The .deb of a nightly or a release candidate has `~` for `-` in its Debian version
(`0.2.0~nightly.20261211`), as electron-builder writes it, so `apt` sorts it below the release. The
file names and the manifests keep the `-`.

## Security

- **HTTPS, GitHub only.** The release list comes from `https://api.github.com/repos/anydagorg/morecode`
  and the files from `https://github.com/anydagorg/morecode/releases/download/`. Both are fixed in the
  code, and redirects are followed to `https` only. The one override, `MORECODE_UPDATE_FEED`, is
  accepted only as an `http://127.0.0.1:<port>` or `http://[::1]:<port>` address, for the tests.
- **sha512.** Each file must match the manifest's sha512 before it is `ready`, and a .deb is checked
  again just before `pkexec` reads it. The manifest comes over HTTPS from the same release. This
  guards against a broken or swapped download, not against someone who controls the repository's
  releases. Signing the manifests is not done (see Out of scope).
- **No downgrade.** Only a version strictly above the running one is offered, and electron-updater's
  `allowDowngrade` stays off. A nightly never replaces a newer stable.
- **No update while a run is going** ([above](#restart-to-update)), and never without the user's
  click.
- **Least privilege.** The AppImage needs none. The .deb asks once, through polkit, for `apt-get`
  on the file just checked. Nothing runs as root otherwise, and the app keeps no password.
- **The bridge** gives the page seven functions and no Node. The handlers answer only the app's own
  page and check every argument.
- **Off means off.** With the toggle off, or `MORECODE_UPDATES=off`, no update code makes a request,
  at start-up included. A test holds it.

## Tests, all offline

No test, smoke test or end-to-end run reaches the network. The nightly publish job is the only
CI job that talks to GitHub for updates.

- **Unit (Vitest, `desktop/test/`):**
  - `releases.ts` with fast-check properties: never a version at or below the running one; Stable
    never picks a prerelease; Nightly picks at least what Stable picks; the pick is the highest
    allowed; a release without this architecture's manifest is never picked.
  - `state.ts` as a model-based test over random event sequences: no state is left except by its
    transitions, a check error from `checking` always lands in `idle`, and `disabled` makes no
    request; an install error carries its release page and Retry drops it.
  - `settings.ts`: a missing, corrupt or wrong-typed file gives the defaults, and
    `MORECODE_UPDATES=off` wins.
  - `deb.ts` with a stand-in `pkexec` and `apt-get` (`test/updates-deb.test.ts`): 126 runs it
    once and lands in `ready`, 127 lands in `error` with the release page and an `apt-get` failure
    does not, and 0 relaunches; a download changed after it was `ready`, or a folder others can
    write, runs nothing. The same through the updater with electron-updater's real `DebUpdater` on
    the fake feed.
  - The which-kind table, and the classifier of silent errors.
- **A fake feed** (`desktop/test/fake-feed.ts`): an HTTP server on 127.0.0.1 that answers the release
  list and serves a release's files and manifests, at GitHub's own paths
  (`/repos/anydagorg/morecode/releases`, `/anydagorg/morecode/releases/download/<tag>/<file>`).
  The manifests are written by `release.py manifest`, the same code as a release. Through
  `MORECODE_UPDATE_FEED`, the real electron-updater checks and downloads from it in Node, with a
  fake app adapter: an update is found, downloaded and `ready`; a wrong sha512 is an `error`; with
  the toggle off the server sees no request.
- **The bridge:** a test that `ui/src/shell/desktop.ts` and `desktop/src/bridge.ts` are the same, and
  that a handler refuses another frame and a malformed argument.
- **UI (Vitest):** the button in each state with a fake bridge, none without one, and an install
  error's release page as a link; the Settings section, its toggle and channel; neither in the mock
  API.
- **The update smoke test** (`desktop/scripts/update-smoke.sh` and `update-smoke.mjs`, in
  `package.yml` after `package-smoke.sh`; [desktop.md](desktop.md#trying-the-updates)): the built
  packages update themselves, in an offline container, to the same build as `99.0.0`, which the fake
  feed serves with manifests from `release.py manifest`. The AppImage's file is replaced (new inode,
  new name) and the `morecode` link follows it; the .deb, as a user and as root, is installed by
  `apt-get`; and each comes back as `99.0.0` with its own server and the user's history. A stand-in
  `pkexec` that exits 126 leaves the .deb app running, unchanged, with one invocation. With
  `MORECODE_UPDATES=off` the feed sees no request. A fourth case, `appimage-extracted`, removes
  `fusermount3` from the container, checks that the AppImage then cannot start plain, runs it with
  `--appimage-extract-and-run`, and checks that it comes back unpacked on `99.0.0`, with
  `APPIMAGE_EXTRACT_AND_RUN=1` in the new runtime's environment, and nothing mounted.
- `desktop/test/updates-releases.test.ts` and `updates-relaunch.test.ts` hold the unit side: which
  `$APPDIR` is an unpacked run (a property test over any `$TMPDIR` and hash), the table's new
  rows, and that the relaunch gives the new app the variable.
- `scripts/e2e.sh`, `npm run smoke` and `package-smoke.sh` set `MORECODE_UPDATES=off`. The e2e runs
  already have no network, and an AppImage unpacked by hand and run from its `AppRun` is
  `unsupported` anyway.
- The `release.py` tests (`scripts/test_release.py`) cover `manifest`, the nightly version and the
  prune's choice of tags, with a stand-in `gh`.

## Parity

Updating is a **desktop-only** feature, with no route, command or tool. `docs/parity.json` says so
in a list of its own, which the parity test accepts:

```json
"desktop_only": [
  {
    "id": "updates",
    "what": "Check for, download and install a newer version of the app, on the Stable or Nightly channel",
    "why": "It replaces the package the app was installed from, which only the Electron shell knows. The server already reports its version on GET /api/health and `morecode --version`."
  }
]
```

The test checks that each entry has an `id`, a `what` and a `why`, and that no `id` is also a feature.

A read-only "version and channel" route was the alternative. It was not chosen. The version is
already on `GET /api/health` and `morecode --version`. The channel lives in the shell's file, and
the server would have to read it, which the layers forbid. Docker, the CLI and MCP have no shell,
so the route would usually answer "none". It would add a door with nothing new behind it.

## Out of scope

- Signed manifests (minisign or GPG) and a key in the app. File it in **Hardening** if it is wanted.
- Differential downloads (blockmaps).
- An rpm, a Flatpak, or updating Docker.
- Updating from 0.1.x, which has no updater.
- Stopping, or warning about, an older server that the CLI or MCP started before the update.
- Menus or desktop entries made by AppImageLauncher or Gear Lever for a renamed AppImage.
