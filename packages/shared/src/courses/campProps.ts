// The camp's solid things, placed by hand: each is one box in the course, and the client draws each to its box.

export type CampKind =
  | 'small-tent' | 'shade-post' | 'fire-pit' | 'log' | 'well' | 'jar' | 'jar-vase' | 'jars' | 'sacks' | 'firewood' | 'handcart' | 'camel'
  | 'lantern-post' | 'side-table' | 'chest';

export interface CampSolid {
  kind: CampKind;
  x: number;
  z: number;
  // The turn about +y, three's way; w lies along the item's own x, d along its z.
  yaw: number;
  w: number;
  h: number;
  d: number;
}

const solid = (kind: CampKind, x: number, z: number, w: number, h: number, d: number, yaw = 0): CampSolid => ({ kind, x, z, yaw, w, h, d });

const QUARTER = Math.PI / 2;
const post = (x: number, z: number) => solid('shade-post', x, z, 0.2, 2.4, 0.2);
const lantern = (x: number, z: number) => solid('lantern-post', x, z, 0.3, 0.9, 0.3);
const camel = (x: number, z: number, yaw: number) => solid('camel', x, z, 2.9, 2.34, 0.9, yaw);

// The open shade's middle and half sizes: a post stands at each corner.
export const SHADE = { x: 9.2, z: 3.6, halfX: 1.8, halfZ: 1.4, height: 2.4 };

export const CAMP_SOLIDS: readonly CampSolid[] = [
  solid('small-tent', -10.9, -9.4, 3, 1.55, 3, QUARTER),
  solid('small-tent', 10.9, -9.4, 3, 1.55, 3, -QUARTER),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => post(SHADE.x + x * SHADE.halfX, SHADE.z + z * SHADE.halfZ))),
  solid('fire-pit', -6, 3.8, 1.5, 0.28, 1.45),
  solid('log', -6, 5.9, 1.9, 0.4, 0.45),
  solid('log', -8.1, 3.8, 1.9, 0.4, 0.45, QUARTER),
  solid('log', -3.9, 3.8, 1.9, 0.4, 0.45, QUARTER),
  // Water by the kitchen side of the camp, the wood for the fire beside it.
  solid('well', -10.8, 0.4, 1.75, 2.4, 1.5),
  solid('firewood', -10.4, 5.4, 1.1, 0.75, 1.1),
  // Stores against the great tent's front, clear of its door.
  solid('jar', -6.7, -2.4, 0.55, 0.92, 0.55),
  solid('jar-vase', -6.05, -2.45, 0.4, 0.85, 0.4),
  solid('jars', -5, -2.4, 1.1, 0.4, 0.68),
  solid('sacks', 5.2, -2.4, 1.5, 0.6, 0.45),
  solid('handcart', 6.8, -1, 1.05, 1.05, 2.2, 1.2),
  camel(-10.6, 9.4, 0.5),
  camel(10.6, 10.8, -2.5),
  camel(10.9, -3.4, 2.1),
  ...[4.6, 1.6, -1.4].flatMap((z) => [lantern(-1.8, z), lantern(1.8, z)]),
  // Inside, along the back and the sides.
  solid('side-table', -6.5, -11.9, 1.3, 0.5, 0.8),
  solid('side-table', 6.5, -11.9, 1.3, 0.5, 0.8),
  solid('chest', 7.3, -5.2, 0.7, 0.6, 1.3),
];
