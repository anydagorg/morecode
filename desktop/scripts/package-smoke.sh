#!/usr/bin/env bash
# Tries the packages in desktop/out on a clean Ubuntu 24.04 container, on a virtual display: the
# .deb installs with what it declares and goes through the whole of scripts/smoke.mjs, then the
# AppImage opens and judges.
#
#   desktop/scripts/package-smoke.sh      CONTAINER_ENGINE=podman to use podman
#
# Needs the packages (`npm run package`), desktop/node_modules and this machine's Node, which is
# mounted into the container to drive the app. Nothing else of the machine goes in.
set -euo pipefail

if [ "${1:-}" != --inside ]; then
  desktop="$(cd "$(dirname "$0")/.." && pwd)"
  node="$(node -p 'process.execPath')"
  exec "${CONTAINER_ENGINE:-docker}" run --rm --init --shm-size=1g \
    -v "$desktop:/desktop:ro" -v "$node:/usr/local/bin/node:ro" \
    ubuntu:24.04 /desktop/scripts/package-smoke.sh --inside
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# A virtual display, and libatomic1 for the Node that drives the test: nothing for the app, whose
# libraries must come from what the .deb declares.
apt-get install -y -qq xvfb xauth libatomic1 >/dev/null
apt-get install -y -qq /desktop/out/*.deb >/dev/null
useradd --create-home tester

# The sandbox of Chromium needs user namespaces, which a container refuses.
as_tester() { # APP [VARIABLE=value…]
  local app="$1"
  shift
  su tester -c "cd /desktop && env $* MORECODE_APP='$app' MORECODE_APP_ARGS=--no-sandbox \
    xvfb-run -a node scripts/smoke.mjs"
}

echo '== .deb'
as_tester /opt/MoreCode/morecode-desktop

echo '== AppImage'
appimage="$(echo /desktop/out/*.AppImage)"
# A container has no FUSE to mount it with, so it unpacks itself.
as_tester "$appimage" APPIMAGE_EXTRACT_AND_RUN=1
