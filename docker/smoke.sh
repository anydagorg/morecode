#!/usr/bin/env bash
# Starts a MoreCode image on an empty volume and uses it as a person would, and as hostile code
# would: the UI is served, Two Sum is accepted, and a run can reach neither the server's data nor
# anything an earlier run left, and the history outlives a restart and a new container on the
# same volume (the README's update). CI runs it on every image it builds, amd64 and arm64.
#
#   docker/smoke.sh IMAGE          CONTAINER_ENGINE=podman to use podman
#
# Needs curl and jq.
set -euo pipefail

image="${1:?usage: docker/smoke.sh IMAGE}"
engine="${CONTAINER_ENGINE:-docker}"
name="morecode-smoke-$$"

cleanup() {
  status=$?
  [ "$status" = 0 ] || "$engine" logs "$name" >&2 || true
  "$engine" rm -f "$name" >/dev/null 2>&1 || true
  "$engine" volume rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

die() {
  echo "smoke: $*" >&2
  exit 1
}

api() { # METHOD PATH [JSON]
  curl -sSf --max-time 180 -X "$1" -H "Authorization: Bearer $token" \
    ${3:+-H 'Content-Type: application/json' --data-binary "$3"} "$url$2"
}

# Reads the new token and waits for the server to take it.
connect() {
  url="http://$("$engine" port "$name" 4400/tcp | head -n 1)"
  for _ in $(seq 150); do
    token="$("$engine" exec "$name" cat /data/server.json 2>/dev/null | jq -r .token || true)"
    if [ -n "$token" ] && api GET /api/health >/dev/null 2>&1; then
      return
    fi
    sleep 0.2
  done
  die 'the server did not answer'
}

# Submits CODE for two-sum and prints the finished event.
submit() {
  local run
  run="$(api POST /api/submissions "$(jq -n --arg code "$1" '{slug: "two-sum", code: $code}')" | jq -r .id)"
  api GET "/api/runs/$run/events" | sed -n 's/^data: //p' | tail -n 1
}

accept() { # WHAT CODE
  local finished
  finished="$(submit "$2")"
  [ "$(jq -r .verdict <<<"$finished")" = accepted ] || die "$1: $finished"
  echo "ok: $1"
}

solution='
class Solution:
    def twoSum(self, nums, target):
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []
'

# Accepted only if the run holds no capability, cannot read the data, and cannot write /tmp.
# It leaves a file in /dev/shm and a locked folder in its own, which the next one must not find.
probe='
import os

def refused(action):
    try:
        action()
    except PermissionError:
        return
    raise AssertionError("a run was allowed to " + action.__doc__)

def read_the_token():
    "read the token"
    open("/data/server.json").read()

def read_the_database():
    "read the database"
    open("/data/morecode.db", "rb").read(1)

def list_the_data():
    "list the data"
    os.listdir("/data")

def write_tmp():
    "write /tmp"
    open("/tmp/left", "w").close()

for action in (read_the_token, read_the_database, list_the_data, write_tmp):
    refused(action)
status = open("/proc/self/status").read()
assert "CapEff:\t0000000000000000" in status and "CapPrm:\t0000000000000000" in status, status
assert os.getuid() >= 60000, os.getuid()
assert not os.path.exists("/dev/shm/left"), "an earlier run left a file"
open("/dev/shm/left", "w").write("left")
os.makedirs("locked/inside")
os.chmod("locked", 0)
'"$solution"

"$engine" run -d --name "$name" -p 127.0.0.1::4400 -v "$name:/data" "$image" >/dev/null
connect

# Read whole before searching: `grep -q` leaving early would fail the pipe.
logs="$("$engine" logs "$name" 2>&1)"
grep -q "shares the container's network" <<<"$logs" ||
  die 'the start-up warning does not say that the network is open'
[ "$(api GET /api/machine | jq -r .sandbox.level)" = container ] ||
  die "the sandbox is not in container mode: $(api GET /api/machine | jq .sandbox)"
echo 'ok: the sandbox is in container mode, and says the network is open'
"$engine" exec "$name" test -x /usr/bin/setsid || die '/usr/bin/setsid, which the judge runs, is missing'

# A browser opens the printed address, which gives it the cookie.
page="$(curl -sSfL -c /dev/null "$url/?token=$token")"
grep -q 'id="root"' <<<"$page" || die "no UI at /: $page"
problems="$(api GET /api/problems)"
grep -q two-sum <<<"$problems" || die 'two-sum is not listed'
echo 'ok: the UI and the problems are served'

accept 'Two Sum is accepted' "$solution"
accept 'a run cannot reach the data, /tmp or a capability' "$probe"
accept 'nothing an earlier run wrote is there' "$probe"
left="$("$engine" exec "$name" sh -c 'ls -A /dev/shm; ls -d /tmp/morecode-run-* 2>/dev/null || true')"
[ -z "$left" ] || die "runs left behind: $left"
echo 'ok: no file or run folder is left'

modes="$("$engine" exec "$name" sh -c 'stat -c "%a %n" /data/*')"
if grep -Ev '^([0-7]00) ' <<<"$modes"; then
  die 'the server wrote something others can read'
fi
echo 'ok: the data is the server'"'"'s alone'

"$engine" restart "$name" >/dev/null
connect
[ "$(api GET '/api/submissions?slug=two-sum' | grep -o accepted | wc -l)" -ge 3 ] ||
  die 'the history did not survive a restart'
echo 'ok: the history survives a restart'

# An update, as the README says: the container is removed, and a new one made on the same volume.
"$engine" rm -f "$name" >/dev/null
"$engine" run -d --name "$name" -p 127.0.0.1::4400 -v "$name:/data" "$image" >/dev/null
connect
[ "$(api GET '/api/submissions?slug=two-sum' | grep -o accepted | wc -l)" -ge 3 ] ||
  die 'the history did not survive a new container on the same volume'
echo 'ok: the history survives a new container on the same volume, as an update makes'
echo 'Docker smoke test passed.'
