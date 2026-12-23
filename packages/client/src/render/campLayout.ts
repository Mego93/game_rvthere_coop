// The desert camp's dressing, in the course's frame (x east, z south). The shared course owns every collision box: a 40 x 30 m clearing with a tent in the north (x -8 to 8, z -13 to -3, its door in the south wall) and the low table at (0, -8).

export const CAMP = {
  half: { x: 20, z: 15 },
  tent: { x0: -8, x1: 8, z0: -13, z1: -3 },
  door: { x0: -2, x1: 2 },
  // The tent floor's top, and the walls' height.
  floor: 0.05,
  wall: 3,
};

export const TABLE = { x: 0, z: -8, diameter: 1.7, height: 0.5 };
// The rug under the table, and the cushions round it.
export const RUG = { x: 0, z: -8, width: 6.4, depth: 6.4 };
export const CUSHION = { size: 0.85, thick: 0.14, radius: 1.75, count: 6 };

export interface Cushion {
  x: number;
  z: number;
  // The turn about y that points a cushion's front at the table (the front is -z in the file's frame).
  yaw: number;
}

export function cushions(): Cushion[] {
  return Array.from({ length: CUSHION.count }, (_, i) => {
    const angle = (i / CUSHION.count) * Math.PI * 2 + Math.PI / CUSHION.count;
    const x = TABLE.x + Math.sin(angle) * CUSHION.radius;
    const z = TABLE.z + Math.cos(angle) * CUSHION.radius;
    return { x, z, yaw: Math.atan2(TABLE.x - x, TABLE.z - z) + Math.PI };
  });
}

// The great tent's two poles and the posts beside its door.
export const TENT_POLES: readonly { x: number; z: number; height: number }[] = [{ x: -4.2, z: -8, height: 4.9 }, { x: 4.2, z: -8, height: 4.9 }];
export const DOOR_POSTS: readonly number[] = [CAMP.door.x0 - 0.12, CAMP.door.x1 + 0.12];

// Rugs laid over each other on the tent's floor, the last on top: middle, size, turn and which of the two weaves.
export const RUGS: readonly { x: number; z: number; w: number; d: number; yaw: number; weave: 'A' | 'B' }[] = [
  { x: -4.6, z: -9.6, w: 3, d: 4.8, yaw: 1.7, weave: 'B' },
  { x: 4.7, z: -9.2, w: 3, d: 4.8, yaw: -1.65, weave: 'B' },
  { x: -5.2, z: -5.6, w: 2.4, d: 3.8, yaw: 1.4, weave: 'A' },
  { x: 5, z: -5.4, w: 2.3, d: 3.6, yaw: 1.8, weave: 'A' },
  { x: 0, z: -4.5, w: 1.6, d: 2.6, yaw: 1.58, weave: 'B' },
  { x: RUG.x, z: RUG.z, w: 4.6, d: RUG.depth, yaw: 0, weave: 'A' },
];

// Patterned pillows along the walls, for leaning on: middle and turn.
export const PILLOWS: readonly { x: number; z: number; yaw: number }[] = [
  ...[-4.6, -3.4, -1.9, -0.7, 0.7, 1.9, 3.4, 4.6].map((x) => ({ x, z: -12.45, yaw: 0 })),
  ...[-10.6, -9.4, -7.6, -6.4].flatMap((z) => [{ x: -7.45, z, yaw: Math.PI / 2 }, { x: 7.45, z: z - 0.5, yaw: -Math.PI / 2 }]),
];

// Lanterns hung from the roof.
export const HANGING: readonly (readonly [number, number])[] = [[-2, -8], [2, -8], [-6, -6], [6, -9.6], [0, -11.4]];

export type RugKind = 'kilim' | 'ochre' | 'stars' | 'runner' | 'paving';
export interface Rug {
  kind: RugKind;
  x: number;
  z: number;
  w: number;
  d: number;
  yaw: number;
}
const rug = (kind: RugKind, x: number, z: number, w: number, d: number, yaw = 0): Rug => ({ kind, x, z, w, d, yaw });

// What covers the terrace's gravel, the last on top: patches of block paving first, then rugs laid over one another.
export const FLOOR_PIECES: readonly Rug[] = [
  rug('paving', 3.6, 4.2, 2.6, 5.2), rug('paving', 4, -0.9, 2.8, 3.4, 0.08), rug('paving', 7, 3.4, 2.2, 4.4, -0.05), rug('paving', -1.2, -1.2, 2.4, 2.4, 0.5), rug('paving', -9.8, 8, 2.4, 4.8, 0.3), rug('paving', 10, -3.6, 2.2, 3.5, 1.5),
  rug('stars', 0, 8.4, 4.6, 6.4, 0.06),
  rug('kilim', -4.6, 7.6, 2.8, 5.6, 0.5), rug('ochre', -3.2, 11.4, 2.6, 5.2, 1.65), rug('kilim', 3.6, 11, 2.6, 5.2, 1.4), rug('ochre', 5, 7.4, 2.4, 4.8, -0.35),
  rug('ochre', -4.4, 0.4, 2.8, 4.6, 1.7), rug('kilim', -8.4, 1.4, 2.4, 4.8, -0.2), rug('runner', -2.6, 2.6, 0.9, 4.6, 0.12),
  rug('kilim', 0.1, -0.9, 2.6, 3.6, -0.06), rug('runner', 2.4, 2.6, 0.9, 5.4, -0.1), rug('stars', 4.6, 1.6, 2.6, 3.4, 1.5),
  rug('ochre', -9.6, -1.2, 2.4, 4, 1.35), rug('kilim', 9.6, 4.4, 2.4, 3.8, 0), rug('runner', 6.6, -2.3, 0.9, 4, 1.5), rug('runner', -6.4, -1.9, 0.9, 4.4, 1.62),
  rug('kilim', -9, 10.4, 2.2, 4.4, 1.2), rug('ochre', 9.6, 9.4, 2.4, 4.6, -0.5), rug('stars', -6.6, 12.4, 3, 3.6, 0.25),
];
