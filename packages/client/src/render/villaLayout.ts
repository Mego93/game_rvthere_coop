import { VILLA_COURT_RECT, VILLA_DOORS, VILLA_DOOR_HEIGHT, VILLA_FLOOR, VILLA_GYM_RECT, VILLA_HOUSE_RECT, VILLA_POOL_RECT, VILLA_SOLIDS, VILLA_WALL_HALF, VILLA_WALL_HEIGHT, IDENTITY, vec3, type Box, type CharacterId, type VillaSolid } from '@lodgy/shared';
import type { FitSize } from './models';
import type { ModelKey } from './modelManifest';

// The villa's layout as the client dresses it (x east, z south); the shared course owns the collision boxes and the spots.
export const VILLA_POOL = VILLA_POOL_RECT;
export const VILLA_WATER_Y = -0.15;
export const VILLA_COURT = VILLA_COURT_RECT;
export const VILLA_GYM = VILLA_GYM_RECT;
export const VILLA_HOUSE = VILLA_HOUSE_RECT;
const FLOOR = VILLA_FLOOR.house;

export interface Placement {
  key: ModelKey;
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: FitSize;
}

export const COUCH_SEAT_X = (index: number): number => -17.5 + COUCH_SEAT_SPACING * index;

const at = (key: ModelKey, x: number, y: number, z: number, yaw: number, size: FitSize): Placement => ({ key, x, y, z, yaw, size });

// Two couches of three seats, behind the couch spots and facing the room.
export const COUCH_Z = -22.1;
export const COUCH_SEAT_SPACING = 2.4;
export const COUCH_WIDTH = 6.8;

// How each model is turned: the couch's backrest is on its +z side, a bed's head goes north, a deck chair looks west.
// The villa's own models face +z (south) as they come; these turn them where they must look.
const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const YAW: Partial<Record<ModelKey, (s: VillaSolid) => number>> = {
  // The couch's backrest is on its +z side.
  'villa.couch': () => NORTH,
  'villa.treadmill': () => NORTH,
  'villa.atm': () => NORTH,
  'villa.kiosk': () => NORTH,
  'villa.barStool': () => NORTH,
  'villa.dresser': (s) => (s.x < -27 ? EAST : WEST),
  'villa.longTable': () => EAST,
  // Armchairs face their coffee table; dining chairs face the long table.
  'villa.velvetChair': (s) => (s.w > 0.8 ? (s.x > 0 ? (s.z < -15 ? 0 : NORTH) : s.x < -17 ? EAST : WEST) : s.z < -10.2 ? 0 : NORTH),
  'villa.cornerSofa': () => NORTH,
  'villa.tvUnit': () => NORTH,
  'villa.wardrobe': () => NORTH,
  'villa.officeChair': () => NORTH,
  'villa.barbecue': () => NORTH,
  'villa.deckChair': () => WEST,
  'villa.weightRack': () => NORTH,
};

// Every model that stands for a solid thing fills that thing's box.
const solids: Placement[] = VILLA_SOLIDS.filter((s) => /^(villa|airport)\./.test(s.key)).map((s) => {
  const model = s.drawn ?? s;
  return at(s.key as ModelKey, model.x, s.floor, model.z, YAW[s.key as ModelKey]?.(s) ?? 0, { x: model.w, y: s.h, z: model.d });
});

// The desk the laptops stand on runs along the wing's north wall.
export const DESK_TOP = FLOOR + 0.75;
const laptop = (x: number, y: number, z: number, yaw: number) => at('villa.laptop', x, y, z, yaw, { x: 0.34, y: 0.23, z: 0.32 });
const laptops = Array.from({ length: 6 }, (_, i) => laptop(-2.5 + 1.8 * i, DESK_TOP, -23.05, 0));
// A few left open on the coffee tables.
const onTables = [[-16, -19.45, 0.5], [-14.2, -19.75, -2.7], [-8.6, -19.5, -0.4], [-7.1, -19.7, 2.8]].map(([x, z, yaw]) => laptop(x!, FLOOR + 0.42, z!, yaw!));

// Things that stand on the furniture, hang, lie flat or are mounted: nothing a walker runs into.
const soft = (key: ModelKey, x: number, y: number, z: number, yaw: number, height?: number) => at(key, x, y, z, yaw, height ? { y: height } : {});
// Small things a phone neither fetches nor draws, to stay inside its download budget.
export const PHONE_SKIPS: ReadonlySet<ModelKey> = new Set<ModelKey>(['villa.fruitBowl', 'villa.pans', 'villa.panRack', 'villa.bread', 'villa.cushionTeal', 'villa.cushionRed']);
const BEDS = Array.from({ length: 6 }, (_, i) => -2.5 + 1.8 * i);
const dressing: Placement[] = [
    ...BEDS.map((x) => soft('villa.monitor', x, DESK_TOP, -23.5, 0, 0.4)),
  // Cushions along the couches and the corner sofa.
  ...[-17.9, -16.4, -13.6, -12.1].map((x, i) => soft(i % 2 ? 'villa.cushionRed' : 'villa.cushionTeal', x, FLOOR + 0.5, -22.2, 0.3 - i * 0.2, 0.3)),
  ...[-10.8, -9.3, -6.4, -4.9].map((x, i) => soft(i % 2 ? 'villa.cushionTeal' : 'villa.cushionRed', x, FLOOR + 0.5, -22.2, i * 0.2 - 0.3, 0.3)),
  soft('villa.cushionRed', -18.3, FLOOR + 0.52, -2.9, 0.5, 0.3),
  soft('villa.cushionTeal', -16.6, FLOOR + 0.52, -2.8, -0.3, 0.3),
  soft('villa.bread', -27.8, FLOOR + 1.0, -14.4, 0.4, 0.14),
  soft('villa.fruitBowl', -26.4, FLOOR + 1.0, -14.6, 0, 0.16),
  soft('villa.fruitBowl', -28, FLOOR + 0.78, -7.2, 0, 0.14),
  soft('villa.bread', -30.2, FLOOR + 0.92, -23.4, 2, 0.14),
  soft('villa.pans', -25.4, FLOOR + 0.92, -23.45, 0.3, 0.14),
  soft('villa.hood', -27, 1.7, -23.55, 0, 1.3),
  at('villa.panRack', -33.62, 1.9, -19.2, WEST, { x: 0.31, y: 0.31, z: 2.6 }),
  // Gym mats, the panels on the roof.
  soft('villa.yogaMat', 22.6, VILLA_FLOOR.gym, 17.6, 0.15, 0.3),
  soft('villa.yogaMat', 24.2, VILLA_FLOOR.gym, 17.8, -0.1, 0.3),
  ...[[-30, -18], [-28, -18], [-26, -18], [-30, -15], [-28, -15], [-26, -15]].map(([x, z]) => soft('villa.solarPanel', x!, VILLA_WALL_HEIGHT + 0.14, z!, 0, 0.75)),
];

export const PLACEMENTS: readonly Placement[] = [
  ...solids,
  ...dressing,
  ...laptops,
  // The pickleball court on its box.
];
export const TABLE_LAPTOPS: readonly Placement[] = onTables;

// Where each friend sits on the couch while nobody plays him: the seat with his index in the cast.
export const seatFor = (id: CharacterId, cast: readonly CharacterId[]): { x: number; y: number; z: number } => ({ x: COUCH_SEAT_X(Math.max(0, cast.indexOf(id))), y: FLOOR, z: COUCH_Z + 0.4 });

// Olive and shade trees and palms, all on the lawn outside the paths and the buildings; each follows the ground under it.
export const OLIVES: readonly { x: number; z: number; size: number }[] = [
  { x: -36, z: -12, size: 4 }, { x: -36, z: 4, size: 4.5 }, { x: -36, z: 22, size: 4 }, { x: -24, z: 17, size: 3.8 }, { x: -12, z: 22, size: 4 },
  { x: -30, z: 26, size: 4.5 }, { x: -27, z: 22, size: 3 }, { x: 36, z: -12, size: 4 }, { x: 30, z: 3, size: 3.6 }, { x: 15, z: 24, size: 4 }, { x: 14, z: -27, size: 4 }, { x: -20, z: -27, size: 4 },
];
export const SHADE_TREES: readonly { x: number; z: number; size: number }[] = [{ x: -18, z: 24, size: 6 }, { x: 37, z: 8, size: 6 }, { x: 34, z: 27, size: 5 }];
export const PALMS: readonly { key: ModelKey; x: number; z: number }[] = [
  { key: 'decor.palm.tall', x: -38, z: -28 }, { key: 'decor.palm.young', x: 38, z: -28 }, { key: 'decor.palm.pair', x: 38, z: 26 }, { key: 'decor.palm.slim', x: -38, z: 28 },
  { key: 'decor.palm.tall', x: 11, z: -3 }, { key: 'decor.palm.pair', x: 25, z: 8 }, { key: 'decor.palm.young', x: 25, z: -3 }, { key: 'decor.palm.young', x: 11, z: 11 },
  { key: 'decor.palm.slim', x: -11, z: 27 }, { key: 'decor.palm.tall', x: 11, z: 27 },
  // The feathery palms showing over the garden wall.
  { key: 'decor.palm.tall', x: 12.5, z: 9.6 }, { key: 'decor.palm.tall', x: 21.5, z: 8.6 },
];

// Soft plants by the walls and trees: nothing in the way of a walker is in this list.
const plant = (key: ModelKey, x: number, z: number, height: number) => ({ key, x, z, height });
export const SHRUBS: readonly { key: ModelKey; x: number; z: number; height: number }[] = [
  ...[[-39.3, -24], [-39.3, -16], [-39.3, 8], [-39.3, 26], [39.3, -22], [39.3, 12], [-33, 29.2], [-20, 29.2], [20, 29.2], [36, 29.2], [-28, -29], [3, -29], [28, -29], [-35, -3], [34.8, 21]].map(([x, z]) => plant('decor.bush.sage', x!, z!, 1)),
  ...[[-10, 29.3], [-11.2, 28.8], [10, 29.3], [11.4, 28.9], [-38.8, -8], [38.8, -6], [-34.8, 8.8], [33, 23]].map(([x, z]) => plant('decor.agave', x!, z!, 0.9)),
  ...[[-35.5, 18], [-34.6, 24], [-22, 25.5], [-9.6, 17], [12, 20], [35.5, -20], [-38, 12], [-6, 26], [-31, 11]].map(([x, z]) => plant('decor.grass.poppy', x!, z!, 0.55)),
];

// The neighbours' houses beyond the walls.
export const NEIGHBOURS: readonly { key: ModelKey; x: number; z: number; yaw: number }[] = [
  { key: 'decor.house.ochreA', x: -52, z: -12, yaw: Math.PI / 2 }, { key: 'decor.house.ochreB', x: -53, z: 14, yaw: Math.PI / 2 },
  { key: 'decor.house.ochreB', x: 53, z: -18, yaw: -Math.PI / 2 }, { key: 'decor.house.ochreA', x: 52, z: 10, yaw: -Math.PI / 2 }, { key: 'decor.house.ochreD', x: 55, z: 34, yaw: -Math.PI / 2 },
  { key: 'decor.house.ochreD', x: -22, z: -43, yaw: 0 }, { key: 'decor.house.ochreA', x: 6, z: -45, yaw: 0 }, { key: 'decor.house.ochreB', x: 30, z: -42, yaw: 0 },
  { key: 'decor.house.ochreB', x: -18, z: 52, yaw: Math.PI }, { key: 'decor.house.ochreA', x: 16, z: 53, yaw: Math.PI }, { key: 'decor.house.ochreD', x: -46, z: 46, yaw: Math.PI / 2 },
];
export const OUTSIDE_PALMS: readonly { key: ModelKey; x: number; z: number }[] = [
  { key: 'decor.palm.tall', x: -45, z: -34 }, { key: 'decor.palm.slim', x: -44, z: 2 }, { key: 'decor.palm.pair', x: 45, z: -30 }, { key: 'decor.palm.tall', x: 45, z: -4 },
  { key: 'decor.palm.slim', x: 44, z: 24 }, { key: 'decor.palm.tall', x: -8, z: -36 }, { key: 'decor.palm.pair', x: 19, z: -35 }, { key: 'decor.palm.tall', x: -30, z: 45 }, { key: 'decor.palm.slim', x: 28, z: 44 },
  { key: 'decor.palm.pair', x: -68, z: -40 }, { key: 'decor.palm.tall', x: -74, z: 22 }, { key: 'decor.palm.slim', x: -66, z: 58 }, { key: 'decor.palm.tall', x: 70, z: -52 },
  { key: 'decor.palm.pair', x: 66, z: 30 }, { key: 'decor.palm.slim', x: 76, z: -6 }, { key: 'decor.palm.tall', x: -34, z: -66 }, { key: 'decor.palm.pair', x: 42, z: 68 },
];

// What the third-person camera stops at besides the walls and the ground: the two roofs and the wall over each doorway.
const solidBox = (x: number, y: number, z: number, hx: number, hy: number, hz: number): Box => ({ center: vec3(x, y, z), halfExtents: vec3(hx, hy, hz), rot: IDENTITY });
export const VILLA_CAMERA_BOXES: readonly Box[] = [
  ...[VILLA_HOUSE, VILLA_GYM].map((r) => solidBox((r.x0 + r.x1) / 2, VILLA_WALL_HEIGHT + 0.15, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2 + VILLA_WALL_HALF, 0.15, (r.z1 - r.z0) / 2 + VILLA_WALL_HALF)),
  ...VILLA_DOORS.map((d) => {
    const hy = (VILLA_WALL_HEIGHT - VILLA_DOOR_HEIGHT) / 2;
    return solidBox(d.along === 'x' ? d.centre : d.at, VILLA_DOOR_HEIGHT + hy, d.along === 'x' ? d.at : d.centre, d.along === 'x' ? d.width / 2 : VILLA_WALL_HALF, hy, d.along === 'x' ? VILLA_WALL_HALF : d.width / 2);
  }),
];
