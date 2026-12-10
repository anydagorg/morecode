#!/usr/bin/env bash
# Downloads the CPython and ruff pinned in runtime.lock, checks their SHA-256 and unpacks them.
# A build and development step only: nothing at run time may need the network.
# Safe to run again: what already matches the lock is left alone.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
stamp=.morecode-sha256 # inside each unpacked component: the checksum of the archive it came from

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

# fetch COMPONENT BINARY: leaves $dest/COMPONENT/BINARY matching the lock.
fetch() {
  local component="$1" binary="$2"
  local entry version sha url target archive actual
  entry="$(awk -v c="$component" -v a="$arch" '$1 == c && $2 == a' "$lock")"
  [ -n "$entry" ] && [[ "$entry" != *$'\n'* ]] || die "$lock needs exactly one '$component $arch' line"
  read -r _ _ version sha url <<<"$entry"
  target="$dest/$component"

  if [ -e "$target" ] && [ ! -f "$target/$stamp" ]; then
    die "$target exists and was not made by this script; move it away first"
  fi
  if [ -x "$target/$binary" ] && [ "$(<"$target/$stamp")" = "$sha" ]; then
    echo "$component $version ($arch) is already in $target"
    return
  fi

  echo "Downloading $component $version ($arch)"
  archive="$work/$component.tar.gz"
  curl --proto '=https,file' --proto-redir '=https' -sSfL --retry 3 -o "$archive" "$url" ||
    die "could not download $url"
  actual="$(sha256sum "$archive")"
  actual="${actual%% *}"
  [ "$actual" = "$sha" ] ||
    die "checksum mismatch for $url: $lock says $sha, the download is $actual. It was not unpacked."

  # Both archives hold one top-level directory.
  mkdir "$work/$component"
  tar -xzf "$archive" -C "$work/$component" --strip-components=1
  [ -x "$work/$component/$binary" ] || die "$url holds no $binary"
  printf '%s\n' "$sha" >"$work/$component/$stamp"
  rm -rf -- "$target"
  mv -T "$work/$component" "$target"
}

fetch python bin/python3
fetch ruff ruff

# Another architecture's binaries cannot run here.
if [ "$arch" = "$host" ]; then
  "$dest/python/bin/python3" --version
  "$dest/ruff/ruff" --version
fi
echo "The $arch runtime is in $dest"
