#!/usr/bin/env bash
# Downloads the CPython and ruff pinned in runtime.lock, checks their SHA-256, unpacks them and
# precompiles the Python standard library.
# A build and development step only: nothing at run time may need the network.
# Safe to run again: what already matches the lock is left alone.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
stamp=.morecode-sha256 # inside each unpacked component: the checksum of the archive it came from

# Every run is `python -B` in a read-only sandbox, so what is not compiled here is compiled from source
# again on each run. docs/architecture/judge.md says why the invalidation mode is this one.
invalidation=unchecked-hash
# Left uncompiled: parts a solution has no use for. They still import, from source.
skipped='/lib/python3\.[0-9]+/(site-packages|ensurepip|idlelib|lib2to3|pydoc_data|tkinter|turtledemo)/'
compiled=.morecode-pyc # inside python/: how its standard library was precompiled

usage() {
  cat <<'USAGE'
Usage: scripts/fetch-runtime.sh [--arch x86_64|aarch64] [--dest DIR] [--lock FILE]

  --arch  the Linux architecture to fetch (default: this machine's)
  --dest  where to unpack (default: runtime/, or runtime-ARCH/ for another architecture)
  --lock  the lock file (default: runtime.lock)
USAGE
}

die() {
  printf 'fetch-runtime: %s\n' "$*" >&2
  exit 1
}

host="$(uname -m)"
arch="$host"
dest=""
lock="$root/runtime.lock"
while [ $# -gt 0 ]; do
  case "$1" in
    --arch | --dest | --lock)
      [ -n "${2:-}" ] || die "$1 needs a value"
      case "$1" in
        --arch) arch="$2" ;;
        --dest) dest="$2" ;;
        --lock) lock="$2" ;;
      esac
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) die "unknown option: $1 (see --help)" ;;
  esac
done

case "$arch" in
  x86_64 | aarch64) ;;
  *) die "no runtime is pinned for the architecture '$arch' (x86_64 or aarch64)" ;;
esac
[ -f "$lock" ] || die "no lock file at $lock"
if [ -z "$dest" ]; then
  dest="$root/runtime"
  [ "$arch" = "$host" ] || dest="$root/runtime-$arch"
fi

mkdir -p "$dest"
# Inside $dest, so that moving an unpacked component into place is a rename.
work="$(mktemp -d "$dest/.fetch.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT

# pinned COMPONENT ARCH: sets version, sha and url from the lock.
pinned() {
  local entry
  entry="$(awk -v c="$1" -v a="$2" '$1 == c && $2 == a' "$lock")"
  [ -n "$entry" ] && [[ "$entry" != *$'\n'* ]] || die "$lock needs exactly one '$1 $2' line"
  read -r _ _ version sha url <<<"$entry"
}

# unpack BINARY DIR: downloads $url and, if its checksum is $sha, unpacks it into the new DIR.
unpack() {
  local binary="$1" dir="$2" archive="$2.tar.gz" actual
  curl --proto '=https,file' --proto-redir '=https' -sSfL --retry 3 -o "$archive" "$url" ||
    die "could not download $url"
  actual="$(sha256sum "$archive")"
  actual="${actual%% *}"
  [ "$actual" = "$sha" ] ||
    die "checksum mismatch for $url: $lock says $sha, the download is $actual. It was not unpacked."

  # Both archives hold one top-level directory.
  mkdir "$dir"
  tar -xzf "$archive" -C "$dir" --strip-components=1
  [ -x "$dir/$binary" ] || die "$url holds no $binary"
}

# fetch COMPONENT BINARY: leaves $dest/COMPONENT/BINARY matching the lock.
fetch() {
  local component="$1" binary="$2" version sha url target="$dest/$1"
  pinned "$component" "$arch"

  if [ -e "$target" ] && [ ! -f "$target/$stamp" ]; then
    die "$target exists and was not made by this script; move it away first"
  fi
  if [ -x "$target/$binary" ] && [ "$(<"$target/$stamp")" = "$sha" ]; then
    echo "$component $version ($arch) is already in $target"
    return
  fi

  echo "Downloading $component $version ($arch)"
  unpack "$binary" "$work/$component"
  printf '%s\n' "$sha" >"$work/$component/$stamp"
  rm -rf -- "$target"
  mv -T "$work/$component" "$target"
}

# Compiles the standard library in $dest/python to .pyc files, unless that was already done.
precompile() {
  local target="$dest/python" recipe="$invalidation $skipped" python version sha url
  if [ -f "$target/$compiled" ] && [ "$(<"$target/$compiled")" = "$recipe" ]; then
    echo "The standard library is already precompiled"
    return
  fi

  python="$target/bin/python3"
  # Bytecode is the same on every architecture, but only this machine's Python runs here.
  if [ "$arch" != "$host" ]; then
    pinned python "$host"
    echo "Downloading python $version ($host) to compile with"
    unpack bin/python3 "$work/host-python"
    python="$work/host-python/bin/python3"
  fi

  echo "Precompiling the standard library"
  # -s keeps this machine's paths out of the .pyc files; Python puts the real ones back on import.
  "$python" -I -B -m compileall -q -f -j 0 --invalidation-mode "$invalidation" -x "$skipped" \
    -s "$target" "$target"/lib/python3.*
  printf '%s\n' "$recipe" >"$target/$compiled"
}

fetch python bin/python3
fetch ruff ruff
precompile # only now, when every checksum has held

# Another architecture's binaries cannot run here.
if [ "$arch" = "$host" ]; then
  "$dest/python/bin/python3" --version
  "$dest/ruff/ruff" --version
fi
echo "The $arch runtime is in $dest"
