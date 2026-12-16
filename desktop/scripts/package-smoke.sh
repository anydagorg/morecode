#!/usr/bin/env bash
# Tries the packages in desktop/out on a clean Ubuntu 24.04 container, on a virtual display and
# with no network: the .deb installs with what it declares and goes through the whole of
# scripts/smoke.mjs, then the AppImage opens and judges. Each is then used from a terminal and as an
# MCP server (scripts/cli-smoke.mjs), and removing the .deb must leave none of its files.
#
#   desktop/scripts/package-smoke.sh      CONTAINER_ENGINE=podman to use podman
#                                         MORECODE_SMOKE_IMAGE=<image> for another Ubuntu 24.04 image
#
# Needs the packages (`npm run package`), desktop/node_modules and this machine's Node, which is
# mounted into the container to drive the app. Nothing else of the machine goes in.
set -euo pipefail

case "${1:-}" in
  '')
    desktop="$(cd "$(dirname "$0")/.." && pwd)"
    node="$(node -p 'process.execPath')"
    engine="${CONTAINER_ENGINE:-docker}"
    # Docker's official image, from its public mirror: GitHub's runners have been refused it by
    # Docker Hub (#380).
    image="${MORECODE_SMOKE_IMAGE:-public.ecr.aws/docker/library/ubuntu:24.04}"
    # Anonymous pulls from shared runners are sometimes refused for a while ("Rate exceeded").
    for wait in 15 45 90 180 -; do
      "$engine" pull -q "$image" >/dev/null && break
      [ "$wait" = - ] && { echo "could not pull $image" >&2; exit 1; }
      echo "pulling $image failed; again in $wait s" >&2
      sleep "$wait"
    done
    name="morecode-package-smoke-$$"
    trap '"$engine" rm -f "$name" >/dev/null 2>&1; "$engine" rmi -f "$name" >/dev/null 2>&1' EXIT
    mounts=(-v "$desktop:/desktop:ro" -v "$node:/usr/local/bin/node:ro")
    # Installing needs the network; the apps are then tried in a second container without one.
    "$engine" run --name "$name" "${mounts[@]}" "$image" /desktop/scripts/package-smoke.sh --install
    "$engine" commit "$name" "$name" >/dev/null
    "$engine" run --rm --init --shm-size=1g --network none "${mounts[@]}" \
      "$name" /desktop/scripts/package-smoke.sh --try
    ;;
  --install)
    export DEBIAN_FRONTEND=noninteractive
    # The main archive has the security updates too: security.ubuntu.com has answered 404 for
    # updates its own index lists (#380).
    sed -i 's|http://security.ubuntu.com/|http://archive.ubuntu.com/|g' /etc/apt/sources.list.d/ubuntu.sources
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
      su tester -c "cd /desktop && env $* MORECODE_UPDATES=off MORECODE_APP='$app' \
        MORECODE_APP_ARGS=--no-sandbox \
        xvfb-run -a node scripts/smoke.mjs"
    }

    echo '== .deb'
    as_tester /opt/MoreCode/morecode-desktop
    [ "$(su tester -c 'command -v morecode')" = /usr/bin/morecode ]
    su tester -c 'node /desktop/scripts/cli-smoke.mjs'

    echo '== AppImage'
    appimage="$(echo /desktop/out/*.AppImage)"
    # A container has no FUSE to mount it with, so it unpacks itself.
    as_tester "$appimage" APPIMAGE_EXTRACT_AND_RUN=1
    # The documented command: a link to the file, named `morecode`. Without FUSE, the files it
    # unpacks must stay for the server that the command leaves running.
    su tester -c "mkdir -p ~/.local/bin && ln -s '$appimage' ~/.local/bin/morecode"
    su tester -c 'PATH="$HOME/.local/bin:$PATH" APPIMAGE_EXTRACT_AND_RUN=1 NO_CLEANUP=1 \
      node /desktop/scripts/cli-smoke.mjs'

    echo '== apt remove'
    # Everything the package put there, but the directories that others share.
    files="$(dpkg -L morecode-desktop | while read -r path; do
      { [ -d "$path" ] && [ ! -L "$path" ]; } || echo "$path"
    done)"
    grep -qx /usr/bin/morecode <<<"$files"
    apt-get remove -y -qq morecode-desktop >/dev/null
    left="$(while read -r path; do
      { [ -e "$path" ] || [ -L "$path" ]; } && echo "$path"
    done <<<"$files"
    # And what its install script made.
    ls -d /opt/MoreCode /usr/bin/morecode* /etc/alternatives/morecode* \
      /etc/apparmor.d/morecode* 2>/dev/null)" || true
    if [ -n "$left" ]; then
      printf 'apt remove left:\n%s\n' "$left" >&2
      exit 1
    fi
    echo "apt remove took all $(wc -l <<<"$files") files"
    ;;
  *)
    echo "usage: desktop/scripts/package-smoke.sh" >&2
    exit 2
    ;;
esac
