import { GLOBE_RADIUS, type Vec3, toUnit } from '@/domain/geo';
import { fetchLines } from '@/places/map-files';
import { type DetailRequest, type DetailResponse, DETAIL_LAYERS } from './detail-layers';

/** Unit vectors of every line end to end, and the index where each line starts. */
type Layer = { units: Float32Array; lineStarts: Uint32Array };

async function loadLayer(name: string): Promise<Layer> {
  const lines = await fetchLines(name);
  const lineStarts = new Uint32Array(lines.length + 1);
  lines.forEach((line, i) => (lineStarts[i + 1] = lineStarts[i] + line.length / 2));
  const units = new Float32Array(lineStarts[lines.length] * 3);
  let offset = 0;
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 2) {
      units.set(toUnit(line[i + 1], line[i]), offset);
      offset += 3;
    }
  }
  return { units, lineStarts };
}

/** Segments with an end inside the circle, as x, y, z pairs in scene units. */
function select({ units, lineStarts }: Layer, center: Vec3, radius: number): Float32Array {
  const limit = Math.cos(radius);
  const isNear = (vertex: number) =>
    units[vertex * 3] * center[0] +
      units[vertex * 3 + 1] * center[1] +
      units[vertex * 3 + 2] * center[2] >
    limit;
  const picked: number[] = [];
  for (let line = 0; line + 1 < lineStarts.length; line++) {
    let wasNear = isNear(lineStarts[line]);
    for (let vertex = lineStarts[line] + 1; vertex < lineStarts[line + 1]; vertex++) {
      const near = isNear(vertex);
      if (near || wasNear) picked.push(vertex);
      wasNear = near;
    }
  }
  const positions = new Float32Array(picked.length * 6);
  picked.forEach((vertex, i) => {
    for (let k = 0; k < 6; k++) positions[i * 6 + k] = units[(vertex - 1) * 3 + k] * GLOBE_RADIUS;
  });
  return positions;
}

let layers: Promise<Layer[]> | null = null;

self.onmessage = async ({ data }: MessageEvent<DetailRequest>) => {
  layers ??= Promise.all(DETAIL_LAYERS.map((layer) => loadLayer(layer.name)));
  const positions = (await layers).map((layer) => select(layer, data.center, data.radius));
  self.postMessage({ id: data.id, positions } satisfies DetailResponse, {
    transfer: positions.map((array) => array.buffer),
  });
};
