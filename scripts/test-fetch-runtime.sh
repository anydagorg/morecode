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
# One architecture's Python compiles the other's standard library, so they are the same release.
[ "$(awk '$1 == "python" {print $3}' "$root/runtime.lock" | sort -u | wc -l)" -eq 1 ] ||
  fail "runtime.lock needs the same python version for both architectures"

mkdir -p "$tmp/src/python/bin" "$tmp/src/python/lib/python3.12" "$tmp/src/ruff-any"
# The stand-in Python notes each time it is asked to compile.
export COMPILES="$tmp/compiles"
touch "$COMPILES"
cat >"$tmp/src/python/bin/python3" <<'PYTHON'
#!/bin/sh
case "$*" in
  *compileall*) echo "$*" >>"$COMPILES" ;;
  *) echo "Python 3.12.0" ;;
esac
PYTHON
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
compiles() { wc -l <"$COMPILES"; }

# A wrong checksum aborts, and what failed it is not unpacked.
run --lock "$tmp/bad.lock" --dest "$tmp/bad" && fail "a wrong checksum did not abort"
grep -q "checksum mismatch" "$tmp/log" || fail "the error does not say the checksum is wrong"
[ ! -e "$tmp/bad/ruff" ] || fail "an archive with a wrong checksum was unpacked"
[ "$(compiles)" -eq 0 ] || fail "something was compiled although a checksum was wrong"

run --lock "$tmp/good.lock" --dest "$tmp/good" || fail "a correct lock did not install"
[ -x "$tmp/good/python/bin/python3" ] && [ -x "$tmp/good/ruff/ruff" ] || fail "binaries are missing"
[ "$(compiles)" -eq 1 ] || fail "the standard library was not precompiled once"
grep -q -- "--invalidation-mode unchecked-hash .* $tmp/good/python/lib/python3.12$" "$COMPILES" ||
  fail "it did not compile the installed standard library with hash invalidation"

# Another architecture's Python cannot run here: this machine's compiles its standard library.
other=aarch64
[ "$(uname -m)" != aarch64 ] || other=x86_64
run --arch "$other" --lock "$tmp/good.lock" --dest "$tmp/cross" || fail "another architecture failed"
[ "$(compiles)" -eq 2 ] || fail "another architecture's standard library was not precompiled"
grep -q "to compile with" "$tmp/log" || fail "it did not fetch this machine's Python to compile with"

# A wrong checksum over an existing install leaves that install working.
run --lock "$tmp/bad.lock" --dest "$tmp/good" && fail "a wrong checksum did not abort an update"
"$tmp/good/ruff/ruff" >/dev/null || fail "a failed update broke the existing install"

# A second run downloads nothing: the archives are gone and it still succeeds.
rm "$tmp/python.tar.gz" "$tmp/ruff.tar.gz"
run --lock "$tmp/good.lock" --dest "$tmp/good" || fail "a second run was not a no-op"
[ "$(compiles)" -eq 2 ] || fail "a second run compiled again"
[ -z "$(find "$tmp/good" "$tmp/cross" -name '.fetch.*')" ] || fail "a temporary directory was left behind"

# An install from before precompiling is compiled where it is, with nothing downloaded.
rm "$tmp/good/python/.morecode-pyc"
run --lock "$tmp/good.lock" --dest "$tmp/good" || fail "an uncompiled install was not compiled"
[ "$(compiles)" -eq 3 ] || fail "an uncompiled install was not compiled"

# It never deletes a directory it did not make.
mkdir -p "$tmp/other/python"
touch "$tmp/other/python/keep"
run --lock "$tmp/good.lock" --dest "$tmp/other" && fail "it replaced a directory it did not make"
[ -f "$tmp/other/python/keep" ] || fail "it deleted a file it did not make"

run --arch sparc --dest "$tmp/sparc" && fail "an unknown architecture did not abort"

echo "fetch-runtime: all tests passed"
