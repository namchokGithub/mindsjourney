#!/bin/sh
# Downloads the NASA Blue Marble picture for July 2004 and writes public/map/satellite.webp.
# Run it with `pnpm satellite`. It needs macOS for sips, and cwebp from `brew install webp`.
set -eu
name=world.topo.bathy.200407.3x5400x2700.jpg
base=https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fL -o "$work/$name" "$base/bmng-topography-bathymetry/july/$name"
sips -z 2048 4096 -s format png "$work/$name" --out "$work/satellite.png" >/dev/null
cwebp -quiet -q 82 "$work/satellite.png" -o "$root/public/map/satellite.webp"
