import type { Box, GroundBox } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3, type Vec3 } from '../math';

// The terminal behind its front wall (step 43a3): x east, z south, floor heights in y. Everything solid that can be seen is a box here; the client draws from the same data.

export const TERMINAL = { x0: -40, x1: 40, z0: 26, z1: -24, height: 8 } as const;
export const LOUNGE_FLOOR = 4;
export const SLAB_THICKNESS = 0.3;
// The ceiling of the three rooms under the lounge.
export const ROOM_HEIGHT = LOUNGE_FLOOR - SLAB_THICKNESS;
export const RAIL_HEIGHT = 1.1;
// The heads of the front exits and of the ways between the ground floor's rooms: a jumping player passes under.
export const EXIT_HEAD = 3.6;
export const DOOR_HEAD = 3;
export const EXITS: readonly (readonly [number, number])[] = [[-34, -26], [-4, 4], [26, 34]];

export type ZoneName = 'hall' | 'passport' | 'baggage' | 'duty-free' | 'lounge' | 'bridge+cabin' | 'apron' | 'outside';

export interface ArrivalZone {
  name: ZoneName;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  // The floor and the height a person in this rectangle is under.
  floor: number;
  ceiling: number;
}

export const CABIN = { x0: -24, x1: 10, z0: 56.3, z1: 59.7, floor: 3.5, ceiling: 5.7 } as const;
export const BRIDGE = { x0: 6, x1: 9, z0: 26, z1: 56.3, from: LOUNGE_FLOOR, to: CABIN.floor, ceiling: 6.5 } as const;

const zone = (name: ZoneName, x0: number, x1: number, z0: number, z1: number, floor: number, ceiling: number): ArrivalZone => ({ name, x0, x1, z0, z1, floor, ceiling });

// Rectangles on the plan, the upper ones over the lower; what is in none of them is 'outside'.
export const ARRIVAL_ZONES: readonly ArrivalZone[] = deepFreeze([
  zone('hall', -40, 40, -24, 4, 0, TERMINAL.height),
  zone('passport', -12, 12, 4, 26, 0, ROOM_HEIGHT),
  zone('baggage', -40, -12, 4, 26, 0, ROOM_HEIGHT),
  zone('duty-free', 12, 40, 4, 26, 0, ROOM_HEIGHT),
  zone('lounge', -40, 40, 4, 26, LOUNGE_FLOOR, TERMINAL.height),
  zone('bridge+cabin', BRIDGE.x0, BRIDGE.x1, BRIDGE.z0, BRIDGE.z1, BRIDGE.to, BRIDGE.ceiling),
  zone('bridge+cabin', CABIN.x0, CABIN.x1, CABIN.z0, CABIN.z1, CABIN.floor, CABIN.ceiling),
  zone('apron', -110, 110, 26, 100, 0, Infinity),
]);

// A way through: in the wall x = `at` (axis 'z') or z = `at` (axis 'x') from `from` to `to`, between the heights y0 and y1.
export interface ArrivalOpening {
  id: string;
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  y0: number;
  y1: number;
  between: readonly [ZoneName, ZoneName];
}

const opening = (id: string, axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, a: ZoneName, b: ZoneName): ArrivalOpening => ({ id, axis, at, from, to, y0, y1, between: [a, b] });

export const ARRIVAL_OPENINGS: readonly ArrivalOpening[] = deepFreeze([
  ...EXITS.map(([a, b], i) => opening(`exit-${['west', 'centre', 'east'][i]}`, 'x', TERMINAL.z1, a, b, 0, EXIT_HEAD, 'hall', 'outside')),
  opening('hall-baggage', 'x', 4, -29, -23, 0, DOOR_HEAD, 'hall', 'baggage'),
  opening('hall-passport', 'x', 4, -4, 4, 0, DOOR_HEAD, 'hall', 'passport'),
  opening('hall-duty-free', 'x', 4, 23, 29, 0, DOOR_HEAD, 'hall', 'duty-free'),
  opening('passport-baggage', 'z', -12, 17, 21, 0, DOOR_HEAD, 'passport', 'baggage'),
  opening('passport-duty-free', 'z', 12, 17, 21, 0, DOOR_HEAD, 'passport', 'duty-free'),
  opening('staff-door', 'x', TERMINAL.z0, -31, -29, 0, 2.6, 'baggage', 'apron'),
  opening('gate-door', 'x', TERMINAL.z0, BRIDGE.x0, BRIDGE.x1, LOUNGE_FLOOR, BRIDGE.ceiling, 'lounge', 'bridge+cabin'),
  opening('cabin-door', 'x', CABIN.z0 - 0.15, BRIDGE.x0, BRIDGE.x1, CABIN.floor, CABIN.ceiling, 'bridge+cabin', 'bridge+cabin'),
  opening('stair-door', 'x', CABIN.z1 + 0.15, -22.6, -21.4, CABIN.floor, CABIN.ceiling, 'bridge+cabin', 'apron'),
]);

export interface ArrivalStair {
  id: 'baggage-stairs' | 'hall-stairs' | 'escalator' | 'aircraft-stair';
  x0: number;
  x1: number;
  // The top step begins at zTop and the flight falls toward zFoot.
  zTop: number;
  zFoot: number;
  top: number;
  rise: number;
  tread: number;
  between: readonly [ZoneName, ZoneName];
}

// The aircraft stair has a landing from the cabin wall to its top step.
export const AIRCRAFT_LANDING = 1.05;
const stair = (id: ArrivalStair['id'], x0: number, x1: number, zTop: number, dir: 1 | -1, top: number, tread: number, a: ZoneName, b: ZoneName): ArrivalStair => ({ id, x0, x1, zTop, zFoot: zTop + dir * (top / 0.25) * tread, top, rise: 0.25, tread, between: [a, b] });

export const ARRIVAL_STAIRS: readonly ArrivalStair[] = deepFreeze([
  stair('baggage-stairs', -38, -34, 14, 1, LOUNGE_FLOOR, 0.5, 'lounge', 'baggage'),
  stair('hall-stairs', -38, -34, 4, -1, LOUNGE_FLOOR, 0.5, 'lounge', 'hall'),
  stair('escalator', 34, 38, 4, -1, LOUNGE_FLOOR, 0.5, 'lounge', 'hall'),
  stair('aircraft-stair', -22.8, -21.2, CABIN.z1 + AIRCRAFT_LANDING, 1, CABIN.floor, 0.55, 'bridge+cabin', 'apron'),
]);

const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Box => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
});
const floorBox = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): GroundBox => ({ ...box(x0, x1, z0, z1, bottom, top), surface: 'road' });

// ---------- Floors ----------

const WELL = ARRIVAL_STAIRS[0]!;
const bridgeDrop = BRIDGE.from - BRIDGE.to;
const bridgeRun = BRIDGE.z1 - BRIDGE.z0;
const bridgeAngle = Math.atan2(bridgeDrop, bridgeRun);
const BRIDGE_FLOOR: GroundBox = {
  center: vec3((BRIDGE.x0 + BRIDGE.x1) / 2, (BRIDGE.from + BRIDGE.to) / 2 - (SLAB_THICKNESS / 2) * Math.cos(bridgeAngle), (BRIDGE.z0 + BRIDGE.z1) / 2 - (SLAB_THICKNESS / 2) * Math.sin(bridgeAngle)),
  halfExtents: vec3((BRIDGE.x1 - BRIDGE.x0) / 2, SLAB_THICKNESS / 2, Math.hypot(bridgeRun, bridgeDrop) / 2),
  rot: quatFromAxisAngle(vec3(1, 0, 0), bridgeAngle),
  surface: 'road',
};

const steps = (s: ArrivalStair): GroundBox[] => {
  const dir = Math.sign(s.zFoot - s.zTop);
  return Array.from({ length: Math.round(s.top / s.rise) }, (_, k) => {
    const a = s.zTop + dir * k * s.tread;
    const b = a + dir * s.tread;
    return floorBox(s.x0, s.x1, Math.min(a, b), Math.max(a, b), -1, s.top - k * s.rise);
  });
};

const AIR = ARRIVAL_STAIRS[3]!;

export const TERMINAL_GROUND: readonly GroundBox[] = deepFreeze([
  // The lounge's slab, open over the baggage hall's stairs.
  floorBox(TERMINAL.x0, WELL.x0, 4, TERMINAL.z0, ROOM_HEIGHT, LOUNGE_FLOOR),
  floorBox(WELL.x0, WELL.x1, 4, WELL.zTop, ROOM_HEIGHT, LOUNGE_FLOOR),
  floorBox(WELL.x0, WELL.x1, WELL.zFoot, TERMINAL.z0, ROOM_HEIGHT, LOUNGE_FLOOR),
  floorBox(WELL.x1, TERMINAL.x1, 4, TERMINAL.z0, ROOM_HEIGHT, LOUNGE_FLOOR),
  BRIDGE_FLOOR,
  floorBox(CABIN.x0, CABIN.x1, CABIN.z0, CABIN.z1, CABIN.floor - SLAB_THICKNESS, CABIN.floor),
  floorBox(AIR.x0, AIR.x1, CABIN.z1, AIR.zTop, -1, CABIN.floor),
  ...ARRIVAL_STAIRS.flatMap(steps),
]);

// ---------- Walls and rails ----------

const HALF = 0.15;
const alongX = (z: number, x0: number, x1: number, bottom: number, top: number): Box => box(x0, x1, z - HALF, z + HALF, bottom, top);
const alongZ = (x: number, z0: number, z1: number, bottom: number, top: number): Box => box(x - HALF, x + HALF, z0, z1, bottom, top);

// What closes each way through above its head.
const lintels: Box[] = [];

// A wall from `from` to `to`, from `bottom` to `top`, with the openings of the data cut out of it: solid under and over each.
function cut(axis: 'x' | 'z', at: number, from: number, to: number, bottom: number, top: number): Box[] {
  const piece = axis === 'x' ? alongX : alongZ;
  const gaps = ARRIVAL_OPENINGS.filter((o) => o.axis === axis && o.at === at && o.y0 < top && o.y1 > bottom && o.from < to && o.to > from).sort((a, b) => a.from - b.from);
  const out: Box[] = [];
  let last = from;
  for (const gap of gaps) {
    if (gap.from > last) out.push(piece(at, last, gap.from, bottom, top));
    if (gap.y0 > bottom) out.push(piece(at, gap.from, gap.to, bottom, gap.y0));
    if (gap.y1 < top) lintels.push(piece(at, gap.from, gap.to, gap.y1, top));
    last = gap.to;
  }
  if (to > last) out.push(piece(at, last, to, bottom, top));
  return out;
}

const terminalWalls: Box[] = [
  alongZ(TERMINAL.x0, TERMINAL.z1, TERMINAL.z0, 0, TERMINAL.height),
  alongZ(TERMINAL.x1, TERMINAL.z1, TERMINAL.z0, 0, TERMINAL.height),
  ...cut('x', TERMINAL.z1, TERMINAL.x0, TERMINAL.x1, 0, TERMINAL.height),
  ...cut('x', TERMINAL.z0, TERMINAL.x0, TERMINAL.x1, 0, TERMINAL.height),
];

const interiorWalls: Box[] = [...cut('x', 4, TERMINAL.x0, TERMINAL.x1, 0, ROOM_HEIGHT), ...cut('z', -12, 4, TERMINAL.z0, 0, ROOM_HEIGHT), ...cut('z', 12, 4, TERMINAL.z0, 0, ROOM_HEIGHT)];

// A balustrade along one side of a flight, tilted with it.
function handrail(s: ArrivalStair, x: number): Box {
  const run = Math.abs(s.zFoot - s.zTop);
  const angle = Math.atan2(s.top, run);
  return {
    center: vec3(x, s.top / 2 + RAIL_HEIGHT / 2, (s.zTop + s.zFoot) / 2),
    halfExtents: vec3(0.05, (RAIL_HEIGHT / 2) * Math.cos(angle), Math.hypot(run, s.top) / 2),
    // Rising toward +z is a turn down about x, three's way.
    rot: quatFromAxisAngle(vec3(1, 0, 0), s.zFoot < s.zTop ? -angle : angle),
  };
}

const rails: Box[] = [
  ...ARRIVAL_STAIRS.flatMap((s) => [handrail(s, s.x0 - 0.05), handrail(s, s.x1 + 0.05)]),
  // The aircraft stair's landing.
  ...[AIR.x0 - 0.05, AIR.x1 + 0.05].map((x) => box(x - 0.05, x + 0.05, CABIN.z1 + 2 * HALF, AIR.zTop, CABIN.floor, CABIN.floor + RAIL_HEIGHT)),
  // The gallery over the main hall, open at the two flights.
  ...[[TERMINAL.x0, -38.1], [-33.9, 33.9], [38.1, TERMINAL.x1]].map(([a, b]) => alongX(4, a!, b!, LOUNGE_FLOOR, LOUNGE_FLOOR + RAIL_HEIGHT)),
  // Round the stairwell, open at the top of the flight.
  alongZ(WELL.x0 - HALF, WELL.zTop, WELL.zFoot, LOUNGE_FLOOR, LOUNGE_FLOOR + RAIL_HEIGHT),
  alongZ(WELL.x1 + HALF, WELL.zTop, WELL.zFoot, LOUNGE_FLOOR, LOUNGE_FLOOR + RAIL_HEIGHT),
  alongX(WELL.zFoot + HALF, WELL.x0, WELL.x1, LOUNGE_FLOOR, LOUNGE_FLOOR + RAIL_HEIGHT),
];

// The jet bridge's sides and roof.
const bridge: Box[] = [
  box(BRIDGE.x0 - 2 * HALF, BRIDGE.x0, BRIDGE.z0 + HALF, CABIN.z0 - 2 * HALF, BRIDGE.to - SLAB_THICKNESS, BRIDGE.ceiling),
  box(BRIDGE.x1, BRIDGE.x1 + 2 * HALF, BRIDGE.z0 + HALF, CABIN.z0 - 2 * HALF, BRIDGE.to - SLAB_THICKNESS, BRIDGE.ceiling),
  box(BRIDGE.x0 - 2 * HALF, BRIDGE.x1 + 2 * HALF, BRIDGE.z0, CABIN.z0 - 2 * HALF, BRIDGE.ceiling, BRIDGE.ceiling + 0.2),
  // The bogie's two legs.
  box(6.05, 6.55, 51, 51.6, 0, 3.2),
  box(8.45, 8.95, 51, 51.6, 0, 3.2),
];

// The airliner (origin world (-7, 0, 58), nose +x): cabin shell, belly, nose, tail, gear, engines and wings.
const HULL = { bottom: 2.4, top: 6, z0: CABIN.z0 - 2 * HALF, z1: CABIN.z1 + 2 * HALF };
const engine = (z0: number, z1: number) => box(-6.5, -2.85, z0, z1, 0.9, 3.02);
const wing = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, z0, z1, 3, 3.4);
const plane: Box[] = [
  ...cut('x', CABIN.z0 - HALF, CABIN.x0, CABIN.x1, CABIN.floor - SLAB_THICKNESS, CABIN.ceiling),
  ...cut('x', CABIN.z1 + HALF, CABIN.x0, CABIN.x1, CABIN.floor - SLAB_THICKNESS, CABIN.ceiling),
  alongZ(CABIN.x0 - HALF, HULL.z0, HULL.z1, CABIN.floor - SLAB_THICKNESS, CABIN.ceiling),
  alongZ(CABIN.x1 + HALF, HULL.z0, HULL.z1, CABIN.floor - SLAB_THICKNESS, CABIN.ceiling),
  box(CABIN.x0, CABIN.x1, HULL.z0, HULL.z1, CABIN.ceiling, CABIN.ceiling + 0.3),
  box(CABIN.x0, CABIN.x1, HULL.z0, HULL.z1, HULL.bottom, CABIN.floor - SLAB_THICKNESS),
  box(CABIN.x1 + 2 * HALF, 15.3, HULL.z0, HULL.z1, HULL.bottom, HULL.top),
  box(-32.6, CABIN.x0 - 2 * HALF, HULL.z0, HULL.z1, 2.9, HULL.top),
  // Main gear and nose wheel.
  box(-9.55, -8.45, 54.8, 56.45, 0, 3),
  box(-9.55, -8.45, 59.55, 61.2, 0, 3),
  box(7.1, 7.9, 57.63, 58.37, 0, HULL.bottom),
  engine(50.94, 53.06),
  engine(62.94, 65.06),
  // The swept wings, in three pieces a side.
  ...([[-10.6, -5, 2.1, 6], [-12.5, -7, 6, 12], [-14.5, -10.5, 12, 18]] as const).flatMap(([x0, x1, near, far]) => [wing(x0, x1, 58 - far, 58 - near), wing(x0, x1, 58 + near, 58 + far)]),
];

// ---------- Furniture ----------

export type FurnitureKind =
  | 'info-desk' | 'check-in-desk' | 'cafe-counter' | 'cafe-table' | 'flight-board' | 'seats-row' | 'potted-palm' | 'vending-machine'
  | 'kiosk' | 'planter' | 'ad-pillar' | 'rug-display' | 'exchange-counter' | 'hire-counter' | 'info-board'
  | 'partition' | 'pastry-case' | 'column' | 'lost-desk' | 'case-pile' | 'charge-bar' | 'belt-loader'
  | 'passport-booth' | 'queue-belt' | 'xray-belt' | 'scanner-post'
  | 'baggage-belt' | 'luggage-trolley'
  | 'shelf-goods' | 'shelf-bottles' | 'dutyfree-display' | 'till' | 'book-rack' | 'sweets-stand'
  | 'lounge-sofa' | 'lounge-chesterfield' | 'lounge-armchair' | 'bar' | 'toilet-block' | 'gate-desk'
  | 'plane-seats' | 'galley'
  | 'baggage-tug' | 'baggage-cart' | 'fuel-truck' | 'floodlight';

export interface Furniture {
  kind: FurnitureKind;
  // The middle of the box; `size` is its full width, height and depth before the turn `yaw` about +y.
  center: Vec3;
  size: Vec3;
  yaw: number;
}

const SIZES: Record<FurnitureKind, readonly [number, number, number]> = {
  'info-desk': [3.5, 2.4, 1.3],
  'check-in-desk': [8, 1.1, 1.2],
  'cafe-counter': [3.54, 1.58, 0.9],
  'cafe-table': [1.74, 0.9, 0.8],
  'flight-board': [3.3, 1.56, 0.1],
  'seats-row': [2, 1, 0.7],
  'potted-palm': [0.9, 2, 0.9],
  'vending-machine': [1, 1.96, 0.8],
  'passport-booth': [1.94, 2.48, 2.05],
  'queue-belt': [4.5, 1, 0.2],
  'xray-belt': [1.15, 1.73, 3.7],
  'scanner-post': [0.2, 2.3, 0.66],
  'baggage-belt': [8, 1, 2.4],
  'luggage-trolley': [0.7, 1, 1.1],
  'shelf-goods': [2, 1.6, 0.7],
  'shelf-bottles': [2, 1.6, 0.7],
  'dutyfree-display': [1.46, 1.5, 1.46],
  till: [2, 1.1, 0.9],
  'book-rack': [1.24, 1.71, 0.45],
  'sweets-stand': [1.6, 1.98, 0.82],
  'lounge-sofa': [2.36, 0.89, 0.9],
  'lounge-chesterfield': [2.2, 0.89, 0.9],
  'lounge-armchair': [0.76, 1.05, 0.94],
  bar: [3.54, 1.2, 0.9],
  'toilet-block': [6, 3, 5],
  'gate-desk': [2.4, 1.1, 0.8],
  'plane-seats': [1.1, 1.27, 0.66],
  galley: [1.1, 2, 0.68],
  'baggage-tug': [1.7, 2.2, 3.1],
  'baggage-cart': [2.6, 1.5, 1.5],
  'fuel-truck': [2.74, 2.75, 7.09],
  floodlight: [0.6, 7.9, 0.6],
  kiosk: [0.6, 1.6, 0.6],
  planter: [2.4, 0.8, 1],
  'ad-pillar': [0.9, 3, 0.9],
  'rug-display': [4, 2.2, 1.6],
  'exchange-counter': [3, 2.4, 1.2],
  'hire-counter': [3.6, 2.4, 1.2],
  'info-board': [1.4, 2.1, 0.3],
  partition: [3, 1.15, 0.3],
  'pastry-case': [1.8, 1.3, 0.8],
  column: [0.6, 3.7, 0.6],
  'lost-desk': [3, 1.1, 1],
  'case-pile': [1.4, 1.1, 1],
  'charge-bar': [4, 1.1, 0.6],
  'belt-loader': [2.2, 2, 7],
};

const EAST_YAW = Math.PI / 2;
const WEST_YAW = -Math.PI / 2;
const BACK = Math.PI;

// One piece standing on the floor `y`.
const piece = (kind: FurnitureKind, x: number, z: number, y = 0, yaw = 0): Furniture => {
  const [w, h, d] = SIZES[kind];
  return { kind, center: vec3(x, y + h / 2, z), size: vec3(w, h, d), yaw };
};
const up = (kind: FurnitureKind, x: number, z: number, yaw = 0) => piece(kind, x, z, LOUNGE_FLOOR, yaw);
const each = (kind: FurnitureKind, y: number, yaw: number, at: readonly (readonly [number, number])[]) => at.map(([x, z]) => piece(kind, x, z, y, yaw));

const BOOTHS = [-7.5, -2.5, 2.5, 7.5];
// Shelf columns in the duty-free, with aisles of 2.3 m; none before the door from the main hall (x 23 to 29).
const SHELF_X = [16, 19, 22, 30.5, 33.5, 36.5];
const SHELF_Z = [10, 12, 14, 22.5];
// Seat rows 1.4 m apart, a pair each side of the aisle; none by the two doors.
const SEAT_X = Array.from({ length: 18 }, (_, i) => Math.round((-19 + i * 1.4) * 10) / 10);

export const ARRIVAL_FURNITURE: readonly Furniture[] = deepFreeze([
  // Main hall.
  piece('info-desk', 0, -6),
  ...each('check-in-desk', 0, 0, [[-18, -8], [-18, -16]]),
  ...each('cafe-counter', 0, BACK, [[20, -5], [23.6, -5]]),
  ...each('cafe-table', 0, 0, [[17, -10], [22, -10], [27, -10], [19.5, -13.5], [25, -13.5]]),
  piece('flight-board', -13, 3.8, 2, BACK),
  ...each('seats-row', 0, 0, [[-8, -12], [-8, -14.5], [8, -12], [8, -14.5], [-30, -13], [-30, -15.5]]),
  ...each('potted-palm', 0, 0, [[-6, 1.5], [6, 1.5], [-38, -22], [38, -22], [-10, -21], [10, -21], [-11, -2], [12, -2]]),
  piece('vending-machine', -39.4, -12, 0, EAST_YAW),
  piece('vending-machine', 39.4, -12, 0, WEST_YAW),
  // Passport hall: four booths, the queue belts before them, and the scanner by the west wall.
  ...BOOTHS.map((x) => piece('passport-booth', x, 13)),
  ...BOOTHS.map((x) => piece('queue-belt', x, 16.35, 0, EAST_YAW)),
  piece('xray-belt', -11.2, 8),
  ...each('scanner-post', 0, 0, [[-10.3, 8], [-9, 8]]),
  // Baggage hall.
  ...each('baggage-belt', 0, 0, [[-21, 10], [-21, 15.5]]),
  ...each('luggage-trolley', 0, 0, [[-14.5, 6], [-16.1, 6], [-31.5, 8], [-39.5, 6]]),
  // Duty-free: shelves, the round displays, the till, the books and the sweets.
  ...SHELF_X.flatMap((x, i) => SHELF_Z.map((z) => piece(i % 2 === 0 ? 'shelf-goods' : 'shelf-bottles', x, z, 0, EAST_YAW))),
  ...each('dutyfree-display', 0, 0, [[26, 11], [26, 22.5]]),
  piece('till', 32, 6.5),
  ...each('book-rack', 0, BACK, [[35.35, 25.5], [37.5, 25.5]]),
  ...each('sweets-stand', 0, BACK, [[15, 25.2], [18, 25.2]]),
  // Lounge: seating, the bar, the toilets, the gate and palms.
  ...[-27, -15, 17].flatMap((x) => [up('lounge-sofa', x, 12), up('lounge-chesterfield', x, 16, BACK), up('lounge-armchair', x - 2.2, 14, EAST_YAW), up('lounge-armchair', x + 2.2, 14, WEST_YAW)]),
  up('bar', -22, 23, BACK),
  up('bar', -18.4, 23, BACK),
  up('toilet-block', 30, 23),
  up('gate-desk', 11, 23, BACK),
  ...each('seats-row', LOUNGE_FLOOR, 0, [[-2, 14], [1, 14], [-2, 18], [1, 18], [-2, 22], [1, 22], [11, 14], [11, 18]]),
  ...each('potted-palm', LOUNGE_FLOOR, 0, [[-39, 24.5], [38.5, 24.5], [-9, 24.5], [23, 9]]),
  // Cabin.
  ...SEAT_X.flatMap((x) => each('plane-seats', CABIN.floor, EAST_YAW, [[x, CABIN.z0 + 0.55], [x, CABIN.z1 - 0.55]])),
  piece('galley', CABIN.x0 + 0.34, CABIN.z0 + 0.55, CABIN.floor, EAST_YAW),
  piece('galley', CABIN.x1 - 0.34, CABIN.z1 - 0.55, CABIN.floor, WEST_YAW),
  // Apron: a baggage train, the fuel truck and the floodlights.
  piece('baggage-tug', 25, 38, 0, EAST_YAW),
  ...each('baggage-cart', 0, 0, [[21.25, 38], [17.75, 38], [-27, 31]]),
  piece('fuel-truck', -22, 44),
  ...each('floodlight', 0, 0, [[-45, 36], [45, 62], [-45, 90], [45, 90]]),
  // What fills the big rooms and gives cover.
  ...each('queue-belt', 0, 0, [[-18, -5.6], [-18, -13.4], [-22.5, -5.6]]),
  ...each('kiosk', 0, EAST_YAW, [[-11.5, -6.5], [-11.5, -8.5], [-11.5, -14.5], [-11.5, -16.5], [-25, -17.5], [-25, -15.5], [-11.55, 11.4]]),
  ...each('luggage-trolley', 0, 0, [[-24.4, -21.6], [-23.6, -21.6], [-22.8, -21.6], [-22, -21.6], [-21.2, -21.6], [-18.4, 5], [-17.6, 5], [-16.8, 5], [-20, 5]]),
  ...each('seats-row', 0, 0, [[-16, -20.5], [-13.8, -20.5], [-28, -8], [-28, -19], [16, -20], [18.2, -20], [-8, -18.5], [8, -18.5], [21.5, -20], [-22, -1], [-19.8, -1], [20, -1.2], [22.2, -1.2], [-23, 6.75], [-20.8, 6.75]]),
  ...each('seats-row', 0, BACK, [[-16, -21.25], [-13.8, -21.25], [-28, -8.75], [-28, -19.75], [16, -20.75], [18.2, -20.75], [-8, -19.25], [8, -19.25], [21.5, -20.75], [-22, -1.75], [-19.8, -1.75], [20, -1.95], [22.2, -1.95], [-23, 6], [-20.8, 6]]),
  ...each('planter', 0, 0, [[-13, -10], [12.2, -5], [-25.15, -2.5], [12, -18], [-33, -10.5], [-6, -2.5], [6, -2.5], [-8.5, 25.35], [8.5, 25.35], [-31.8, 11]]),
  ...each('ad-pillar', 0, 0, [[-8, -7], [8, -7], [-33, -18], [16, -1.5], [-16, -1], [11, -10], [14, 8], [38.5, 19]]),
  ...each('rug-display', 0, EAST_YAW, [[-33, -5.6]]),
  ...each('rug-display', 0, 0, [[12.5, -22]]),
  ...each('exchange-counter', 0, 0, [[10, 3.1]]),
  ...each('hire-counter', 0, 0, [[-19, 3.1], [17.5, 3.1]]),
  ...each('info-board', 0, 0, [[-5, -20.5], [5.8, -20.5], [-20, -19], [-11.15, 15.6], [11.15, 15.6]]),
  ...each('vending-machine', 0, EAST_YAW, [[-39.4, -14], [-39.4, 10]]),
  ...each('vending-machine', 0, WEST_YAW, [[39.4, -14], [-12.65, 6]]),
  ...each('cafe-table', 0, 0, [[16.5, -7.4], [20, -7.4], [23.5, -7.4], [27, -7.4], [15.8, -13.5], [28.8, -13.5], [17, -16.4], [22, -16.4], [27, -16.4]]),
  ...each('partition', 0, 0, [[16.5, -17.9], [21, -17.9], [25.5, -17.9]]),
  ...each('partition', 0, EAST_YAW, [[13.6, -8], [13.6, -12.4]]),
  ...each('pastry-case', 0, BACK, [[26.6, -5]]),
  ...each('seats-row', 0, EAST_YAW, [[-11.3, 23.2]]),
  ...each('seats-row', 0, WEST_YAW, [[11.3, 23.2]]),
  ...each('kiosk', 0, WEST_YAW, [[11.3, 8], [11.3, 10]]),
  ...each('column', 0, 0, [[-28, 12.7], [-15, 12.7], [-28, 20], [-15, 23.2]]),
  ...each('lost-desk', 0, BACK, [[-22, 24.9]]),
  ...each('case-pile', 0, 0, [[-18, 25.35], [-26, 25.35], [-13, 9], [-13, 14.5], [-31, 4.65], [39, 8]]),
  ...each('dutyfree-display', 0, 0, [[26, 16.5]]),
  ...each('belt-loader', 0, 0, [[2.5, 49]]),
  ...each('lounge-sofa', LOUNGE_FLOOR, 0, [[-7, 9], [25, 11], [35, 11]]),
  ...each('lounge-chesterfield', LOUNGE_FLOOR, BACK, [[-7, 13], [25, 15], [35, 15]]),
  ...each('lounge-armchair', LOUNGE_FLOOR, EAST_YAW, [[-9.2, 11], [22.8, 13], [32.8, 13]]),
  ...each('lounge-armchair', LOUNGE_FLOOR, WEST_YAW, [[-4.8, 11], [27.2, 13], [37.2, 13]]),
  ...each('partition', LOUNGE_FLOOR, EAST_YAW, [[-21, 14], [-10.8, 14], [21, 14], [30, 14]]),
  ...each('charge-bar', LOUNGE_FLOOR, 0, [[-31.8, 11.5], [-13, 8.6], [17, 8.6]]),
  ...each('charge-bar', LOUNGE_FLOOR, EAST_YAW, [[-10, 21]]),
  ...each('potted-palm', LOUNGE_FLOOR, 0, [[-31.1, 14], [-21, 9], [-2, 9], [13, 9], [39, 9], [-12, 24.5], [16, 24.5], [36, 19]]),
  ...each('seats-row', LOUNGE_FLOOR, 0, [[15, 21.2], [17.2, 21.2]]),
  ...each('seats-row', LOUNGE_FLOOR, BACK, [[15, 20.45], [17.2, 20.45]]),
  ...each('queue-belt', LOUNGE_FLOOR, EAST_YAW, [[3.6, 23.2]]),
  ...each('vending-machine', LOUNGE_FLOOR, EAST_YAW, [[-39.4, 9]]),
  ...each('vending-machine', LOUNGE_FLOOR, WEST_YAW, [[39.4, 21]]),
]);

export interface ArrivalPlacement {
  kind: 'airliner' | 'jetbridge' | 'aircraft-stair' | 'stairs' | 'escalator' | 'scanner-arch' | 'lantern' | 'toilet-door' | 'coffee-machine' | 'cone';
  // The model's own origin.
  pos: Vec3;
  yaw: number;
}

const put = (kind: ArrivalPlacement['kind'], x: number, y: number, z: number, yaw = 0): ArrivalPlacement => ({ kind, pos: vec3(x, y, z), yaw });

// The big models that draw the solid boxes above; their origins are those of the round 4 set B files.
export const ARRIVAL_STRUCTURES: readonly ArrivalPlacement[] = deepFreeze([
  put('airliner', -7, 0, 58),
  put('jetbridge', 7.5, 0, 26),
  put('aircraft-stair', (AIR.x0 + AIR.x1) / 2, 0, CABIN.z1 + 4.65),
  put('stairs', -36, 0, 18),
  put('stairs', -36, 0, 0, BACK),
  put('escalator', 36, 0, 0, BACK),
  put('scanner-arch', -9.65, 0, 8),
]);

// Small goods and lamps: drawn, not solid.
export const ARRIVAL_DECOR: readonly ArrivalPlacement[] = deepFreeze([
  ...[[-26, -10], [0, -10], [26, -10]].map(([x, z]) => put('lantern', x!, 5.5, z!)),
  ...[[-26, 15], [0, 15], [26, 15]].map(([x, z]) => put('lantern', x!, 2.8, z!)),
  ...[[-20, 15], [20, 15]].map(([x, z]) => put('lantern', x!, 6.8, z!)),
  put('toilet-door', 28.5, LOUNGE_FLOOR, 20.45, BACK),
  put('toilet-door', 31.5, LOUNGE_FLOOR, 20.45, BACK),
  put('coffee-machine', 21, 1.05, -5),
  put('coffee-machine', -19, LOUNGE_FLOOR + 1.2, 23),
  ...[[-17, 41], [-10, 47], [2, 44], [13, 54], [-16, 70], [-2, 66]].map(([x, z]) => put('cone', x!, 0, z!)),
]);

const solidOf = (f: Furniture): Box => ({ center: f.center, halfExtents: vec3(f.size.x / 2, f.size.y / 2, f.size.z / 2), rot: f.yaw === 0 ? IDENTITY : quatFromAxisAngle(AXIS_Y, f.yaw) });

// The terminal's collision boxes by what they are, the same objects as in the course's walls.
export const ARRIVAL_WALL_BOXES: Readonly<Record<'terminal' | 'interior' | 'rails' | 'bridge' | 'plane' | 'furniture' | 'lintels', readonly Box[]>> = deepFreeze({
  terminal: terminalWalls,
  interior: interiorWalls,
  rails,
  bridge,
  plane,
  furniture: ARRIVAL_FURNITURE.map(solidOf),
  lintels,
});
