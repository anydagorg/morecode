#!/usr/bin/env bash
# Draws the application icon's PNG sizes from desktop/build/icon.svg into desktop/build/icons/, the
# directory electron-builder reads (`linux.icon`). Run it again after changing the SVG; the PNGs are
# committed, so a packaging machine does not need this script. It also copies the SVG to
# docs/assets/logo.svg, the README's logo.
#
#   desktop/scripts/icon.sh
#
# Needs rsvg-convert (librsvg, package `librsvg2-bin` on Debian and Ubuntu, `librsvg` on Arch), or,
# failing that, ImageMagick's `magick` or `convert`.
set -euo pipefail

desktop="$(cd "$(dirname "$0")/.." && pwd)"
source="$desktop/build/icon.svg"
out="$desktop/build/icons"
sizes=(16 32 48 64 128 256 512)

if command -v rsvg-convert >/dev/null; then
  render() { rsvg-convert --width "$1" --height "$1" --output "$2" "$source"; }
elif command -v magick >/dev/null; then
  render() { magick -background none -density 1024 "$source" -resize "$1x$1" "PNG32:$2"; }
elif command -v convert >/dev/null; then
  render() { convert -background none -density 1024 "$source" -resize "$1x$1" "PNG32:$2"; }
else
  echo "icon: needs rsvg-convert, or ImageMagick (magick or convert)" >&2
  exit 1
fi

mkdir -p "$out"
for size in "${sizes[@]}"; do
  render "$size" "$out/${size}x${size}.png"
done
cp "$source" "$desktop/../docs/assets/logo.svg"
echo "icon: wrote ${#sizes[@]} sizes to $out"
