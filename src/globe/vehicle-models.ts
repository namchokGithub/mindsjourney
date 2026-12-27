import {
  BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TransportMode } from '@/domain/types';
import { MODE_COLORS } from './palette';

/**
 * Every model follows the same rules: it looks toward +z, +x is its left side, it stands on y = 0,
 * and the origin is on the ground under its middle.
 */
type Vec = [x: number, y: number, z: number];
/** A point of a side view: z to the front, y up. */
type SidePoint = [z: number, y: number];

/** How a surface reflects: the strength of the highlight, its sharpness, and its own light. */
type Finish = [strength: number, sharpness: number, glow: number];
const PAINT: Finish = [0.3, 36, 0];
const GLASS: Finish = [0.85, 70, 0];
const METAL: Finish = [0.6, 18, 0];
const RUBBER: Finish = [0.06, 8, 0];
const SOFT: Finish = [0.04, 6, 0];
const LIGHT: Finish = [0.2, 20, 0.75];

/** A number is the brightness of the color of the transport mode. */
const SURFACES = {
  body: { color: 1, finish: PAINT },
  bodyDark: { color: 0.55, finish: PAINT },
  shirt: { color: 1, finish: SOFT },
  white: { color: '#e8e6df', finish: PAINT },
  glass: { color: '#2b3d60', finish: GLASS },
  trim: { color: '#5d667d', finish: RUBBER },
  rubber: { color: '#434a5e', finish: RUBBER },
  metal: { color: '#b6bfd0', finish: METAL },
  lamp: { color: '#fff0bd', finish: LIGHT },
  tail: { color: '#ff3b30', finish: LIGHT },
  skin: { color: '#f2bd94', finish: SOFT },
  hair: { color: '#5b4034', finish: SOFT },
  denim: { color: '#5a70a8', finish: SOFT },
  cloth: { color: '#eceff6', finish: SOFT },
} satisfies Record<string, { color: number | string; finish: Finish }>;
type Surface = keyof typeof SURFACES;
type Part = { surface: Surface; shape: BufferGeometry };

/** Moves every point of a shape. */
function bend(shape: BufferGeometry, move: (point: Vec) => Vec): BufferGeometry {
  const { array } = shape.attributes.position;
  for (let i = 0; i < array.length; i += 3)
    array.set(move([array[i], array[i + 1], array[i + 2]]), i);
  return shape;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const share = (value: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/** A box with round edges. `top` scales the width and the length of its upper side. */
function block(
  surface: Surface,
  [w, h, l]: Vec,
  [x, y, z]: Vec,
  {
    round = 0.03,
    top = [1, 1],
    shift = 0,
  }: { round?: number; top?: number[]; shift?: number } = {},
): Part {
  const radius = Math.min(round, w * 0.49, h * 0.49, l * 0.49);
  const shape = bend(new RoundedBoxGeometry(w, h, l, 2, radius), ([px, py, pz]) => {
    const t = py / h + 0.5;
    return [px * mix(1, top[0], t), py, pz * mix(1, top[1], t) + shift * t];
  });
  return { surface, shape: shape.translate(x, y, z) };
}

/** Makes the upper part narrower: `[from height, to height, width that is left]`. */
type Taper = [from: number, to: number, left: number];

/** A side view with a width. Its edges are round, and `wheels` cuts the arches out of its floor. */
function side(
  surface: Surface,
  width: number,
  points: SidePoint[],
  options: { round?: number; taper?: Taper; arches?: { at: number[]; radius: number } } = {},
): Part {
  const { round = 0.03, taper, arches } = options;
  const shape = new Shape();
  // The outline starts at the rear end of the floor and goes to the front.
  shape.moveTo(...points[0]);
  for (const z of arches?.at ?? []) {
    shape.lineTo(z - arches!.radius, points[0][1]);
    shape.absarc(z, points[0][1], arches!.radius, Math.PI, 0, true);
  }
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const bevel = Math.min(round, width * 0.45);
  const extruded = new ExtrudeGeometry(shape, {
    depth: width - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 7,
  })
    .translate(0, 0, bevel - width / 2)
    .rotateY(-Math.PI / 2);
  if (taper)
    bend(extruded, ([x, y, z]) => [x * mix(1, taper[2], share(y, taper[0], taper[1])), y, z]);
  return { surface, shape: extruded };
}

/** A flat shape seen from above, as [x, z]. */
function plate(
  surface: Surface,
  points: [x: number, z: number][],
  bottom: number,
  height: number,
  round = 0.012,
): Part {
  const bevel = Math.min(round, height * 0.45);
  const shape = new ExtrudeGeometry(new Shape(points.map(([x, z]) => new Vector2(x, -z))), {
    depth: height - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  return { surface, shape: shape.rotateX(-Math.PI / 2).translate(0, bottom + bevel, 0) };
}

const mirrored = (points: [number, number][]) =>
  points.map(([x, z]): [number, number] => [-x, z]).reverse();

/** A tube with round ends between two points. */
function limb(surface: Surface, radius: number, from: Vec, to: Vec, sides = 12): Part {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const way = b.clone().sub(a);
  const shape = new CapsuleGeometry(radius, way.length(), 2, sides).applyQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()),
  );
  const { x, y, z } = a.add(b).multiplyScalar(0.5);
  return { surface, shape: shape.translate(x, y, z) };
}

const ball = (surface: Surface, radius: number, at: Vec, scale: Vec = [1, 1, 1]): Part => ({
  surface,
  shape: new SphereGeometry(radius, 14, 10).scale(...scale).translate(...at),
});

/** A round body along z, from the rear to the front. */
const turned = (surface: Surface, points: [radius: number, z: number][], sides = 16): Part => ({
  surface,
  shape: new LatheGeometry(
    points.map(([radius, z]) => new Vector2(radius, z)),
    sides,
  ).rotateX(Math.PI / 2),
});

/** A tyre with a round shoulder, a rim, and a hub. `x` is the middle of the tyre. */
function wheel(radius: number, width: number, x: number, z: number): Part[] {
  const half = width / 2;
  const tyre = new LatheGeometry(
    [
      [0.5, -half],
      [0.88, -half],
      [1, -half * 0.55],
      [1, half * 0.55],
      [0.88, half],
      [0.5, half],
    ].map(([r, y]) => new Vector2(r * radius, y)),
    18,
  );
  const disc = (r: number, w: number) => new CylinderGeometry(r * radius, r * radius, w, 14);
  const place = (shape: BufferGeometry) => shape.rotateZ(Math.PI / 2).translate(x, radius, z);
  return [
    { surface: 'rubber', shape: place(tyre) },
    { surface: 'metal', shape: place(disc(0.58, width * 0.94)) },
    { surface: 'trim', shape: place(disc(0.2, width * 1.04)) },
  ];
}

const wheelPairs = (radius: number, width: number, gap: number, axles: number[]) =>
  axles.flatMap((z) => [-gap, gap].flatMap((x) => wheel(radius, width, x, z)));

/** The same part at the left and at the right. */
const pair = (make: (sign: 1 | -1) => Part): Part[] => [make(1), make(-1)];

type Pose = {
  pelvis: Vec;
  chest: Vec;
  head: Vec;
  /** Left, then right. */
  knees: [Vec, Vec];
  feet: [Vec, Vec];
  elbows: [Vec, Vec];
  hands: [Vec, Vec];
};
type Outfit = { top: Surface; legs: Surface; calves: Surface; shoes: Surface };

/** A person from joints, so that a pose is only a list of points. */
function person(pose: Pose, { top, legs, calves, shoes }: Outfit): Part[] {
  const { pelvis, chest, head } = pose;
  const [low, high] = [new Vector3(...pelvis), new Vector3(...chest)];
  const spine = high.clone().sub(low);
  const height = spine.length() + 0.12;
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), spine.normalize());
  const torso = block(top, [0.24, height, 0.17], [0, 0, 0], { round: 0.075, top: [1.28, 1.05] });
  const middle = low.add(high).multiplyScalar(0.5);
  torso.shape.applyQuaternion(turn).translate(middle.x, middle.y, middle.z);
  const joint = ([x, y, z]: Vec, side: number, out: number, up: number): Vec => [
    x + side * out,
    y + up,
    z,
  ];
  return [
    torso,
    block(legs, [0.235, 0.13, 0.175], pelvis, { round: 0.06 }),
    limb('skin', 0.045, chest, [head[0], head[1] - 0.08, head[2]]),
    ball('skin', 0.125, head, [0.94, 1.05, 1]),
    ...[1, -1].flatMap((sign, i): Part[] => {
      const hip = joint(pelvis, sign, 0.068, -0.02);
      const shoulder = joint(chest, sign, 0.158, 0.02);
      const [x, y, z] = pose.feet[i];
      return [
        limb(legs, 0.062, hip, pose.knees[i]),
        limb(calves, 0.05, pose.knees[i], [x, y + 0.07, z]),
        block(shoes, [0.095, 0.075, 0.19], [x, y + 0.038, z + 0.035], { round: 0.035 }),
        limb(top, 0.047, shoulder, pose.elbows[i]),
        limb('skin', 0.036, pose.elbows[i], pose.hands[i]),
        ball('skin', 0.045, pose.hands[i]),
      ];
    }),
  ];
}

/** A helmet with a visor, for the riders. */
const helmet = ([x, y, z]: Vec, isClosed: boolean): Part[] => [
  ball('body', 0.15, [x, y + 0.025, z - 0.012], isClosed ? [0.98, 1.02, 1.06] : [1, 0.86, 1.16]),
  ...(isClosed
    ? [block('glass', [0.21, 0.085, 0.1], [x, y + 0.015, z + 0.112], { round: 0.04 })]
    : [block('white', [0.05, 0.03, 0.26], [x, y + 0.147, z - 0.02], { round: 0.014 })]),
];

/** Round lamps would vanish at this size, so all lamps are plain blocks. */
const lamps = (surface: 'lamp' | 'tail', size: Vec, x: number, y: number, z: number) =>
  pair((sign) => block(surface, size, [sign * x, y, z], { round: 0.02 }));

const bumper = (width: number, y: number, z: number): Part =>
  block('trim', [width, 0.075, 0.09], [0, y, z], { round: 0.032 });

/** Windows on both sides: a slab that is a little wider than the body. */
const windows = (
  width: number,
  spans: [from: number, to: number][],
  [low, high]: [number, number],
  taper?: Taper,
) =>
  spans.map(([from, to]) =>
    side(
      'glass',
      width,
      [
        [from, low],
        [to, low],
        [to, high],
        [from, high],
      ],
      { round: 0.012, taper },
    ),
  );

/** One coach of a train, from `from` to `to`. */
function coach(from: number, to: number, width: number, height: number): Part[] {
  const [z, length] = [(from + to) / 2, to - from];
  return [
    block('body', [width, height, length], [0, 0.1 + height / 2, z], { round: 0.055 }),
    block('white', [width * 0.8, 0.05, length - 0.06], [0, 0.11 + height, z], { round: 0.024 }),
    block('trim', [width * 0.78, 0.12, length * 0.84], [0, 0.07, z], { round: 0.03 }),
    side(
      'white',
      width + 0.01,
      [
        [from + 0.03, 0.17],
        [to - 0.03, 0.17],
        [to - 0.03, 0.215],
        [from + 0.03, 0.215],
      ],
      { round: 0.006 },
    ),
  ];
}

const MODELS: Record<TransportMode, () => Part[]> = {
  walking: () => [
    ...person(
      {
        pelvis: [0, 0.52, 0],
        chest: [0, 0.8, 0.03],
        head: [0, 1.05, 0.06],
        knees: [
          [0.075, 0.31, 0.13],
          [-0.075, 0.29, 0.01],
        ],
        feet: [
          [0.075, 0.01, 0.19],
          [-0.075, 0.05, -0.21],
        ],
        elbows: [
          [0.215, 0.62, -0.08],
          [-0.215, 0.62, 0.08],
        ],
        hands: [
          [0.21, 0.47, 0.01],
          [-0.2, 0.52, 0.23],
        ],
      },
      { top: 'shirt', legs: 'denim', calves: 'denim', shoes: 'cloth' },
    ),
    ball('hair', 0.132, [0, 1.085, 0.035], [0.98, 0.92, 0.98]),
    // A traveler carries a backpack.
    block('bodyDark', [0.24, 0.32, 0.14], [0, 0.73, -0.12], { round: 0.055, top: [0.86, 0.9] }),
    block('bodyDark', [0.17, 0.13, 0.05], [0, 0.67, -0.2], { round: 0.024 }),
  ],
  running: () => [
    ...person(
      {
        pelvis: [0, 0.54, -0.03],
        chest: [0, 0.8, 0.09],
        head: [0, 1.03, 0.18],
        knees: [
          [0.075, 0.48, 0.22],
          [-0.075, 0.3, -0.06],
        ],
        feet: [
          [0.075, 0.17, 0.24],
          [-0.075, 0.07, -0.33],
        ],
        elbows: [
          [0.225, 0.68, -0.12],
          [-0.225, 0.64, 0.13],
        ],
        hands: [
          [0.2, 0.56, 0.06],
          [-0.17, 0.79, 0.27],
        ],
      },
      { top: 'shirt', legs: 'trim', calves: 'skin', shoes: 'cloth' },
    ),
    ball('hair', 0.132, [0, 1.07, 0.15], [0.98, 0.9, 0.98]),
    {
      surface: 'cloth',
      shape: new TorusGeometry(0.128, 0.018, 6, 18).rotateX(1.35).translate(0, 1.07, 0.17),
    },
  ],
  cycling: () => {
    const [rear, front]: [Vec, Vec] = [
      [0, 0.25, -0.4],
      [0, 0.25, 0.42],
    ];
    const crank: Vec = [0, 0.27, -0.04];
    const seat: Vec = [0, 0.6, -0.17];
    const neck: Vec = [0, 0.62, 0.27];
    const helmetAt: Vec = [0, 1.13, 0.17];
    const round = (radius: number, tube: number, z: number) =>
      new TorusGeometry(radius, tube, 6, 24).rotateY(Math.PI / 2).translate(0, 0.25, z);
    return [
      ...[rear, front].flatMap(([, , z]): Part[] => [
        { surface: 'rubber', shape: round(0.222, 0.028, z) },
        { surface: 'metal', shape: round(0.19, 0.014, z) },
        ball('metal', 0.032, [0, 0.25, z]),
        ...[0, 1, 2].map((i) => {
          const [y, along] = [Math.cos(i * 1.05) * 0.19, Math.sin(i * 1.05) * 0.19];
          return limb('metal', 0.007, [0, 0.25 - y, z - along], [0, 0.25 + y, z + along], 5);
        }),
      ]),
      limb('body', 0.028, rear, crank),
      limb('body', 0.028, rear, seat),
      limb('body', 0.032, crank, seat),
      limb('body', 0.034, crank, neck),
      limb('body', 0.03, [0, 0.57, -0.16], neck),
      limb('body', 0.026, front, [0, 0.72, 0.24]),
      limb('trim', 0.022, [-0.17, 0.73, 0.27], [0.17, 0.73, 0.27]),
      block('rubber', [0.12, 0.05, 0.22], [0, 0.64, -0.18], { round: 0.022 }),
      limb('metal', 0.018, [0.09, 0.14, 0.02], [-0.09, 0.4, -0.1]),
      ...person(
        {
          pelvis: [0, 0.72, -0.17],
          chest: [0, 0.93, 0.05],
          head: helmetAt,
          knees: [
            [0.1, 0.5, 0.1],
            [-0.1, 0.62, 0.12],
          ],
          feet: [
            [0.1, 0.13, 0.0],
            [-0.1, 0.37, -0.09],
          ],
          elbows: [
            [0.21, 0.79, 0.12],
            [-0.21, 0.79, 0.12],
          ],
          hands: [
            [0.15, 0.755, 0.27],
            [-0.15, 0.755, 0.27],
          ],
        },
        { top: 'cloth', legs: 'denim', calves: 'skin', shoes: 'cloth' },
      ),
      ...helmet(helmetAt, false),
    ];
  },
  motorcycle: () => {
    const head: Vec = [0, 1.05, 0.04];
    return [
      ...wheel(0.215, 0.12, 0, -0.44),
      ...wheel(0.215, 0.11, 0, 0.47),
      ...pair((sign) =>
        limb('metal', 0.022, [sign * 0.08, 0.215, 0.47], [sign * 0.07, 0.66, 0.27]),
      ),
      ...pair((sign) =>
        limb('trim', 0.026, [sign * 0.085, 0.215, -0.44], [sign * 0.06, 0.32, -0.1]),
      ),
      // Fenders that follow the tyres.
      side(
        'body',
        0.14,
        [
          [0.27, 0.36],
          [0.33, 0.42],
          [0.45, 0.46],
          [0.6, 0.42],
          [0.62, 0.38],
          [0.46, 0.425],
          [0.34, 0.38],
        ],
        { round: 0.012 },
      ),
      block('metal', [0.21, 0.2, 0.26], [0, 0.29, 0.03], { round: 0.05 }),
      block('trim', [0.24, 0.07, 0.17], [0, 0.31, 0.03], { round: 0.03 }),
      side(
        'body',
        0.23,
        [
          [-0.1, 0.4],
          [0.22, 0.4],
          [0.3, 0.54],
          [0.2, 0.63],
          [0.02, 0.63],
          [-0.12, 0.52],
        ],
        { round: 0.07 },
      ),
      block('rubber', [0.2, 0.08, 0.38], [0, 0.52, -0.25], { round: 0.038, shift: -0.02 }),
      side(
        'body',
        0.17,
        [
          [-0.46, 0.43],
          [-0.1, 0.4],
          [-0.1, 0.49],
          [-0.6, 0.6],
          [-0.62, 0.55],
        ],
        { round: 0.03 },
      ),
      block('tail', [0.12, 0.05, 0.04], [0, 0.56, -0.615], { round: 0.018 }),
      limb('metal', 0.038, [-0.14, 0.24, -0.1], [-0.15, 0.3, -0.52]),
      side(
        'body',
        0.2,
        [
          [0.24, 0.52],
          [0.4, 0.56],
          [0.42, 0.64],
          [0.28, 0.74],
        ],
        { round: 0.045 },
      ),
      block('lamp', [0.12, 0.075, 0.05], [0, 0.605, 0.41], { round: 0.024 }),
      side(
        'glass',
        0.15,
        [
          [0.29, 0.7],
          [0.37, 0.66],
          [0.27, 0.85],
          [0.24, 0.84],
        ],
        { round: 0.01 },
      ),
      limb('trim', 0.022, [-0.23, 0.71, 0.2], [0.23, 0.71, 0.2]),
      ...person(
        {
          pelvis: [0, 0.6, -0.22],
          chest: [0, 0.86, -0.06],
          head,
          knees: [
            [0.16, 0.5, 0.1],
            [-0.16, 0.5, 0.1],
          ],
          feet: [
            [0.15, 0.17, -0.04],
            [-0.15, 0.17, -0.04],
          ],
          elbows: [
            [0.25, 0.7, 0.03],
            [-0.25, 0.7, 0.03],
          ],
          hands: [
            [0.2, 0.735, 0.19],
            [-0.2, 0.735, 0.19],
          ],
        },
        { top: 'cloth', legs: 'denim', calves: 'denim', shoes: 'trim' },
      ),
      ...helmet(head, true),
    ];
  },
  car: () => {
    const taper: Taper = [0.36, 0.64, 0.8];
    return [
      side(
        'body',
        0.6,
        [
          [-0.62, 0.11],
          [0.62, 0.11],
          [0.64, 0.25],
          [0.58, 0.345],
          [0.27, 0.4],
          [-0.5, 0.41],
          [-0.62, 0.37],
          [-0.645, 0.25],
        ],
        { round: 0.05, arches: { at: [-0.38, 0.39], radius: 0.165 } },
      ),
      // The dark inside of the arches.
      block('trim', [0.46, 0.2, 1.08], [0, 0.22, 0], { round: 0.03 }),
      side(
        'body',
        0.53,
        [
          [-0.52, 0.37],
          [0.28, 0.37],
          [0.05, 0.635],
          [-0.37, 0.635],
        ],
        { round: 0.045, taper },
      ),
      ...[
        [
          [-0.435, 0.42],
          [-0.17, 0.42],
          [-0.17, 0.585],
          [-0.35, 0.585],
        ] satisfies SidePoint[],
        [
          [-0.13, 0.42],
          [0.18, 0.42],
          [0.04, 0.585],
          [-0.13, 0.585],
        ] satisfies SidePoint[],
      ].map((points) => side('glass', 0.545, points, { round: 0.012, taper })),
      side(
        'glass',
        0.42,
        [
          [-0.505, 0.415],
          [0.255, 0.415],
          [0.1, 0.592],
          [-0.405, 0.592],
        ],
        { round: 0.012, taper },
      ),
      bumper(0.61, 0.17, 0.625),
      bumper(0.61, 0.17, -0.63),
      block('trim', [0.24, 0.06, 0.04], [0, 0.27, 0.63], { round: 0.018 }),
      ...lamps('lamp', [0.13, 0.075, 0.05], 0.205, 0.285, 0.615),
      ...lamps('tail', [0.12, 0.07, 0.04], 0.21, 0.31, -0.63),
      ...pair((sign) => block('body', [0.07, 0.055, 0.06], [sign * 0.305, 0.44, 0.17])),
      ...wheelPairs(0.14, 0.12, 0.245, [-0.38, 0.39]),
    ];
  },
  bus: () => [
    side(
      'body',
      0.56,
      [
        [-0.8, 0.11],
        [0.8, 0.11],
        [0.82, 0.4],
        [0.77, 0.74],
        [-0.78, 0.74],
        [-0.81, 0.68],
      ],
      { round: 0.055, arches: { at: [-0.45, 0.5], radius: 0.165 } },
    ),
    block('trim', [0.44, 0.2, 1.3], [0, 0.22, 0]),
    block('white', [0.5, 0.06, 1.46], [0, 0.745, -0.01], { round: 0.028 }),
    block('white', [0.32, 0.08, 0.36], [0, 0.8, -0.38], { round: 0.032 }),
    block('white', [0.24, 0.05, 0.22], [0, 0.79, 0.2], { round: 0.022 }),
    side(
      'white',
      0.57,
      [
        [-0.78, 0.335],
        [0.78, 0.335],
        [0.78, 0.38],
        [-0.78, 0.38],
      ],
      { round: 0.006 },
    ),
    ...windows(
      0.575,
      [
        [-0.72, -0.44],
        [-0.4, -0.12],
        [-0.08, 0.2],
        [0.24, 0.46],
        [0.5, 0.72],
      ],
      [0.43, 0.65],
    ),
    // The door at the left side, as in Thailand.
    block('glass', [0.03, 0.42, 0.19], [0.274, 0.41, 0.7], { round: 0.012 }),
    side(
      'glass',
      0.48,
      [
        [0.6, 0.37],
        [0.83, 0.37],
        [0.796, 0.63],
        [0.6, 0.63],
      ],
      { round: 0.014 },
    ),
    block('lamp', [0.3, 0.05, 0.03], [0, 0.685, 0.783], { round: 0.012 }),
    block('glass', [0.4, 0.16, 0.03], [0, 0.55, -0.803], { round: 0.012 }),
    bumper(0.57, 0.165, 0.8),
    bumper(0.57, 0.165, -0.8),
    ...lamps('lamp', [0.11, 0.07, 0.04], 0.2, 0.28, 0.81),
    ...lamps('tail', [0.07, 0.11, 0.04], 0.225, 0.3, -0.8),
    ...pair((sign) => block('trim', [0.05, 0.12, 0.05], [sign * 0.31, 0.56, 0.79])),
    ...wheelPairs(0.145, 0.12, 0.225, [-0.45, 0.5]),
  ],
  train: () => {
    /** The nose gets narrow toward its tip. */
    const narrow = (part: Part): Part => {
      bend(part.shape, ([x, y, z]) => [x * (1 - 0.62 * share(z, 0.3, 1.02) ** 2), y, z]);
      return part;
    };
    return [
      ...coach(-1.02, -0.27, 0.42, 0.42),
      ...windows(
        0.43,
        [-0.94, -0.8, -0.66, -0.52, -0.38].map((z) => [z, z + 0.095]),
        [0.33, 0.44],
      ),
      block('rubber', [0.34, 0.36, 0.08], [0, 0.3, -0.24]),
      narrow(
        side(
          'body',
          0.42,
          [
            [-0.21, 0.1],
            [0.3, 0.1],
            [0.6, 0.1],
            [0.88, 0.1],
            [1.02, 0.14],
            [1.04, 0.19],
            [0.97, 0.26],
            [0.84, 0.33],
            [0.68, 0.41],
            [0.5, 0.485],
            [0.32, 0.52],
            [-0.21, 0.52],
          ],
          { round: 0.055 },
        ),
      ),
      narrow(
        side(
          'white',
          0.432,
          [
            [-0.18, 0.17],
            [0.3, 0.17],
            [0.6, 0.165],
            [0.9, 0.15],
            [0.9, 0.19],
            [0.6, 0.21],
            [0.3, 0.215],
            [-0.18, 0.215],
          ],
          { round: 0.006 },
        ),
      ),
      block('white', [0.336, 0.05, 0.46], [0, 0.53, 0.05], { round: 0.024 }),
      block('trim', [0.33, 0.12, 0.8], [0, 0.07, 0.22]),
      ...windows(
        0.43,
        [-0.14, 0, 0.14].map((z) => [z, z + 0.095]),
        [0.33, 0.44],
      ),
      // The windscreen lies on the slope of the nose.
      side(
        'glass',
        0.24,
        [
          [0.44, 0.44],
          [0.7, 0.36],
          [0.72, 0.402],
          [0.5, 0.498],
          [0.44, 0.5],
        ],
        { round: 0.012 },
      ),
      ...lamps('lamp', [0.05, 0.035, 0.09], 0.082, 0.262, 0.915),
      ...lamps('tail', [0.07, 0.05, 0.03], 0.13, 0.27, -1.02),
    ];
  },
  subway: () => {
    const doors = [-0.72, -0.3, 0.2, 0.62];
    return [
      ...coach(-0.93, -0.03, 0.44, 0.48),
      ...coach(0.03, 0.93, 0.44, 0.48),
      block('rubber', [0.34, 0.4, 0.1], [0, 0.33, 0]),
      ...doors.flatMap((z) => [
        block('white', [0.452, 0.36, 0.17], [0, 0.32, z], { round: 0.008 }),
        ...pair((sign) => block('glass', [0.02, 0.15, 0.055], [sign * 0.222, 0.4, z - 0.04])),
        ...pair((sign) => block('glass', [0.02, 0.15, 0.055], [sign * 0.222, 0.4, z + 0.04])),
      ]),
      ...windows(
        0.45,
        [
          [-0.6, -0.42],
          [-0.18, -0.08],
          [0.08, 0.1],
          [0.32, 0.5],
          [0.74, 0.86],
        ],
        [0.34, 0.47],
      ),
      // A dark face with a white frame, as subway trains have.
      block('white', [0.39, 0.4, 0.04], [0, 0.35, 0.925], { round: 0.018 }),
      block('glass', [0.33, 0.2, 0.04], [0, 0.42, 0.937], { round: 0.018 }),
      block('lamp', [0.16, 0.035, 0.03], [0, 0.54, 0.937], { round: 0.012 }),
      ...lamps('lamp', [0.08, 0.055, 0.04], 0.13, 0.22, 0.937),
      ...lamps('tail', [0.08, 0.055, 0.04], 0.13, 0.22, -0.925),
      block('glass', [0.3, 0.17, 0.03], [0, 0.43, -0.925], { round: 0.012 }),
      bumper(0.3, 0.12, 0.93),
    ];
  },
  tram: () => {
    const half = (sign: 1 | -1): Part[] => {
      const points: SidePoint[] = [
        [0.05, 0.07],
        [0.78, 0.07],
        [0.85, 0.16],
        [0.84, 0.32],
        [0.7, 0.6],
        [0.05, 0.6],
      ];
      const screen: SidePoint[] = [
        [0.6, 0.31],
        [0.857, 0.31],
        [0.745, 0.54],
        [0.6, 0.54],
      ];
      const facing = (list: SidePoint[]) =>
        sign === 1 ? list : list.map(([z, y]): SidePoint => [-z, y]).reverse();
      return [
        side('body', 0.42, facing(points), { round: 0.055 }),
        side('glass', 0.35, facing(screen), { round: 0.014 }),
        ...windows(
          0.432,
          [
            [0.1, 0.24],
            [0.44, 0.62],
          ].map(([a, b]) => (sign === 1 ? [a, b] : [-b, -a])),
          [0.31, 0.51],
        ),
        block('white', [0.434, 0.42, 0.15], [0, 0.31, sign * 0.34], { round: 0.01 }),
        ...pair((x) => block('glass', [0.02, 0.3, 0.11], [x * 0.212, 0.35, sign * 0.34])),
        block('trim', [0.3, 0.1, 0.4], [0, 0.05, sign * 0.4]),
        ...lamps(sign === 1 ? 'lamp' : 'tail', [0.09, 0.05, 0.04], 0.13, 0.225, sign * 0.845),
      ];
    };
    return [
      ...half(1),
      ...half(-1),
      block('rubber', [0.36, 0.48, 0.14], [0, 0.33, 0]),
      block('white', [0.34, 0.06, 1.3], [0, 0.61, 0], { round: 0.028 }),
      block('white', [0.24, 0.07, 0.3], [0, 0.66, 0.38]),
      // The arm to the wire.
      limb('metal', 0.018, [0, 0.64, -0.36], [0, 0.76, -0.16]),
      limb('metal', 0.018, [0, 0.76, -0.16], [0, 0.89, -0.34]),
      limb('metal', 0.02, [-0.17, 0.89, -0.34], [0.17, 0.89, -0.34]),
    ];
  },
  ferry: () => {
    const outline: [number, number][] = [
      [0.27, -0.78],
      [0.31, -0.6],
      [0.31, 0.15],
      [0.27, 0.42],
      [0.17, 0.68],
      [0.02, 0.9],
    ];
    const deck = [...outline, ...mirrored(outline)];
    /** The hull is narrow at the water, and its bow leans forward and rises. */
    const hull = (surface: Surface, bottom: number, height: number, scale = 1): Part => {
      const points = deck.map(([x, z]): [number, number] => [x * scale, z * mix(1, scale, 0.4)]);
      const part = plate(surface, points, bottom, height, 0.02);
      bend(part.shape, ([x, y, z]) => {
        const up = share(y, 0, 0.3);
        const bow = share(z, 0, 0.9);
        return [x * mix(0.7, 1, up), y + 0.1 * bow * bow * up, z - 0.17 * bow * (1 - up)];
      });
      return part;
    };
    const tier = (size: Vec, y: number, z: number, spans: [number, number][]): Part[] => [
      block('white', size, [0, y, z], { round: 0.04 }),
      ...windows(size[0] + 0.012, spans, [y - 0.025, y + 0.045]),
    ];
    return [
      hull('bodyDark', 0, 0.12),
      hull('body', 0.09, 0.2),
      hull('white', 0.27, 0.045, 1.03),
      ...tier(
        [0.46, 0.17, 0.98],
        0.385,
        -0.2,
        [-0.62, -0.46, -0.3, -0.14, 0.02, 0.18].map((z) => [z, z + 0.1]),
      ),
      ...tier(
        [0.38, 0.15, 0.66],
        0.535,
        -0.16,
        [-0.42, -0.27, -0.12, 0.03].map((z) => [z, z + 0.1]),
      ),
      // The bridge.
      block('white', [0.34, 0.14, 0.24], [0, 0.67, 0.02], { round: 0.035, top: [0.94, 0.86] }),
      block('glass', [0.35, 0.065, 0.2], [0, 0.69, 0.04], { round: 0.02 }),
      block('body', [0.15, 0.24, 0.18], [0, 0.72, -0.3], {
        round: 0.05,
        top: [0.86, 0.86],
        shift: -0.04,
      }),
      block('trim', [0.136, 0.05, 0.16], [0, 0.85, -0.345], { round: 0.024 }),
      limb('metal', 0.014, [0, 0.72, -0.05], [0, 0.93, -0.07]),
      ...pair((sign) => limb('body', 0.035, [sign * 0.235, 0.5, -0.5], [sign * 0.235, 0.5, -0.3])),
    ];
  },
  flight: () => {
    const height = 0.32;
    const fuselage = turned('white', [
      [0.001, -0.88],
      [0.03, -0.86],
      [0.075, -0.68],
      [0.12, -0.42],
      [0.138, -0.2],
      [0.138, 0.44],
      [0.128, 0.58],
      [0.1, 0.7],
      [0.055, 0.785],
      [0.001, 0.815],
    ]);
    // The tail goes up, so that the belly is free when the plane takes off.
    bend(fuselage.shape, ([x, y, z]) => [x, y + height + 0.075 * share(z, -0.3, -0.88), z]);
    /** A swept wing that rises toward its tip. */
    const wing = (points: [number, number][], y: number, thickness: number, rise: number) =>
      [points, mirrored(points)].map((list) => {
        const part = plate('body', list, y, thickness);
        bend(part.shape, ([px, py, pz]) => [px, py + Math.abs(px) * rise, pz]);
        return part;
      });
    const engine = (x: number, z: number): Part[] =>
      (
        [
          [
            'body',
            [
              [0.03, -0.17],
              [0.05, -0.15],
              [0.066, 0],
              [0.066, 0.12],
              [0.05, 0.135],
            ],
          ],
          [
            'metal',
            [
              [0.05, 0.1],
              [0.069, 0.11],
              [0.066, 0.145],
              [0.052, 0.145],
              [0.05, 0.1],
            ],
          ],
          [
            'rubber',
            [
              [0.053, 0.1],
              [0.053, 0.13],
              [0.001, 0.13],
            ],
          ],
        ] satisfies [Surface, [number, number][]][]
      ).map(([surface, points]) => {
        const part = turned(surface, points, 14);
        part.shape.translate(x, height - 0.115, z);
        return part;
      });
    return [
      fuselage,
      ...wing(
        [
          [0.05, 0.27],
          [0.84, -0.27],
          [0.84, -0.39],
          [0.32, -0.17],
          [0.05, -0.15],
        ],
        height - 0.075,
        0.034,
        0.09,
      ),
      ...wing(
        [
          [0.02, -0.63],
          [0.32, -0.82],
          [0.32, -0.9],
          [0.02, -0.82],
        ],
        height + 0.07,
        0.026,
        0.06,
      ),
      // The tips of the wings turn up.
      ...pair((sign) => {
        const part = side(
          'body',
          0.024,
          [
            [-0.39, 0.31],
            [-0.27, 0.31],
            [-0.36, 0.43],
            [-0.42, 0.43],
          ],
          { round: 0.008 },
        );
        part.shape.translate(sign * 0.835, 0, 0);
        return part;
      }),
      side(
        'body',
        0.04,
        [
          [-0.87, height + 0.09],
          [-0.52, height + 0.09],
          [-0.78, height + 0.4],
          [-0.92, height + 0.4],
        ],
        { round: 0.014 },
      ),
      ...engine(0.32, 0.1),
      ...engine(-0.32, 0.1),
      block('glass', [0.19, 0.075, 0.13], [0, height + 0.078, 0.655], {
        round: 0.024,
        top: [0.62, 0.4],
        shift: -0.045,
      }),
      // One line of windows.
      ...[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3, 0.42].map((z) =>
        block('glass', [0.279, 0.034, 0.055], [0, height + 0.025, z], { round: 0.012 }),
      ),
    ];
  },
  // Nobody knows what it was, so it is only an arrow that shows the way.
  other: () => [
    plate(
      'body',
      [
        [0, 0.62],
        [0.46, -0.48],
        [0, -0.25],
        [-0.46, -0.48],
      ],
      0.1,
      0.2,
      0.07,
    ),
  ],
};

export type VehicleModel = {
  shape: BufferGeometry;
  /** The ground under the model, for its shadow: half the width and half the length. */
  footprint: [number, number];
};

/** The cosine of the angle from which two faces keep a sharp edge between them. */
const CREASE = Math.cos(0.66);

/**
 * Smooth normals for three separate corners per face. A large face counts more than a small one, so
 * that a round edge does not put a shade on the flat side next to it.
 */
function addNormals(shape: BufferGeometry): BufferGeometry {
  const { array, count } = shape.attributes.position;
  const faces: Vector3[] = [];
  const around = new Map<string, Vector3[]>();
  const keys: string[] = [];
  const corner = (i: number) => new Vector3().fromArray(array, i * 3);
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
    // Its length is twice the area.
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    faces.push(face);
    for (const point of [a, b, c]) {
      const key = point
        .toArray()
        .map((value) => Math.round(value * 1e4))
        .join();
      keys.push(key);
      const list = around.get(key);
      if (list) list.push(face);
      else around.set(key, [face]);
    }
  }
  const normals = new Float32Array(count * 3);
  const sum = new Vector3();
  for (let i = 0; i < count; i++) {
    const own = faces[Math.floor(i / 3)];
    sum.set(0, 0, 0);
    for (const face of around.get(keys[i])!)
      if (face.dot(own) >= CREASE * face.length() * own.length()) sum.add(face);
    sum.normalize().toArray(normals, i * 3);
  }
  return shape.setAttribute('normal', new BufferAttribute(normals, 3));
}

function build(mode: TransportMode): VehicleModel {
  const parts = MODELS[mode]().map(({ surface, shape }) => {
    const own = shape.index ? shape.toNonIndexed() : shape;
    own.deleteAttribute('uv');
    own.clearGroups();
    const smooth = addNormals(own);
    const { color, finish } = SURFACES[surface];
    const tint =
      typeof color === 'number'
        ? new Color(MODE_COLORS[mode]).multiplyScalar(color)
        : new Color(color);
    const { count } = smooth.attributes.position;
    const [tints, finishes] = [new Float32Array(count * 3), new Float32Array(count * 3)];
    for (let i = 0; i < count; i++) {
      tint.toArray(tints, i * 3);
      finishes.set(finish, i * 3);
    }
    smooth.setAttribute('tint', new BufferAttribute(tints, 3));
    smooth.setAttribute('finish', new BufferAttribute(finishes, 3));
    return smooth;
  });
  const shape = mergeGeometries(parts);
  shape.computeBoundingSphere();
  shape.computeBoundingBox();
  // Radius 1, so that one number sets the size of every model on the screen.
  const scale = 1 / shape.boundingSphere!.radius;
  const { min, max } = shape.boundingBox!;
  shape.translate(0, 0, -(min.z + max.z) / 2).scale(scale, scale, scale);
  // Light gets lost close to the ground.
  const { position, tint } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const shade = mix(0.62, 1, share(position.getY(i), 0, 0.3));
    for (let axis = 0; axis < 3; axis++) tint.array[i * 3 + axis] *= shade;
  }
  return {
    shape,
    footprint: [((max.x - min.x) / 2) * scale, ((max.z - min.z) / 2) * scale],
  };
}

const models = new Map<TransportMode, VehicleModel>();

/** Each model is built once and stays for the life of the page. */
export function modelOf(mode: TransportMode): VehicleModel {
  const model = models.get(mode) ?? build(mode);
  models.set(mode, model);
  return model;
}
