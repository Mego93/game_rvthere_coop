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

// Leather poufs, inside and by the fire.
export const POUFS: readonly { x: number; z: number; colour: number }[] = [
  { x: -3.4, z: -6.2, colour: 0x8a4b26 }, { x: -2.9, z: -5.4, colour: 0xb06a32 }, { x: 3.2, z: -10.4, colour: 0x7d2f22 },
  { x: 4.1, z: -6.4, colour: 0x8a4b26 }, { x: -7.2, z: 5.4, colour: 0xb06a32 }, { x: -4.6, z: 5.6, colour: 0x7d2f22 },
];

// Lanterns hung from the roof and stood on the floor.
export const HANGING: readonly (readonly [number, number])[] = [[-2, -8], [2, -8], [-6, -6], [6, -9.6], [0, -11.4]];
export const STANDING: readonly (readonly [number, number])[] = [[-7.5, -3.5], [7.5, -3.5], [-7.5, -12.5], [7.5, -12.5], [-2.6, -3.5], [2.6, -3.5]];

// Umbrella acacias in the middle distance: place and height.
export const ACACIAS: readonly { x: number; z: number; height: number }[] = [
  { x: -31, z: -20, height: 5 }, { x: 33, z: 15, height: 4.5 }, { x: -34, z: 24, height: 6 }, { x: 30, z: -24, height: 5.5 }, { x: -2, z: -34, height: 5 }, { x: -27, z: 14, height: 4 },
];

// Palms and rocks outside the fence, so the clearing has a horizon.
export const OUTSIDE: readonly { key: string; x: number; z: number; size: number }[] = [
  { key: 'decor.palm.young', x: -25, z: -10, size: 9 },
  { key: 'decor.palm.young', x: -24, z: 6, size: 7 },
  { key: 'decor.palm.young', x: 26, z: -6, size: 9 },
  { key: 'decor.palm.young', x: 25, z: 9, size: 7 },
  { key: 'decor.palm.young', x: -8, z: -21, size: 5.5 },
  { key: 'decor.palm.young', x: 12, z: -22, size: 7 },
  { key: 'decor.rock.boulderA', x: -22, z: 20, size: 4 },
  { key: 'decor.rock.boulderB', x: 20, z: 21, size: 4.5 },
  { key: 'decor.rock.groupA', x: 11, z: 31, size: 3.5 },
  { key: 'decor.cactus.tall', x: -26, z: -2, size: 2.8 },
  { key: 'decor.cactus.pear', x: 23, z: 1, size: 1.2 },
];
