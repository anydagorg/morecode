#!/usr/bin/env bash
# Tests scripts/fetch-runtime.sh against small local archives (file:// URLs), so it needs no network.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
fetch="$root/scripts/fetch-runtime.sh"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT

fail() {
  printf 'test-fetch-runtime: %s\n' "$*" >&2
  [ ! -f "$tmp/log" ] || cat "$tmp/log" >&2
  exit 1
}

# The real lock pins both components for both architectures.
for component in python ruff; do
  for arch in x86_64 aarch64; do
    pattern="^$component +$arch +[^ ]+ +[0-9a-f]{64} +https://[^ ]+$"
    [ "$(grep -cE "$pattern" "$root/runtime.lock")" -eq 1 ] ||
      fail "runtime.lock needs one well-formed '$component $arch' line"
  done
done

mkdir -p "$tmp/src/python/bin" "$tmp/src/ruff-any"
printf '#!/bin/sh\necho "Python 3.12.0"\n' >"$tmp/src/python/bin/python3"
printf '#!/bin/sh\necho "ruff 0.0.0"\n' >"$tmp/src/ruff-any/ruff"
chmod +x "$tmp/src/python/bin/python3" "$tmp/src/ruff-any/ruff"
tar -czf "$tmp/python.tar.gz" -C "$tmp/src" python
tar -czf "$tmp/ruff.tar.gz" -C "$tmp/src" ruff-any

# write_lock FILE [RUFF_SHA]
write_lock() {
  local python_sha ruff_sha
  python_sha="$(sha256sum "$tmp/python.tar.gz" | cut -d' ' -f1)"
  ruff_sha="${2:-$(sha256sum "$tmp/ruff.tar.gz" | cut -d' ' -f1)}"
  for arch in x86_64 aarch64; do
    echo "python $arch 1 $python_sha file://$tmp/python.tar.gz"
    echo "ruff $arch 1 $ruff_sha file://$tmp/ruff.tar.gz"
  done >"$1"
}
write_lock "$tmp/good.lock"
write_lock "$tmp/bad.lock" "$(printf '0%.0s' {1..64})"

run() { "$fetch" "$@" >"$tmp/log" 2>&1; }

# A wrong checksum aborts, and what failed it is not unpacked.
run --lock "$tmp/bad.lock" --dest "$tmp/bad" && fail "a wrong checksum did not abort"
grep -q "checksum mismatch" "$tmp/log" || fail "the error does not say the checksum is wrong"
[ ! -e "$tmp/bad/ruff" ] || fail "an archive with a wrong checksum was unpacked"

run --lock "$tmp/good.lock" --dest "$tmp/good" || fail "a correct lock did not install"
[ -x "$tmp/good/python/bin/python3" ] && [ -x "$tmp/good/ruff/ruff" ] || fail "binaries are missing"

# A wrong checksum over an existing install leaves that install working.
run --lock "$tmp/bad.lock" --dest "$tmp/good" && fail "a wrong checksum did not abort an update"
"$tmp/good/ruff/ruff" >/dev/null || fail "a failed update broke the existing install"

# A second run downloads nothing: the archives are gone and it still succeeds.
rm "$tmp/python.tar.gz" "$tmp/ruff.tar.gz"
run --lock "$tmp/good.lock" --dest "$tmp/good" || fail "a second run was not a no-op"
[ -z "$(find "$tmp/good" -name '.fetch.*')" ] || fail "a temporary directory was left behind"

# It never deletes a directory it did not make.
mkdir -p "$tmp/other/python"
touch "$tmp/other/python/keep"
run --lock "$tmp/good.lock" --dest "$tmp/other" && fail "it replaced a directory it did not make"
[ -f "$tmp/other/python/keep" ] || fail "it deleted a file it did not make"

run --arch sparc --dest "$tmp/sparc" && fail "an unknown architecture did not abort"

echo "fetch-runtime: all tests passed"
