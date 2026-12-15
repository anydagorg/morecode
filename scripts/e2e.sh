#!/usr/bin/env bash
# The end-to-end test: the wave 1 script of docs/plan.md, on the built app, with no network.
# Steps 1 to 9 drive the Electron app (desktop/e2e/wave1.mjs), with the CLI for step 7 and an MCP
# client for step 8; step 10 opens a `morecode serve` in Chrome (desktop/e2e/browser.mjs), and
# desktop/e2e/learn.mjs opens Learn on a debug build, which has a second subject. Then
# desktop/e2e/layout.mjs resizes every screen, in Chrome and in the app: the window never scrolls, and
# desktop/e2e/resize.mjs drags the handles between a problem's panes, in Chrome. The packages are
# tested for a release, by .github/workflows/e2e.yml: steps 1 to 9 on the AppImage (--appimage, here)
# and step 10 on the Docker image.
#
#   scripts/e2e.sh                    build the UI, a release and a debug binary and the shell, then test
#   scripts/e2e.sh --no-build         test what is built
#   scripts/e2e.sh --appimage FILE    steps 1 to 9 only, on a built AppImage, extracted
#
# MORECODE_E2E_DISPLAY=xvfb draws in an xvfb-run display (CI), x11 on $DISPLAY; the default is
# headless. MORECODE_E2E_FACTOR, MORECODE_E2E_ARTIFACTS and MORECODE_E2E_BROWSER: desktop/e2e/.
set -euo pipefail

# The app's updater never goes online here (docs/architecture/updates.md).
export MORECODE_UPDATES=off

appimage=""
build=true
case "${1:-}" in
  '') ;;
  --no-build) build=false ;;
  --appimage)
    appimage="$(realpath -e -- "${2:?usage: scripts/e2e.sh --appimage FILE}")"
    build=false
    ;;
  *)
    echo "usage: scripts/e2e.sh [--no-build | --appimage FILE]" >&2
    exit 2
    ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
target="${CARGO_TARGET_DIR:-$root/target}"

if "$build"; then
  [[ -x runtime/python/bin/python3 ]] || scripts/fetch-runtime.sh
  for dir in ui desktop; do
    [[ -d "$dir/node_modules" ]] || (cd "$dir" && npm ci)
  done
  (cd ui && npm run build) # first: the release binary embeds it
  cargo build --release --locked -p morecode
  cargo build --locked -p morecode # the debug build: Learn with the development pack's subject
  (cd desktop && npm run build)
fi

app="$(mktemp -d "${TMPDIR:-/tmp}/morecode-e2e-app-XXXXXX")"
trap 'rm -rf "$app"' EXIT
if [[ -n "$appimage" ]]; then
  [[ -d desktop/node_modules ]] || (cd desktop && npm ci) # Playwright drives the app
  # Extracted rather than mounted: FUSE cannot mount inside the namespaces below.
  (cd "$app" && "$appimage" --appimage-extract >/dev/null)
  export MORECODE_APP="$app/squashfs-root/AppRun" # what the AppImage itself starts
  binary="$app/squashfs-root/resources/morecode"
else
  # Electron is downloaded the first time it is asked for, which must be before the network goes.
  (cd desktop && node -e 'require("electron")' >/dev/null)
  # As a package lays it out: the binary, with runtime/ and packs/ beside it.
  cp "$target/release/morecode" "$app/morecode"
  ln -s "$root/runtime" "$app/runtime"
  ln -s "$root/packs" "$app/packs"
  unset MORECODE_APP
  export MORECODE_BIN="$app/morecode"
  # A debug build finds the packs, and the development ones, in this checkout.
  export MORECODE_DEV_BIN="$target/debug/morecode"
  binary="$MORECODE_BIN"
fi

# Runs a command with no network: new user and network namespaces where only loopback is up, and
# the same uid and gid as here (a second user namespace maps them back), so the sandbox's layers
# and the user's systemd are what they are outside.
offline() {
  unshare --user --map-root-user --net -- /bin/sh -c '
    uid=$1 gid=$2
    shift 2
    ip link set lo up && exec unshare --user --map-user="$uid" --map-group="$gid" -- "$@"
  ' sh "$(id -u)" "$(id -g)" "$@"
}

display=()
if [[ "${MORECODE_E2E_DISPLAY:-}" == xvfb ]]; then
  display=(xvfb-run --auto-servernum --server-args="-screen 0 1280x800x24")
fi

# What the sandbox has, for the log. CI's runner has every layer, so there anything less fails.
report="$(offline "$binary" --json doctor || true)" # doctor fails on a degraded sandbox
level="$(node -e 'const {level, report} = JSON.parse(process.argv[1]);
  console.error(report.trimEnd()); console.log(level)' "$report")"
echo "sandbox level: $level"
if [[ -n "${CI:-}" && "$level" != full ]]; then
  echo "e2e: the sandbox is '$level' in CI, not 'full'" >&2
  exit 1
fi
offline "${display[@]}" node desktop/e2e/wave1.mjs
if [[ -z "$appimage" ]]; then
  offline node desktop/e2e/browser.mjs
  offline node desktop/e2e/learn.mjs
  offline "${display[@]}" node desktop/e2e/layout.mjs
  offline node desktop/e2e/resize.mjs
fi
