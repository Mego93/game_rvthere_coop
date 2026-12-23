import { deepFreeze } from '../math';

export type GolfSolidKind = 'sofa' | 'bar' | 'stool' | 'highTable' | 'lamp' | 'dispenser' | 'rack' | 'bag' | 'bench' | 'shelf' | 'column' | 'divider' | 'facade' | 'deck' | 'planter' | 'lampPost' | 'desk' | 'chair' | 'plant' | 'doorLeaf';

// Everything on the range a player can bump into: `w` by `h` by `d` in world axes, standing on `y`; `yaw` turns the drawn front from +z.
export interface GolfSolid {
  kind: GolfSolidKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
}

const at = (kind: GolfSolidKind, x: number, z: number, w: number, h: number, d: number, yaw = 0, y = 0): GolfSolid => ({ kind, x, y, z, w, h, d, yaw });

const QUARTER = Math.PI / 2;
// The building: its upper floor, the bay's half-width and the back wall with the door from the car park.
export const GOLF_BUILDING = deepFreeze({ deck: 3.4, slab: 0.3, roof: 6.6, bayHalf: 9, halfX: 20, back: 17, door: 3.2, lounge: 11.5, stallFront: -1 });
// The rail along the bay's open front: its z, and its height as drawn.
export const GOLF_RAIL = deepFreeze({ z: -3, height: 1.1 });

const { deck, slab, bayHalf, halfX, back, door, lounge, stallFront } = GOLF_BUILDING;
const sides = [-1, 1] as const;

export const GOLF_SOLIDS: readonly GolfSolid[] = deepFreeze([
  // The neighbouring bays are behind dividers from the rail to the back wall.
  ...sides.map((s) => at('divider', s * bayHalf, (back - 3) / 2, 0.2, 2.4, back + 3)),
  ...sides.map((s) => at('facade', (s * (halfX + door / 2)) / 2, back, halfX - door / 2, deck, 0.3)),
  ...sides.map((s) => at('deck', (s * (halfX + bayHalf)) / 2, (back + stallFront) / 2, halfX - bayHalf, slab, back - stallFront, 0, deck)),
  at('deck', 0, (back + lounge) / 2, bayHalf * 2, slab, back - lounge, 0, deck),
  ...sides.map((s) => at('column', s * 3.4, lounge + 0.3, 0.3, deck, 0.3)),
  // The tee side: dispenser, racks and a bag, all low and clear of the shot.
  at('dispenser', -3, 0.6, 0.7, 1.15, 0.6, QUARTER),
  at('rack', 3.5, 1.2, 1.3, 1.1, 0.5),
  at('rack', -8.5, 3.6, 0.5, 1.1, 1.6, QUARTER),
  at('bag', 2.7, 2.6, 0.4, 1.25, 0.4),
  at('rack', 8.5, 1.4, 0.5, 1.1, 1.6, -QUARTER),
  at('bag', -8.5, 1.2, 0.4, 1.25, 0.4),
  at('bag', 8.5, 3.2, 0.4, 1.25, 0.4),
  ...sides.map((s) => at('bench', s * 8.55, 9.2, 0.55, 0.9, 2.4, s * -QUARTER)),
  at('highTable', 6.8, 4.5, 1.2, 1.3, 1.36),
  at('highTable', -6.6, 7.4, 1.2, 1.3, 1.36),
  // The lounge: sofas facing the screen, and the bar in the other corner.
  at('sofa', -5.6, 13.4, 2.36, 0.89, 0.88),
  at('sofa', -8.4, 15, 0.88, 0.89, 2.36, QUARTER),
  at('bar', 5.8, 14.2, 4, 1.02, 1.22, Math.PI),
  ...[4.3, 5.3, 6.3, 7.3].map((x) => at('stool', x, 13.15, 0.37, 1, 0.4)),
  at('shelf', 5.8, 16.6, 4.4, 2.6, 0.4, Math.PI),
  ...sides.map((s) => at('lamp', s * 8.45, 11.2, 0.34, 1.6, 0.59, QUARTER)),
  at('lamp', 8.45, 7.2, 0.34, 1.6, 0.59, QUARTER),
  // Reception, just inside the door and seen through the glass beside it.
  at('desk', -3.2, 15.3, 1.7, 1.05, 0.7),
  at('chair', -3.2, 16.2, 0.5, 0.95, 0.5),
  at('chair', -3.7, 14.2, 0.5, 0.95, 0.5, Math.PI),
  at('plant', -4.4, 16.4, 0.5, 1.4, 0.5),
  // The frameless glass doors, standing open inward.
  ...sides.map((s) => at('doorLeaf', s * (door / 2 - 0.03), back - 0.82, 0.06, 2.45, 1.3)),
  // The car park; the planters by the door stand on the walkway, clear of the glass.
  ...sides.map((s) => at('planter', s * 13, 18, 3, 0.6, 0.8, 0, 0.16)),
  ...sides.map((s) => at('planter', s * 14, 28.9, 6, 0.6, 0.8)),
  ...sides.map((s) => at('lampPost', s * 9, 23.5, 0.3, 5, 0.3)),
]);
