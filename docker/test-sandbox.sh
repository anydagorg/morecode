#!/usr/bin/env bash
# Runs the judge's tests and its hostile corpus in container mode inside a built image, with the
# separate uid required: as the image's own user, and as root.
#
#   docker/test-sandbox.sh IMAGE
set -euo pipefail

image="${1:?usage: docker/test-sandbox.sh IMAGE}"
engine="${CONTAINER_ENGINE:-docker}"
cd "$(dirname "$0")/.."

"$engine" build -q -f docker/sandbox-test.Dockerfile --build-arg IMAGE="$image" -t morecode:sandbox-test .
# Docker's own seccomp profile denies `add_key`, which the keyring test needs.
for user in 10001:10001 0:0; do
  echo "== as $user"
  "$engine" run --rm --user "$user" --security-opt seccomp=unconfined morecode:sandbox-test
done
