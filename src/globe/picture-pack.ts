/** Degrees. */
export type Bounds = { south: number; west: number; north: number; east: number };

/**
 * From coarse to sharp, in meters per pixel: `country` 500, `region` 160, `region-tile` 40, `area`
 * 40, and `tile` 10. Regions cover several provinces and areas cover a city. The field `area` holds
 * the bounds of the whole picture that a tile belongs to. The Geo style has `relief` at 370 and
 * `relief-tile` at 93.
 */
export type PackImage = {
  level: 'country' | 'region' | 'region-tile' | 'area' | 'tile' | 'relief' | 'relief-tile';
  bounds: Bounds;
  area: Bounds;
  picture: Blob;
};

/** Reads the format that `writePack` in scripts/satellite-tools.mjs writes. */
export async function readPack(pack: Blob): Promise<PackImage[]> {
  const jsonLength = new DataView(await pack.slice(0, 4).arrayBuffer()).getUint32(0, true);
  const start = 4 + jsonLength;
  const index = JSON.parse(await pack.slice(4, start).text()) as (Omit<PackImage, 'picture'> & {
    offset: number;
    length: number;
  })[];
  return index.map(({ level, bounds, area, offset, length }) => ({
    level,
    bounds,
    area,
    picture: pack.slice(start + offset, start + offset + length, 'image/webp'),
  }));
}
