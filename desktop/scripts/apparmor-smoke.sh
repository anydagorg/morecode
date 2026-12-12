#!/usr/bin/env bash
# The .deb on a machine itself, not in a container (which has no AppArmor policy of its own),
# with AppArmor's restriction of unprivileged user namespaces left as the system has it (#233):
#
# - where it restricts them (Ubuntu 24.04 and later), bubblewrap is refused before the install,
#   installing loads the app's profile and the server's, and removing unloads both;
# - wherever it runs, the server has the full sandbox whoever starts it: `morecode` from a
#   terminal first and then the app on that server, or the app first and then `morecode` on its.
#
#   desktop/scripts/apparmor-smoke.sh PACKAGE.deb
#
# Runs as a user with sudo, and installs bubblewrap and the package's dependencies with apt. Needs
# a systemd user manager with cpu, memory and pids delegated (a login has one), python3, and
# xvfb-run for the app. MORECODE_REQUIRE_RESTRICTION=1 fails where AppArmor does not restrict
# user namespaces, so that a runner that changed does not pass for nothing (package.yml sets it).
set -euo pipefail

[ $# -eq 1 ] || { echo "usage: desktop/scripts/apparmor-smoke.sh PACKAGE.deb" >&2; exit 2; }
deb="$(realpath "$1")"
fail() { echo "apparmor-smoke: $*" >&2; exit 1; }

restriction=/proc/sys/kernel/apparmor_restrict_unprivileged_userns
restricted=false
[ "$(cat "$restriction" 2>/dev/null)" = 1 ] && restricted=true
if ! $restricted && [ "${MORECODE_REQUIRE_RESTRICTION:-}" = 1 ]; then
  fail "AppArmor does not restrict unprivileged user namespaces here ($restriction)"
fi
echo "== AppArmor restricts unprivileged user namespaces: $restricted"

# The profiles the kernel has loaded whose name starts with morecode, one a line.
loaded() {
  local all=/sys/kernel/security/apparmor/profiles
  if sudo test -r "$all"; then sudo grep '^morecode' "$all" | sort || true; fi
}

home="$(mktemp -d)"
log="$home/app.log"
app=""
stop() { # Ends the app, then the server, and waits for both.
  [ -n "$app" ] && { pkill -TERM -s "$app" 2>/dev/null || true; }
  local pid
  pid="$(server pid 2>/dev/null)" || pid=""
  [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  for _ in $(seq 150); do
    { [ -z "$app" ] || ! pgrep -s "$app" >/dev/null; } &&
      { [ -z "$pid" ] || ! kill -0 "$pid" 2>/dev/null; } && break
    sleep 0.1
  done
  app=""
  rm -f "$home/server.json"
}
trap 'stop; rm -rf "$home"' EXIT
export MORECODE_HOME="$home" MORECODE_UPDATES=off

# A field of the running server's server.json.
server() {
  python3 -I -c 'import json, sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' \
    "$home/server.json" "$1"
}

# What `morecode machine` says of the sandbox, and the server's AppArmor label: the server must be
# the full sandbox. `morecode` starts a server if none is running.
check() { # WHO
  local level label
  level="$(morecode --json machine | python3 -I -c 'import json, sys; print(json.load(sys.stdin)["sandbox"]["level"])')"
  label="$(tr -d '\0' </proc/"$(server pid)"/attr/apparmor/current 2>/dev/null || echo "none")"
  echo "$1: the server (pid $(server pid)) says $level; its AppArmor label: $label"
  [ "$level" = full ] || {
    morecode --json machine | python3 -I -c 'import json, sys; print(json.load(sys.stdin)["sandbox"]["report"])' >&2
    [ -f "$log" ] && cat "$log" >&2
    fail "$1: the sandbox is $level"
  }
}

# The app, on a virtual display, in a session of its own so that stop() ends all of it.
open_app() {
  setsid xvfb-run -a morecode-desktop >"$log" 2>&1 &
  app=$!
  for _ in $(seq 600); do
    [ -f "$home/server.json" ] && morecode --json machine >/dev/null 2>&1 && return 0
    sleep 0.1
  done
  cat "$log" >&2
  fail "the app started no server"
}

echo "== before the install"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq bubblewrap >/dev/null
if $restricted; then
  if bwrap --ro-bind / / --unshare-all true 2>/dev/null; then
    fail "bubblewrap made its namespaces without a profile: nothing here tests the profile"
  fi
  echo "bubblewrap is refused its namespaces"
fi
[ -z "$(loaded)" ] || fail "profiles are loaded before the install: $(loaded)"

echo "== install $deb"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$deb" 2>&1 | grep -iv '^\(selecting\|preparing\|unpacking\|setting up\|processing\|(reading\)' || true
echo "loaded profiles: $(loaded | paste -sd ' ' -)"
if $restricted; then
  expected='morecode-desktop (unconfined)
morecode-server (unconfined)'
  [ "$(loaded)" = "$expected" ] || fail "the profiles loaded are not the app's and the server's"
fi

echo "== morecode doctor, from a terminal"
doctor="$(morecode doctor)" || { echo "$doctor" >&2; fail "doctor failed"; }
echo "$doctor"
[ "$(head -1 <<<"$doctor")" = "sandbox: full" ] || fail "doctor does not say full"

echo "== morecode first, then the app on its server"
check "morecode"
first="$(server pid)"
open_app
[ "$(server pid)" = "$first" ] || fail "the app started a server of its own"
check "the app, on morecode's server"
stop

echo "== the app first, then morecode on its server"
open_app
check "the app"
stop

echo "== remove"
sudo DEBIAN_FRONTEND=noninteractive apt-get remove -y -qq morecode-desktop >/dev/null
[ ! -e /etc/apparmor.d/morecode-desktop ] || fail "the profile file is still in /etc/apparmor.d"
[ -z "$(loaded)" ] || fail "profiles are still loaded: $(loaded)"
echo "no profile left, in /etc/apparmor.d or loaded"
echo "apparmor-smoke: ok"
