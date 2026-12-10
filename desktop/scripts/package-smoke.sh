#!/usr/bin/env bash
# Tries the packages in desktop/out on a clean Ubuntu 24.04 container, on a virtual display and
# with no network: the .deb installs with what it declares and goes through the whole of
# scripts/smoke.mjs, then the AppImage opens and judges.
#
#   desktop/scripts/package-smoke.sh      CONTAINER_ENGINE=podman to use podman
#
# Needs the packages (`npm run package`), desktop/node_modules and this machine's Node, which is
# mounted into the container to drive the app. Nothing else of the machine goes in.
set -euo pipefail

case "${1:-}" in
  '')
    desktop="$(cd "$(dirname "$0")/.." && pwd)"
    node="$(node -p 'process.execPath')"
    engine="${CONTAINER_ENGINE:-docker}"
    name="morecode-package-smoke-$$"
    trap '"$engine" rm -f "$name" >/dev/null 2>&1; "$engine" rmi -f "$name" >/dev/null 2>&1' EXIT
    mounts=(-v "$desktop:/desktop:ro" -v "$node:/usr/local/bin/node:ro")
    # Installing needs the network; the apps are then tried in a second container without one.
    "$engine" run --name "$name" "${mounts[@]}" ubuntu:24.04 /desktop/scripts/package-smoke.sh --install
    "$engine" commit "$name" "$name" >/dev/null
    "$engine" run --rm --init --shm-size=1g --network none "${mounts[@]}" \
      "$name" /desktop/scripts/package-smoke.sh --try
    ;;
  --install)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    # A virtual display, and libatomic1 for the Node that drives the test: nothing for the app,
    # whose libraries must come from what the .deb declares.
    apt-get install -y -qq xvfb xauth libatomic1 >/dev/null
    apt-get install -y -qq /desktop/out/*.deb >/dev/null
    useradd --create-home tester
    ;;
  --try)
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
    ;;
  *)
    echo "usage: desktop/scripts/package-smoke.sh" >&2
    exit 2
    ;;
esac
