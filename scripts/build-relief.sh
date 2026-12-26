#!/bin/sh
# Downloads the Natural Earth II relief (public domain) and writes public/map/relief.webp.
# Run it with `pnpm relief`. It needs macOS for sips, and cwebp from `brew install webp`.
set -eu
name=NE2_50M_SR_W
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fL -o "$work/relief.zip" "https://naciscdn.org/naturalearth/50m/raster/$name.zip"
unzip -qj "$work/relief.zip" '*.tif' -d "$work"
sips -z 2048 4096 -s format png "$work/$name.tif" --out "$work/relief.png" >/dev/null
cwebp -quiet -q 80 "$work/relief.png" -o "$root/public/map/relief.webp"
