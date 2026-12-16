#!/usr/bin/env bash
# Updates the real packages in a clean Ubuntu 24.04 container, on a virtual display and with no
# network: the current AppImage and .deb in desktop/out update themselves to the same build as
# 99.0.0, which the tests' fake feed serves (scripts/update-smoke.mjs, and
# docs/architecture/desktop.md, "Trying the updates").
#
#   desktop/scripts/update-smoke.sh       CONTAINER_ENGINE=podman to use podman
#                                         MORECODE_SMOKE_IMAGE=<image> for another Ubuntu 24.04 image
#
# Builds the packages first when desktop/out has none (`npm run package`), and always the 99.0.0
# ones, from the same binary, into desktop/out/99.0.0/. Needs desktop/node_modules, runtime/ and
# this machine's Node, and /dev/fuse: the AppImage is mounted, as on a user's machine, which takes
# the capability SYS_ADMIN in the container.
set -euo pipefail

new=99.0.0

case "${1:-}" in
  '')
    desktop="$(cd "$(dirname "$0")/.." && pwd)"
    repo="$(dirname "$desktop")"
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
    [ -e /dev/fuse ] || { echo 'update-smoke: no /dev/fuse to mount the AppImage with' >&2; exit 1; }
    compgen -G "$desktop/out/*.AppImage" >/dev/null || npm run package --prefix "$desktop"
    MORECODE_PACKAGE_BIN="$(echo "$desktop"/out/linux*unpacked/resources/morecode)" \
      MORECODE_PACKAGE_VERSION="$new" npm run package --prefix "$desktop"
    name="morecode-update-smoke-$$"
    trap '"$engine" rm -f "$name" >/dev/null 2>&1; "$engine" rmi -f "$name" >/dev/null 2>&1' EXIT
    mounts=(-v "$repo:/repo:ro" -v "$node:/usr/local/bin/node:ro")
    # Installing needs the network; the updates are then tried in a second container without one.
    "$engine" run --name "$name" "${mounts[@]}" "$image" \
      /repo/desktop/scripts/update-smoke.sh --install
    "$engine" commit "$name" "$name" >/dev/null
    "$engine" run --rm --init --shm-size=1g --network none \
      --device /dev/fuse --cap-add SYS_ADMIN --security-opt apparmor=unconfined \
      "${mounts[@]}" "$name" /repo/desktop/scripts/update-smoke.sh --try
    ;;
  --install)
    export DEBIAN_FRONTEND=noninteractive
    # The main archive has the security updates too: security.ubuntu.com has answered 404 for
    # updates its own index lists (#380).
    sed -i 's|http://security.ubuntu.com/|http://archive.ubuntu.com/|g' /etc/apt/sources.list.d/ubuntu.sources
    apt-get update -qq
    # A virtual display, libatomic1 for the Node that drives the test, fusermount3 for the
    # AppImage, and sudo for the stand-in below.
    apt-get install -y -qq xvfb xauth libatomic1 fuse3 sudo >/dev/null
    apt-get install -y -qq /repo/desktop/out/*.deb >/dev/null
    useradd --create-home tester
    # A container has no polkit to ask for a password: this stands where the .deb's update looks
    # for pkexec, and answers as the test tells it. Granted, it runs the command through sudo.
    cat >/usr/bin/pkexec <<'PKEXEC'
#!/bin/sh
echo "$*" >>"$HOME/pkexec.log"
[ "$(cat "$HOME/pkexec-mode")" = grant ] || exit 126
[ "$1" = --disable-internal-agent ] && shift
exec sudo -n "$@"
PKEXEC
    chmod 755 /usr/bin/pkexec
    echo 'tester ALL=(root) NOPASSWD: /usr/bin/apt-get' >/etc/sudoers.d/tester
    chmod 440 /etc/sudoers.d/tester
    ;;
  --try)
    cd /repo/desktop
    as_tester() { su tester -c "timeout 600 xvfb-run -a node scripts/update-smoke.mjs $1"; }
    as_tester appimage
    # A machine without FUSE: nothing for an AppImage to mount itself with, as README.md's "Without
    # FUSE" says. Nothing after this needs it (the .deb does not), and the container is thrown away.
    for name in fusermount3 fusermount; do
      while path="$(command -v "$name")" && [ -n "$path" ]; do
        rm -f "$(readlink -f "$path")" "$path"
      done
    done
    as_tester appimage-extracted
    as_tester deb
    # The .deb as it was, for root's turn.
    apt-get install -y -qq --allow-downgrades /repo/desktop/out/*.deb >/dev/null
    timeout 600 xvfb-run -a node scripts/update-smoke.mjs deb-root
    printf '\nUpdate smoke test passed.\n'
    ;;
  *)
    echo "usage: desktop/scripts/update-smoke.sh" >&2
    exit 2
    ;;
esac
