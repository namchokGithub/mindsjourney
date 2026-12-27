import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TransportMode } from '@/domain/types';
import { MODE_COLORS } from './palette';

/** `body` is the color of the transport mode, so that a model matches its route. */
type Tone = 'body' | 'white' | 'glass' | 'dark' | 'skin';
type Part = { shape: BufferGeometry; tone: Tone };
type Vec = [x: number, y: number, z: number];

const TONES: Record<Exclude<Tone, 'body'>, string> = {
  white: '#f4f7ff',
  glass: '#22324f',
  dark: '#6b7898',
  skin: '#ffd9b8',
};

/** Models look toward +z and stand on y = 0. `top` makes the upper side smaller than the lower. */
function box(tone: Tone, [w, h, l]: Vec, [x, y, z]: Vec, top: [w: number, l: number] = [1, 1]) {
  const shape = new BoxGeometry(w, h, l);
  const { array } = shape.attributes.position;
  for (let i = 0; i < array.length; i += 3)
    if (array[i + 1] > 0) {
      array[i] *= top[0];
      array[i + 2] *= top[1];
    }
  return { tone, shape: shape.translate(x, y, z) };
}

/** A wheel at both sides of each axle, or one in the middle for `gap` 0. */
const wheels = (radius: number, width: number, gap: number, axles: number[]): Part[] =>
  axles.flatMap((z) =>
    (gap === 0 ? [0] : [-gap, gap]).map((x) => ({
      tone: 'dark' as const,
      shape: new CylinderGeometry(radius, radius, width, 10)
        .rotateZ(Math.PI / 2)
        .translate(x, radius, z),
    })),
  );

/** A limb or a bar between two points. */
function rod(tone: Tone, radius: number, [x1, y1, z1]: Vec, [x2, y2, z2]: Vec): Part {
  const [dx, dy, dz] = [x2 - x1, y2 - y1, z2 - z1];
  const length = Math.hypot(dx, dy, dz);
  const shape = new CylinderGeometry(radius, radius, length, 5)
    .rotateX(Math.acos(dy / length))
    .rotateY(Math.atan2(dx, dz))
    .translate((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  return { tone, shape };
}

const head = (at: Vec, radius = 0.13, tone: Tone = 'skin'): Part => ({
  tone,
  shape: new IcosahedronGeometry(radius, 0).translate(...at),
});

/** A person on foot. `stride` moves the feet and the hands, and `lean` moves the shoulders. */
const person = (stride: number, lean: number): Part[] => [
  rod('dark', 0.065, [0.08, 0.5, 0], [0.08, 0.04, stride]),
  rod('dark', 0.065, [-0.08, 0.5, 0], [-0.08, 0.04, -stride]),
  box('body', [0.3, 0.42, 0.2], [0, 0.68, lean / 2], [1.15, 1]),
  rod('body', 0.05, [0.2, 0.84, lean], [0.24, 0.5, lean - stride * 0.9]),
  rod('body', 0.05, [-0.2, 0.84, lean], [-0.24, 0.5, lean + stride * 0.9]),
  head([0, 1.04, lean * 1.3]),
];

const rider = (seat: number, reach: number): Part[] => [
  rod('dark', 0.05, [0.08, seat, -0.12], [0.1, seat - 0.3, 0.12]),
  rod('dark', 0.05, [-0.08, seat, -0.12], [-0.1, seat - 0.3, 0.12]),
  rod('white', 0.11, [0, seat, -0.12], [0, seat + 0.34, 0.06]),
  rod('white', 0.04, [0.12, seat + 0.32, 0.06], [0.14, seat + 0.08, reach]),
  rod('white', 0.04, [-0.12, seat + 0.32, 0.06], [-0.14, seat + 0.08, reach]),
  head([0, seat + 0.52, 0.12]),
];

/** One coach of a train. `z` is its middle. */
const coach = (z: number, length: number): Part[] => [
  box('body', [0.36, 0.2, length], [0, 0.18, z]),
  box('glass', [0.35, 0.12, length - 0.02], [0, 0.34, z]),
  box('white', [0.36, 0.08, length], [0, 0.44, z], [0.75, 0.96]),
  box('dark', [0.26, 0.08, length - 0.12], [0, 0.04, z]),
];

const PARTS: Record<TransportMode, () => Part[]> = {
  walking: () => person(0.16, 0),
  running: () => person(0.32, 0.14),
  cycling: () => [
    ...wheels(0.24, 0.04, 0, [-0.38, 0.38]),
    rod('body', 0.035, [0, 0.24, -0.38], [0, 0.56, -0.12]),
    rod('body', 0.035, [0, 0.24, -0.38], [0, 0.24, 0]),
    rod('body', 0.035, [0, 0.24, 0], [0, 0.56, -0.12]),
    rod('body', 0.035, [0, 0.24, 0], [0, 0.58, 0.28]),
    rod('body', 0.035, [0, 0.56, -0.12], [0, 0.58, 0.28]),
    rod('body', 0.035, [0, 0.24, 0.38], [0, 0.68, 0.26]),
    rod('dark', 0.03, [-0.16, 0.68, 0.26], [0.16, 0.68, 0.26]),
    ...rider(0.64, 0.24),
  ],
  motorcycle: () => [
    ...wheels(0.21, 0.12, 0, [-0.4, 0.42]),
    box('body', [0.2, 0.2, 0.46], [0, 0.4, 0.04], [0.8, 0.8]),
    box('dark', [0.18, 0.08, 0.42], [0, 0.46, -0.24]),
    box('body', [0.16, 0.08, 0.2], [0, 0.46, -0.48]),
    rod('dark', 0.04, [0, 0.21, 0.42], [0, 0.64, 0.24]),
    rod('dark', 0.03, [-0.2, 0.64, 0.24], [0.2, 0.64, 0.24]),
    box('white', [0.12, 0.1, 0.06], [0, 0.56, 0.34]),
    ...rider(0.54, 0.22),
  ],
  car: () => [
    box('body', [0.5, 0.18, 1.1], [0, 0.21, 0], [0.96, 0.96]),
    box('glass', [0.46, 0.17, 0.62], [0, 0.38, -0.07], [0.82, 0.66]),
    box('body', [0.38, 0.03, 0.42], [0, 0.48, -0.07]),
    box('white', [0.1, 0.06, 0.03], [0.16, 0.23, 0.545]),
    box('white', [0.1, 0.06, 0.03], [-0.16, 0.23, 0.545]),
    ...wheels(0.12, 0.08, 0.23, [-0.33, 0.33]),
  ],
  bus: () => [
    box('body', [0.44, 0.24, 1.3], [0, 0.23, 0]),
    box('glass', [0.43, 0.16, 1.28], [0, 0.43, 0]),
    box('white', [0.44, 0.08, 1.3], [0, 0.55, 0], [0.88, 0.96]),
    // Pillars between the windows.
    ...[-0.42, -0.14, 0.14, 0.42].map((z) => box('body', [0.445, 0.16, 0.04], [0, 0.43, z])),
    ...wheels(0.12, 0.08, 0.2, [-0.4, 0.4]),
  ],
  train: () => [
    ...coach(-0.5, 0.8),
    ...coach(0.2, 0.52),
    // The long nose of a fast train.
    box('body', [0.36, 0.2, 0.44], [0, 0.18, 0.68], [0.8, 0.5]),
    box('glass', [0.33, 0.14, 0.24], [0, 0.34, 0.54], [0.8, 0.5]),
  ],
  subway: () => [
    ...coach(-0.42, 0.72),
    ...coach(0.34, 0.72),
    box('glass', [0.28, 0.16, 0.02], [0, 0.32, 0.71]),
    box('white', [0.06, 0.05, 0.03], [0.11, 0.16, 0.705]),
    box('white', [0.06, 0.05, 0.03], [-0.11, 0.16, 0.705]),
  ],
  tram: () => [
    ...coach(0, 1.1),
    box('body', [0.35, 0.3, 0.1], [0, 0.25, 0.58], [0.85, 0.3]),
    box('body', [0.35, 0.3, 0.1], [0, 0.25, -0.58], [0.85, 0.3]),
    // The arm to the wire.
    rod('dark', 0.02, [0, 0.48, -0.15], [0, 0.62, 0.02]),
    rod('dark', 0.02, [0, 0.62, 0.02], [0, 0.74, -0.15]),
    rod('dark', 0.02, [-0.16, 0.74, -0.15], [0.16, 0.74, -0.15]),
  ],
  ferry: () => {
    // A prism with three sides makes the bow. The hull gets wider toward the deck.
    const bow = new CylinderGeometry(0.29, 0.2, 0.22, 3).scale(1, 1, 1.4).translate(0, 0.11, 0.52);
    return [
      box('body', [0.4, 0.22, 0.95], [0, 0.11, -0.14], [1.25, 1.03]),
      { tone: 'body', shape: bow },
      box('white', [0.38, 0.16, 0.7], [0, 0.3, -0.18]),
      box('glass', [0.385, 0.06, 0.6], [0, 0.31, -0.18]),
      box('white', [0.28, 0.13, 0.36], [0, 0.44, -0.1], [0.9, 0.8]),
      rod('body', 0.07, [0, 0.36, -0.38], [0, 0.66, -0.42]),
    ];
  },
  flight: () => {
    const along = (shape: BufferGeometry, z: number) =>
      shape.rotateX(Math.PI / 2).translate(0, 0.26, z);
    /** A flat wing that goes back toward its tip. */
    const wing = (side: number, span: number, depth: number, z: number, y: number): Part => {
      const { shape } = box('white', [span, 0.03, depth], [(side * span) / 2, y, z]);
      const { array } = shape.attributes.position;
      for (let i = 0; i < array.length; i += 3) {
        const reach = Math.abs(array[i]) / span;
        array[i + 2] = z + (array[i + 2] - z) * (1 - 0.55 * reach) - reach * depth * 0.9;
      }
      return { tone: 'body', shape };
    };
    return [
      { tone: 'white', shape: along(new CylinderGeometry(0.11, 0.11, 0.9, 8), 0) },
      { tone: 'white', shape: along(new ConeGeometry(0.11, 0.2, 8), 0.55) },
      { tone: 'white', shape: along(new CylinderGeometry(0.11, 0.03, 0.28, 8), -0.59) },
      box('glass', [0.12, 0.05, 0.08], [0, 0.34, 0.44], [0.8, 0.5]),
      wing(1, 0.72, 0.32, 0.12, 0.24),
      wing(-1, 0.72, 0.32, 0.12, 0.24),
      wing(1, 0.28, 0.16, -0.58, 0.3),
      wing(-1, 0.28, 0.16, -0.58, 0.3),
      box('body', [0.03, 0.28, 0.2], [0, 0.45, -0.62], [1, 0.6]),
      rod('dark', 0.05, [0.3, 0.17, -0.02], [0.3, 0.17, 0.2]),
      rod('dark', 0.05, [-0.3, 0.17, -0.02], [-0.3, 0.17, 0.2]),
    ];
  },
  // Nobody knows what it was, so it is only an arrow head.
  other: () => [
    {
      tone: 'body',
      shape: new OctahedronGeometry(0.4, 0).scale(0.7, 0.5, 1.2).translate(0, 0.2, 0),
    },
  ],
};

function build(mode: TransportMode): BufferGeometry {
  const parts = PARTS[mode]().map(({ shape, tone }) => {
    // Each face keeps its own corners, so that it has one flat shade.
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.deleteAttribute('uv');
    flat.computeVertexNormals();
    const color = new Color(tone === 'body' ? MODE_COLORS[mode] : TONES[tone]);
    const { count } = flat.attributes.position;
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(tint, i * 3);
    flat.setAttribute('tint', new BufferAttribute(tint, 3));
    return flat;
  });
  const model = mergeGeometries(parts);
  // All models then need the same number of pixels, a person as well as a train.
  model.computeBoundingSphere();
  const { center, radius } = model.boundingSphere!;
  return model.translate(-center.x, -center.y, -center.z).scale(1 / radius, 1 / radius, 1 / radius);
}

const models = new Map<TransportMode, BufferGeometry>();

/** A model with radius 1 around its middle. It stays for the life of the page, at a few kilobytes. */
export function modelOf(mode: TransportMode): BufferGeometry {
  const model = models.get(mode) ?? build(mode);
  models.set(mode, model);
  return model;
}
