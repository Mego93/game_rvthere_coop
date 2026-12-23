// The camp's solid things, placed by hand: each is one box in the course, and the client draws each to its box.

export type CampKind =
  | 'small-tent' | 'shade-post' | 'fire-pit' | 'log' | 'well' | 'jar' | 'jar-vase' | 'sacks' | 'firewood' | 'handcart' | 'cart-shaft' | 'camel' | 'camel-neck'
  | 'lantern-post' | 'floor-lantern' | 'side-table' | 'low-table' | 'chest' | 'tent-pole' | 'pouf';

export interface CampSolid {
  kind: CampKind;
  x: number;
  z: number;
  // The turn about +y, three's way; w lies along the item's own x, d along its z.
  yaw: number;
  w: number;
  h: number;
  d: number;
  // How far its underside is above the floor: a camel's neck.
  lift?: number;
}

const solid = (kind: CampKind, x: number, z: number, w: number, h: number, d: number, yaw = 0): CampSolid => ({ kind, x, z, yaw, w, h, d });

const QUARTER = Math.PI / 2;
const post = (x: number, z: number) => solid('shade-post', x, z, 0.2, 2.4, 0.2);
const lantern = (x: number, z: number) => solid('lantern-post', x, z, 0.3, 0.9, 0.3);
// A point of an item's own frame, where the item stands at (x, z) turned by yaw.
const at = (x: number, z: number, yaw: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];

// A model with a thin part takes a box for its body and another for the part, so that no empty air is solid. (x, z) is the model's middle.
const camel = (x: number, z: number, yaw: number): CampSolid[] => [
  solid('camel', ...at(x, z, yaw, -0.475, 0), 1.95, 2.3, 0.9, yaw),
  { ...solid('camel-neck', ...at(x, z, yaw, 0.975, 0), 0.95, 0.99, 0.36, yaw), lift: 1.35 },
];
const handcart = (x: number, z: number, yaw: number): CampSolid[] => [
  solid('handcart', ...at(x, z, yaw, 0, 0.365), 1.05, 1.05, 1.47, yaw),
  ...[-0.26, 0.26].map((lx) => solid('cart-shaft', ...at(x, z, yaw, lx, -0.735), 0.18, 0.65, 0.73, yaw)),
];

// The open shade's middle and half sizes: a post stands at each corner.
export const SHADE = { x: 9.2, z: 3.6, halfX: 1.8, halfZ: 1.4, height: 2.4 };

export const CAMP_SOLIDS: readonly CampSolid[] = [
  solid('small-tent', -10.9, -9.4, 3, 1.55, 2.5, QUARTER),
  solid('small-tent', 10.9, -9.4, 3, 1.55, 2.5, -QUARTER),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => post(SHADE.x + x * SHADE.halfX, SHADE.z + z * SHADE.halfZ))),
  solid('fire-pit', -6, 3.8, 1.5, 0.28, 1.45),
  solid('log', -6, 5.9, 1.9, 0.4, 0.45),
  solid('log', -8.1, 3.8, 1.9, 0.4, 0.45, QUARTER),
  solid('log', -3.9, 3.8, 1.9, 0.4, 0.45, QUARTER),
  // Water by the kitchen side of the camp, the wood for the fire beside it.
  solid('well', -11, 0.4, 1.35, 2.4, 1.5),
  solid('firewood', -10.4, 5.4, 1.1, 0.75, 1.1),
  // Stores against the great tent's front, clear of its door.
  solid('jar', -6.7, -2.4, 0.55, 0.92, 0.55),
  solid('jar-vase', -6.05, -2.45, 0.4, 0.85, 0.4),
  solid('jar', -5.35, -2.4, 0.45, 0.75, 0.45),
  solid('jar-vase', -4.8, -2.45, 0.32, 0.68, 0.32),
  solid('sacks', 5.2, -2.4, 1.5, 0.6, 0.45),
  ...handcart(6.8, -1, 1.2),
  ...camel(-10.6, 9.4, 0.5),
  ...camel(10.6, 10.8, -2.5),
  ...camel(10.9, -3.4, 2.1),
  ...[4.6, 1.6, -1.4].flatMap((z) => [lantern(-1.8, z), lantern(1.8, z)]),
  // Inside, along the back and the sides.
  solid('side-table', -6.5, -11.9, 1.3, 0.5, 0.8),
  solid('side-table', 6.5, -11.9, 1.3, 0.5, 0.8),
  solid('chest', 7.3, -5.2, 0.7, 0.6, 1.3),
  // The great tent's poles, and the lanterns stood on its floor.
  solid('tent-pole', -4.2, -8, 0.2, 3, 0.2),
  solid('tent-pole', 4.2, -8, 0.2, 3, 0.2),
  ...[[-7.5, -3.5], [7.5, -3.5], [-7.5, -12.5], [7.5, -12.5], [-2.6, -3.5], [2.6, -3.5]].map(([x, z]) => solid('floor-lantern', x!, z!, 0.45, 0.5, 0.45)),
  // Leather poufs, inside and by the fire: low enough to step onto.
  ...[[-3.4, -6.2], [-2.9, -5.4], [3.2, -10.4], [4.1, -6.4], [-7.5, 5.4], [-4.5, 5.6]].map(([x, z]) => solid('pouf', x!, z!, 0.66, 0.3, 0.66)),
  solid('low-table', SHADE.x, SHADE.z, 0.8, 0.3, 0.55),
];
