import type { Box } from '../course';
import { IDENTITY, deepFreeze, vec3 } from '../math';

// Everything solid at the villa besides its ground, in one place: the walls, the doors, and each piece of furniture or planting with the key of what the client draws on it.
// x east, z south; `w` and `d` are the footprint along x and z, `h` the height above `floor`.
export interface VillaSolid {
  key: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floor: number;
  // Where the model stands and how wide, when this box is only a part of it.
  drawn?: { x: number; z: number; w: number; d: number };
}

export const VILLA_FLOOR = { lawn: 0, house: 0.05, terrace: 0.1, court: 0.02, gym: 0.05 } as const;
export const VILLA_HOUSE_RECT = { x0: -34, x1: 10, z0: -24, z1: -2 };
export const VILLA_GYM_RECT = { x0: 18, x1: 34, z0: 10, z1: 22 };
export const VILLA_POOL_RECT = { x0: 12, x1: 22, z0: 0, z1: 6, depth: 1 };
export const VILLA_COURT_RECT = { x0: 20, x1: 32, z0: -24, z1: -6 };
export const VILLA_GATE = { z: 30, halfWidth: 4 };
// How much of the gym's front, from its west end, the striped cloth closes.
export const VILLA_GYM_CLOTH = 4;
export const VILLA_GARDEN_WALL = { z: 8.85, thick: 0.3 };
export const VILLA_HALF_X = 40;
export const VILLA_NORTH = -30;
export const VILLA_SOUTH = 40;
export const VILLA_WALL_HEIGHT = 3;
export const VILLA_WALL_HALF = 0.15;
export const VILLA_DOOR_WIDTH = 3;
export const VILLA_DOOR_HEIGHT = 2.4;

export interface VillaDoor {
  // 'x' for a door in a wall running east-west, 'z' for one in a wall running north-south; `at` is the wall's line, `centre` the middle of the opening along it.
  along: 'x' | 'z';
  at: number;
  centre: number;
  width: number;
  // What stands in the opening: a sliding glass door open wide, one left half shut, or a plain doorway.
  leaf: 'open' | 'half' | 'none';
}

const door = (along: 'x' | 'z', at: number, centre: number, leaf: VillaDoor['leaf'], width: number = VILLA_DOOR_WIDTH): VillaDoor => ({ along, at, centre, width, leaf });
// The living room and its open kitchen are x -13 to -4, up to the wall at z -18; the other rooms of the west end open off it.
const LIVING_WALL_X = -13;
const HALL_WALL_X = -24;
const MIDDLE_WALL_Z = -13;
const STORE_WALL_Z = -18;
const WING_WALL_X = -4;

export const VILLA_DOORS: readonly VillaDoor[] = deepFreeze([
  door('x', VILLA_HOUSE_RECT.z1, -27.5, 'half'),
  door('x', VILLA_HOUSE_RECT.z1, -7.5, 'open', 4),
  door('x', VILLA_HOUSE_RECT.z1, 2.5, 'half'),
  door('z', VILLA_HOUSE_RECT.x1, -7.5, 'open'),
  door('z', LIVING_WALL_X, -10.2, 'none', 1.6),
  door('z', LIVING_WALL_X, -21, 'none', 1.6),
  door('z', HALL_WALL_X, -7.5, 'none', 1.6),
  door('z', HALL_WALL_X, -18.5, 'none', 1.6),
  door('x', MIDDLE_WALL_Z, -29, 'none', 1.6),
  door('x', MIDDLE_WALL_Z, -16.5, 'none', 1.6),
  door('z', WING_WALL_X, -7.5, 'none'),
  door('z', VILLA_GYM_RECT.x0, 15.5, 'none'),
]);

// Wall boxes along a line, leaving the gaps [from, to] open.
function wall(along: 'x' | 'z', at: number, from: number, to: number, gaps: readonly (readonly [number, number])[] = []): Box[] {
  const edges = [from, ...gaps.flatMap(([a, b]) => [a, b]), to];
  const boxes: Box[] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i]!;
    const b = edges[i + 1]!;
    if (b <= a) continue;
    const mid = (a + b) / 2;
    const half = (b - a) / 2;
    boxes.push({
      center: along === 'x' ? vec3(mid, VILLA_WALL_HEIGHT / 2, at) : vec3(at, VILLA_WALL_HEIGHT / 2, mid),
      halfExtents: along === 'x' ? vec3(half, VILLA_WALL_HEIGHT / 2, VILLA_WALL_HALF) : vec3(VILLA_WALL_HALF, VILLA_WALL_HEIGHT / 2, half),
      rot: IDENTITY,
    });
  }
  return boxes;
}

const gaps = (along: 'x' | 'z', at: number) => VILLA_DOORS.filter((d) => d.along === along && d.at === at).map((d) => [d.centre - d.width / 2, d.centre + d.width / 2] as const).sort((a, b) => a[0] - b[0]);
const holed = (along: 'x' | 'z', at: number, from: number, to: number) => wall(along, at, from, to, gaps(along, at));

const { x0: HX0, x1: HX1, z0: HZ0, z1: HZ1 } = VILLA_HOUSE_RECT;
const { x0: GX0, x1: GX1, z0: GZ0, z1: GZ1 } = VILLA_GYM_RECT;

export const VILLA_PERIMETER: readonly Box[] = deepFreeze([
  ...wall('x', VILLA_NORTH, -VILLA_HALF_X, VILLA_HALF_X),
  ...wall('x', VILLA_SOUTH, -VILLA_HALF_X, VILLA_HALF_X),
  ...wall('z', -VILLA_HALF_X, VILLA_NORTH, VILLA_SOUTH),
  ...wall('z', VILLA_HALF_X, VILLA_NORTH, VILLA_SOUTH),
  ...wall('x', VILLA_GATE.z, -VILLA_HALF_X, VILLA_HALF_X, [[-VILLA_GATE.halfWidth, VILLA_GATE.halfWidth]]),
]);

// The house (doors to the terrace from every zone, one to the east lawn, one between each pair of zones) and the gym pavilion.
export const VILLA_BUILDING_WALLS: readonly Box[] = deepFreeze([
  ...wall('x', HZ0, HX0, HX1),
  ...holed('x', HZ1, HX0, HX1),
  ...wall('z', HX0, HZ0, HZ1),
  ...holed('z', HX1, HZ0, HZ1),
  ...holed('z', LIVING_WALL_X, HZ0, HZ1),
  ...holed('z', HALL_WALL_X, HZ0, HZ1),
  ...holed('x', MIDDLE_WALL_Z, HX0, LIVING_WALL_X),
  ...wall('x', STORE_WALL_Z, LIVING_WALL_X, WING_WALL_X),
  ...holed('z', WING_WALL_X, HZ0, HZ1),
  // The gym's front is open to the pool but for the end where the striped cloth hangs.
  ...wall('x', GZ0, GX0, GX0 + VILLA_GYM_CLOTH),
  ...wall('x', GZ1, GX0, GX1),
  ...holed('z', GX0, GZ0, GZ1),
  ...wall('z', GX1, GZ0, GZ1),
]);

export const VILLA_WALLS: readonly Box[] = deepFreeze([...VILLA_PERIMETER, ...VILLA_BUILDING_WALLS]);

// A further box of one model ('part.'), and the model's own placement where its first box is only a part of it.
const drawn = (solid: VillaSolid, x: number, z: number, w: number, d: number): VillaSolid => ({ ...solid, drawn: { x, z, w, d } });
const at = (key: string, x: number, z: number, w: number, d: number, h: number, floor: number = VILLA_FLOOR.house): VillaSolid => ({ key, x, z, w, d, h, floor });
const row = (count: number, make: (i: number) => VillaSolid): VillaSolid[] => Array.from({ length: count }, (_, i) => make(i));
const { house: H, terrace: T, gym: G, court: C, lawn: L } = VILLA_FLOOR;

// The half-shut doors: one glass leaf fills the opening's west half, the other is slid behind it.
const paneDoors = VILLA_DOORS.filter((d) => d.leaf === 'half').map((d) => at('proc.glassLeaf', d.centre - d.width / 4, d.at, d.width / 2, 0.1, VILLA_DOOR_HEIGHT, T));

// The open kitchen, its long black table and the island just behind the sofa.
const kitchen: VillaSolid[] = [
  at('proc.counterNorth', -8.1, -17.52, 7.9, 0.65, 0.92),
  at('proc.tallUnit', -12.45, -17.5, 0.8, 0.7, 2.3),
  at('proc.counterEast', -4.47, -14.9, 0.65, 4.55, 0.92),
  at('proc.island', -8.5, -14.4, 2.8, 1.1, 1.0),
  at('proc.diningTable', -8.5, -11.4, 3.2, 0.95, 0.78),
  ...[-9.7, -8.9, -8.1, -7.3].flatMap((x) => [at('proc.wingChair', x, -10.52, 0.55, 0.55, 1.05), at('proc.wingChair', x, -12.35, 0.55, 0.55, 1.05)]),
];

const living: VillaSolid[] = [
  // The glass leaves of the door to the terrace, slid open to its two sides.
  at('proc.slidingPanel', -9.125, -2, 0.75, 0.1, 2.35),
  at('proc.slidingPanel', -5.875, -2, 0.75, 0.1, 2.35),
  // The U-shaped sofa, open toward the sliding door: its back, its two arms and the broad end of the east one.
  at('proc.sofa', -8.5, -9.2, 5.0, 1.0, 0.9),
  at('proc.sofa', -10.5, -7.3, 1.0, 2.8, 0.9),
  at('proc.sofa', -6.5, -7.3, 1.0, 2.8, 0.9),
  at('proc.sofa', -6.8, -5.35, 1.6, 1.1, 0.6),
  at('proc.coffeeTable', -8.5, -6.9, 0.9, 0.9, 0.42),
  at('proc.ironing', -11.7, -4.9, 1.2, 0.45, 0.95),
  at('proc.console', -12.55, -6.2, 0.55, 1.6, 0.8),
  at('proc.stems', -12.5, -8.6, 0.5, 0.5, 1.2),
  at('proc.partySpeaker', -4.75, -4.8, 0.55, 0.5, 1.1),
  at('proc.board', -12, -2.45, 1.8, 0.35, 1.9),
  at('villa.monstera', -4.6, -2.9, 0.8, 0.8, 1.35),
  at('villa.monstera', -10.3, -2.8, 0.8, 0.8, 1.35),
  at('villa.monstera', -4.6, -10.4, 0.8, 0.8, 1.35),
  at('villa.monstera', -12.4, -12.5, 0.8, 0.8, 1.35),
];

// The games room: the television with poufs before it, and the table football.
const games: VillaSolid[] = [
  at('villa.tvUnit', -20.5, -2.6, 2.2, 0.8, 1.7),
  at('proc.pouf', -21.5, -4.8, 0.75, 0.75, 0.42),
  at('proc.pouf', -19.5, -4.8, 0.75, 0.75, 0.42),
  at('proc.pouf', -20.5, -6.2, 0.75, 0.75, 0.42),
  at('proc.foosball', -16.8, -6.6, 1.5, 0.85, 0.92),
  drawn(at('villa.cornerSofa', -20.5, -8.6, 3.0, 1.2, 1.05), -20.5, -9.05, 3.0, 2.1),
  at('part.sofa', -19.55, -9.65, 1.1, 0.9, 1.05),
  at('proc.bookcase', -22, -12.6, 3.0, 0.4, 2.3),
  at('villa.velvetChair', -22.9, -6.2, 0.95, 0.95, 0.85),
  at('villa.velvetChair', -18.1, -6.0, 0.95, 0.95, 0.85),
  at('proc.console', -13.45, -5.4, 0.55, 2.0, 0.8),
  at('proc.console', -23.55, -10.9, 0.55, 2.0, 0.8),
  at('proc.pot', -13.6, -12.4, 0.6, 0.6, 0.7),
  at('proc.floorLamp', -23.3, -8.9, 0.45, 0.45, 1.65),
  at('villa.velvetChair', -15, -4.4, 0.95, 0.95, 0.85),
  at('villa.coffeeTable', -20.5, -4.6, 0.8, 0.8, 0.55),
  at('villa.monstera', -23.3, -2.8, 0.8, 0.8, 1.35),
  at('villa.monstera', -13.8, -2.8, 0.8, 0.8, 1.35),
];

// The library, the breakfast room with its dressers, the pantry and the store behind the kitchen.
const rooms: VillaSolid[] = [
  at('proc.bookcase', -21, -23.65, 3.4, 0.4, 2.3),
  at('proc.bookcase', -16.5, -23.65, 3.4, 0.4, 2.3),
  drawn(at('villa.cornerSofa', -21.5, -13.9, 3.0, 1.2, 1.05), -21.5, -14.35, 3.0, 2.1),
  at('part.sofa', -20.55, -14.95, 1.1, 0.9, 1.05),
  at('villa.velvetChair', -20, -18.8, 0.95, 0.95, 0.85),
  at('villa.coffeeTable', -18.3, -18.8, 1.1, 1.1, 0.55),
  at('villa.velvetChair', -16.6, -18.8, 0.95, 0.95, 0.85),
  at('proc.floorLamp', -23, -15, 0.45, 0.45, 1.65),
  at('villa.cafeTable', -30.5, -7.8, 2.0, 1.75, 1.0),
  drawn(at('villa.dresser', -33.5, -11.3, 0.68, 1.2, 2.1), -33.5, -10.5, 0.68, 2.8),
  at('part.dresser', -33.5, -9.7, 0.68, 1.2, 2.1),
  at('villa.monstera', -24.7, -2.9, 0.8, 0.8, 1.35),
  at('villa.cafeTable', -29.4, -4.6, 2.0, 1.75, 1.0),
  at('proc.bookcase', -31.8, -12.6, 3.0, 0.4, 2.3),
  at('proc.console', -24.45, -10.6, 0.55, 2.2, 0.8),
  at('proc.crates', -24.43, -23.21, 0.55, 0.42, 0.93),
  at('proc.luggage', -26.2, -14.0, 1.4, 0.8, 0.75),
  at('proc.bookcase', -33.65, -22, 0.4, 3.0, 2.3),
  at('proc.ironing', -28, -21, 1.2, 0.45, 0.95),
  at('proc.bookcase', -13.4, -18, 0.4, 3.0, 2.3),
  at('villa.velvetChair', -22.6, -18.8, 0.95, 0.95, 0.85),
  at('villa.velvetChair', -19.4, -20.8, 0.95, 0.95, 0.85),
  at('villa.velvetChair', -17.2, -20.8, 0.95, 0.95, 0.85),
  at('proc.console', -23.55, -21.6, 0.55, 2.0, 0.8),
  at('villa.monstera', -23.3, -23.3, 0.8, 0.8, 1.35),
  at('villa.monstera', -13.6, -13.6, 0.8, 0.8, 1.35),
  at('villa.velvetChair', -27.9, -10.6, 0.95, 0.95, 0.85),
  at('villa.coffeeTable', -26.7, -10.6, 0.8, 0.8, 0.55),
  at('villa.velvetChair', -25.5, -10.6, 0.95, 0.95, 0.85),
  at('proc.console', -33.55, -6.2, 0.55, 2.0, 0.8),
  at('proc.floorLamp', -24.6, -12.4, 0.45, 0.45, 1.65),
  at('villa.monstera', -33.3, -8.0, 0.8, 0.8, 1.35),
  at('villa.monstera', -13.7, -23.2, 0.8, 0.8, 1.35),
  at('proc.pot', -33.3, -3.0, 0.6, 0.6, 0.7),
  at('proc.bookcase', -33.65, -18.5, 0.4, 3.4, 2.3),
  at('proc.bookcase', -29, -23.65, 3.4, 0.4, 2.3),
  at('proc.luggage', -32.5, -14.2, 1.4, 0.8, 0.75),
  at('proc.crates', -24.43, -23.63, 0.55, 0.42, 0.93),
  at('proc.clothesRail', -24.7, -15.3, 0.6, 2.2, 1.75),
  at('proc.crates', -4.43, -18.36, 0.55, 0.42, 0.93),
  at('proc.crates', -4.98, -18.36, 0.55, 0.42, 0.93),
  at('proc.clothesRail', -4.6, -21.6, 0.6, 2.2, 1.75),
  at('villa.monstera', -12.3, -23.2, 0.8, 0.8, 1.35),
];

const BED_X = (i: number) => -2.5 + 1.8 * i;
const wing: VillaSolid[] = [
  at('proc.desk', 3, -23.25, 13.4, 1.1, 0.75),
  ...row(6, (i) => at('villa.officeChair', BED_X(i), -22.35, 0.55, 0.55, 1.0)),
  ...row(6, (i) => at('villa.bedMade', BED_X(i), -13.6, 1.25, 2.1, 0.95)),
  ...row(6, (i) => at('villa.bedsideTable', BED_X(i) + 0.9, -14.42, 0.45, 0.42, 0.55)),
  at('villa.wardrobe', -2.9, -2.45, 1.6, 0.6, 2.2),
  at('villa.wardrobe', -1.2, -2.45, 1.6, 0.6, 2.2),
  at('villa.wardrobe', 5.6, -2.45, 1.6, 0.6, 2.2),
  at('villa.wardrobe', 7.3, -2.45, 1.6, 0.6, 2.2),
  at('villa.suitcase', -2.0, -10.2, 0.72, 0.6, 0.63),
  at('villa.suitcase', 3.4, -9.6, 0.72, 0.6, 0.63),
  at('villa.suitcase', 7.6, -10.4, 0.72, 0.6, 0.63),
  // Luggage still to unpack and a corner to sit in by the east windows.
  at('proc.luggage', -3.3, -16.2, 0.8, 1.4, 0.75),
  at('villa.velvetChair', 8.6, -16.4, 0.95, 0.95, 0.85),
  at('villa.velvetChair', 8.6, -13.6, 0.95, 0.95, 0.85),
  at('villa.coffeeTable', 8.9, -15, 0.8, 0.8, 0.5),
  at('villa.monstera', 9.3, -23.0, 0.8, 0.8, 1.35),
  at('proc.floorLamp', 9.4, -12, 0.45, 0.45, 1.65),
  at('proc.pingPong', 3, -7.4, 2.74, 1.53, 0.92),
  // Screens and seats that part the big rooms into corners of their own.
  at('proc.divider', 0.1, -9.7, 2.6, 0.3, 1.4),
  at('proc.divider', 5.6, -9.7, 2.6, 0.3, 1.4),
  at('proc.pouf', 6.3, -3.9, 0.75, 0.75, 0.42),
  at('proc.pouf', 7.3, -4.7, 0.75, 0.75, 0.42),
  at('villa.monstera', 9.3, -9.9, 0.8, 0.8, 1.35),
  at('proc.bookcase', -3.65, -18.5, 0.4, 3.4, 2.3),
  at('proc.clothesRail', 9.45, -4.4, 0.6, 2.2, 1.75),
];

const terrace: VillaSolid[] = [
  at('proc.lounger', 2, 5, 1.9, 0.75, 0.8, T),
  at('proc.lounger', 4.5, 5, 1.9, 0.75, 0.8, T),
  at('proc.lounger', 9.4, -0.4, 1.9, 0.75, 0.8, T),
  // The row along the pool, a drum of a side table between each two.
  ...row(4, (i) => at('proc.lounger', 12.4 + 2.2 * i, -1.6, 0.75, 1.9, 0.8, L)),
  ...row(3, (i) => at('proc.drumTable', 13.5 + 2.2 * i, -1.6, 0.45, 0.45, 0.45, L)),
  at('proc.drumTable', 3.25, 5, 0.45, 0.45, 0.45, T),
  // The tall bar table by the living-room door, and the cloth-roofed gazebo beyond the pool.
  at('proc.barTable', 10.3, 2.1, 0.7, 1.4, 1.1, T),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => at('proc.gazeboPost', 22.6 + u! * 1.2, -2.8 + v! * 1.2, 0.14, 0.14, 2.4, L)),
  at('villa.deckChair', 24.6, 1.2, 1.3, 0.85, 1.15, L),
  at('villa.deckChair', 24.6, 3.4, 1.3, 0.85, 1.15, L),
  at('proc.parasol', 3.25, 3.4, 0.2, 0.2, 2.6, T),
  at('proc.parasol', 6.2, 6.4, 0.2, 0.2, 2.6, T),
  at('proc.parasol', 16.5, -2.8, 0.2, 0.2, 2.6, L),
  at('proc.parasol', 19.5, -2.8, 0.2, 0.2, 2.6, L),
  // The dining corner under the pergola, the barbecue, the pergola's posts and the shower.
  at('villa.cafeTable', -17, 2.8, 2.0, 1.75, 1.0, T),
  at('villa.cafeTable', -13.6, 2.8, 2.0, 1.75, 1.0, T),
  at('villa.barbecue', -21.2, 4.6, 1.15, 0.65, 1.15, T),
  ...[-21.6, -16, -10.4].map((x) => at('proc.pergolaPost', x, 5.8, 0.18, 0.18, 2.7, T)),
  // The garden wall south of the pool, its higher stretch of blue mosaic with the shower, and the fan palm beside it.
  at('proc.gardenWall', 13.5, VILLA_GARDEN_WALL.z, 6, VILLA_GARDEN_WALL.thick, 2.2, L),
  at('proc.blueWall', 18, VILLA_GARDEN_WALL.z, 3, VILLA_GARDEN_WALL.thick, 2.8, L),
  at('proc.shower', 18.4, 8.45, 0.2, 0.2, 2.2, L),
  at('proc.fanPalm', 15.7, 8.4, 0.45, 0.45, 2.8, L),
  // The blue corner: a low return wall on the gym's side and the round ice bath on the mosaic floor.
  at('proc.blueReturn', 19.65, 8, VILLA_GARDEN_WALL.thick, 1.4, 1.5, L),
  at('proc.plunge', 17.2, 7.9, 1, 1, 0.95, L),
  // The dining table under the gazebo, its wicker chairs and the striped screen behind.
  at('proc.gazeboTable', 22.6, -2.8, 1.4, 0.8, 0.75, L),
  ...[[-0.4, -0.7], [0.4, -0.7], [-0.4, 0.7], [0.4, 0.7]].map(([u, v]) => at('proc.wickerChair', 22.6 + u!, -2.8 + v!, 0.5, 0.5, 0.9, L)),
  at('proc.towelBasket', 24.4, -0.4, 0.6, 0.6, 0.6, L),
  at('proc.stripedCover', 22.6, -4.35, 2.2, 0.3, 1.5, L),
  at('proc.pot', -33.3, -1.3, 0.7, 0.7, 0.7, T),
  at('proc.pot', -23.8, -1.4, 0.7, 0.7, 0.7, T),
  at('proc.pot', -3.8, -1.4, 0.7, 0.7, 0.7, T),
  at('proc.pot', 6.2, -1.4, 0.7, 0.7, 0.7, T),
];

const court: VillaSolid[] = [
  at('proc.net', 26, -15, 10, 0.1, 0.92, C),
  ...[20.2, 23.2, 26.2, 29.2, 31.8].flatMap((x) => [at('proc.fencePost', x, -23.8, 0.12, 0.12, 2.2, C), at('proc.fencePost', x, -6.2, 0.12, 0.12, 2.2, C)]),
  at('proc.bench', 32.9, -15, 0.55, 2.2, 0.9, L),
];

const gym: VillaSolid[] = [
  ...row(3, (i) => at('villa.treadmill', 22.5 + 2.6 * i, 11.6, 0.8, 1.8, 1.25, G)),
  at('villa.weightRack', 22.6, 21.4, 1.5, 0.76, 1.14, G),
  at('villa.weightRack', 24.8, 21.4, 1.5, 0.76, 1.14, G),
  // The bench lies along z through the middle of its weight frame.
  drawn(at('villa.gymBench', 27.6, 18.525, 0.45, 1.1, 1.06, G), 27.6, 18.4, 1.6, 1.35),
  at('part.rack', 27.6, 18.08, 1.6, 0.4, 1.06, G),
  at('proc.gymBall', 20, 20.8, 0.64, 0.64, 0.64, G),
  at('proc.gymBall', 20.8, 21.3, 0.48, 0.48, 0.48, G),
  at('proc.squatRack', 31.6, 18.6, 1.5, 1.2, 2.2, G),
  at('proc.flatBench', 24.6, 15.4, 0.6, 1.5, 0.6, G),
  // The black speaker by the open front, and the front's slim roof posts.
  at('proc.speaker', 29.4, 10.5, 0.5, 0.45, 1.0, G),
  at('proc.gymPost', 28.8, VILLA_GYM_RECT.z0, 0.14, 0.14, 3, L),
  at('proc.gymPost', 33.9, VILLA_GYM_RECT.z0, 0.14, 0.14, 3, L),
];

const gate: VillaSolid[] = [
  // The iron leaves stand open against the inside of the wall, and the pillars hold them.
  at('proc.gateLeaf', -4.2, 27.9, 0.12, 3.6, 2.4, L),
  at('proc.gateLeaf', 4.2, 27.9, 0.12, 3.6, 2.4, L),
  at('proc.pillar', -4.3, 30, 0.6, 0.6, 3.3, L),
  at('proc.pillar', 4.3, 30, 0.6, 0.6, 3.3, L),
  at('villa.atm', -8, 35.5, 0.9, 0.8, 2.0, L),
  at('villa.kiosk', 8, 37, 3.4, 2.4, 2.5, L),
  at('proc.crates', 4.9, 37.4, 0.55, 0.42, 0.93, L),
  at('proc.crates', 5.3, 36.6, 0.55, 0.42, 0.93, L),
];

const garden: VillaSolid[] = [
  // Hedges along the paths to the gym and the court.
  at('airport.hedge', 6, 13.8, 4.6, 0.7, 0.9, L),
  at('airport.hedge', 13.5, 13.8, 4.6, 0.7, 0.9, L),
  at('airport.hedge', 14.5, -5.6, 4.6, 0.7, 0.9, L),
  at('airport.hedge', -20, 9.4, 5, 0.7, 0.9, L),
  at('airport.hedge', -10, 9.4, 5, 0.7, 0.9, L),
  ...[[-3.1, 6], [3.1, 6], [-3.1, 17], [3.1, 17.4]].map(([x, z]) => at('proc.pot', x!, z!, 0.7, 0.7, 0.75, L)),
];

// The trunks of the olives, the shade trees and the palms, as thick as they are at a walker's height; tall enough to stand on any mound.
const trunks: VillaSolid[] = [
  [-36.24, -11.9, 0.5, 0.6], [-36.27, 4.11, 0.6, 0.7], [-36.24, 22.1, 0.5, 0.6], [-23.8, 16.89, 0.5, 0.6], [-12.24, 22.1, 0.5, 0.6], [-30.27, 26.11, 0.6, 0.7],
  [-26.84, 21.91, 0.4, 0.45], [35.76, -11.9, 0.5, 0.6], [30.22, 2.93, 0.5, 0.55], [15.25, 23.92, 0.55, 0.65], [13.85, -27.18, 0.6, 0.5], [-19.94, -26.75, 0.6, 0.55],
  [-18.21, 24.24, 0.5, 0.6], [37.14, 8.28, 0.55, 0.55], [33.93, 26.75, 0.36, 0.36],
  [-38.01, -28.03, 0.33, 0.33], [38.07, -28.14, 0.7, 0.7], [38.18, 25.94, 0.45, 0.58], [-38.32, 28.36, 0.2, 0.2], [11.02, -3.02, 0.33, 0.33], [25.13, 7.87, 0.36, 0.62],
  [25.13, -3.09, 0.7, 0.7], [11.13, 10.91, 0.7, 0.7], [-10.93, 27.48, 0.2, 0.2], [11.02, 27.02, 0.32, 0.32],
  // The two palms behind the garden wall.
  [12.5, 9.6, 0.33, 0.33], [21.5, 8.6, 0.33, 0.33],
].map(([x, z, w, d]) => at('tree.trunk', x!, z!, w!, d!, 2.6, L));

export const VILLA_SOLIDS: readonly VillaSolid[] = deepFreeze([...trunks,...paneDoors, ...kitchen, ...living, ...games, ...rooms, ...wing, ...terrace, ...court, ...gym, ...gate, ...garden]);

// Unseen boxes on top of the walls and the roofs, far above any jump: an ice bath or a treadmill must not be a step to the wall tops and out of the grounds.
const CAP_TOP = 8;
const capOver = (x0: number, x1: number, z0: number, z1: number, from: number): Box => ({
  center: vec3((x0 + x1) / 2, (from + CAP_TOP) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (CAP_TOP - from) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
});
export const VILLA_CAPS: readonly Box[] = deepFreeze([
  ...VILLA_PERIMETER.map((w) => capOver(w.center.x - w.halfExtents.x, w.center.x + w.halfExtents.x, w.center.z - w.halfExtents.z, w.center.z + w.halfExtents.z, VILLA_WALL_HEIGHT)),
  ...[VILLA_HOUSE_RECT, VILLA_GYM_RECT].map((r) => capOver(r.x0 - VILLA_WALL_HALF, r.x1 + VILLA_WALL_HALF, r.z0 - VILLA_WALL_HALF, r.z1 + VILLA_WALL_HALF, VILLA_WALL_HEIGHT)),
  ...VILLA_SOLIDS.filter((s) => ['proc.gardenWall', 'proc.blueWall', 'proc.blueReturn', 'proc.shower'].includes(s.key)).map((s) => capOver(s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2, s.floor + s.h)),
]);

export const solidBox = (s: VillaSolid): Box => ({ center: vec3(s.x, s.floor + s.h / 2, s.z), halfExtents: vec3(s.w / 2, s.h / 2, s.d / 2), rot: IDENTITY });
