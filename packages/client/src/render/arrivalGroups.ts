import type { BuiltCourse } from '@lodgy/shared';
import { FLAGS, FOUNTAIN, buildingOf, palmAvenue, terminalDoors, terminalFront } from './arrivalLayout';
import { groundYAt, type Avoid, type PropPlacement } from './dressMap';
import type { ModelKey } from './modelManifest';
import { PROP_THEMES, type PropRole } from './propLibrary';

// The arrival's hand-composed groups (step 43a2 D4): where each model of a group stands, in the course's frame. They keep off every walk line (CLEAR m), the exits, the wall boxes, the finish, the spots and the vehicle spawn; the test of this file checks it for every item, and `groupAvoids` keeps the scattered dressing off them in turn.

export type GroupName = 'taxi-queue' | 'luggage' | 'cafe' | 'lamps' | 'benches' | 'hedges' | 'low-walls' | 'booth' | 'drains';

export interface GroupItem {
  group: GroupName;
  key: ModelKey;
  x: number;
  z: number;
  // Turn about +y, three's way; the model's front is local -z.
  yaw: number;
  // The footprint in metres along the model's local x and z, before the turn and the scale.
  w: number;
  d: number;
  scale: number;
  // Metres over the ground: a suitcase lying on another.
  lift: number;
  // Stands against a wall box it follows, so it may touch the clearance round walls.
  alongWall: boolean;
}

type Spec = Pick<GroupItem, 'key' | 'w' | 'd'>;
const TAXI: Spec = { key: 'airport.taxiYellow', w: 1.86, d: 4.4 };
const BROWN: Spec = { key: 'airport.suitcaseBrown', w: 0.76, d: 0.44 };
const TRUNK: Spec = { key: 'airport.suitcaseTrunk', w: 0.7, d: 0.6 };
const CAFE: Spec = { key: 'airport.cafeTerrace', w: 2.86, d: 3 };
const HEDGE: Spec = { key: 'airport.hedge', w: 5, d: 0.54 };
const WALL: Spec = { key: 'airport.wallLow', w: 1.64, d: 0.14 };
const BOOTH: Spec = { key: 'airport.boothGuard', w: 2.76, d: 2.76 };
const DRAIN: Spec = { key: 'airport.drainGrate', w: 0.9, d: 0.69 };
const MANHOLE: Spec = { key: 'airport.manhole', w: 0.7, d: 0.7 };
const BENCH: Spec = { key: 'airport.bench', w: 1.8, d: 0.78 };
const LAMP: Spec = { key: 'airport.lampPost', w: 1.16, d: 0.18 };

const item = (group: GroupName, spec: Spec, x: number, z: number, yaw = 0, extra: Partial<Pick<GroupItem, 'scale' | 'lift' | 'alongWall'>> = {}): GroupItem => ({ group, ...spec, x, z, yaw, scale: extra.scale ?? 1, lift: extra.lift ?? 0, alongWall: extra.alongWall ?? false });

const EAST = -Math.PI / 2;

// The taxi queue: four yellow taxis nose to tail behind the rank, heading east for the lane.
const QUEUE_Z = -72.5;
const QUEUE_X = [-38, -32, -26, -20];

// A pile: a brown case, a trunk beside it and a second brown case on top.
function pile(x: number, z: number, turn: number): GroupItem[] {
  return [item('luggage', BROWN, x, z, turn), item('luggage', TRUNK, x + 0.6, z + 0.12, turn + 0.5), item('luggage', BROWN, x + 0.05, z, turn + 1.4, { lift: 0.18 })];
}
const PILES: readonly (readonly [number, number, number])[] = [
  // Beside each exit, on the forecourt.
  [-23.4, -26.9, 0.3], [23.4, -26.9, -0.4], [-7.8, -26.2, 0.9],
  // Along the taxi rank.
  [-45, -62.6, 0.2], [-20.5, -66, 1.1],
];

// Café sets: one west of the left exit, two out on the slabs and gravel beyond its east side.
const CAFES: readonly (readonly [number, number, number])[] = [[-38, -27.6, 0], [-22.5, -32.5, 0.3], [-26.5, -36.5, -0.3]];

// Lamp posts 12 m apart down both sides of the forecourt, and along the south side of the taxi lane, their arms over the path.
const FORECOURT_LAMPS_Z = [-35, -47, -59];
const LANE_LAMPS_X = [0, 12, 24, 36, 48];

// Benches in pairs facing each other.
const BENCH_PAIRS: readonly (readonly [number, number])[] = [[-14, -44], [13.5, -44], [22, -27]];

// Hedges along the north face of the lane's pen (its wall boxes are at z -75.5 and -84.5), and low walls along its south face.
const PEN = { north: -75.5, south: -84.5, from: -6, to: 46, half: 0.15 };
const HEDGE_X = Array.from({ length: 10 }, (_, i) => PEN.from + 2.5 + i * 5);
const WALL_SCALE = 1.8;
const WALL_STEP = WALL.w * WALL_SCALE;

// The booth beside the service road's roadblock (its barriers stand at x 60, z 17.5 and 22.5).
const BOOTH_AT = { x: 57.5, z: 27 };

// Drain grates along the plaza's kerbs and manholes in its paving.
const DRAINS: readonly (readonly [number, number, number])[] = [[-16.7, -40, Math.PI / 2], [-16.7, -52, Math.PI / 2], [15, -40, Math.PI / 2], [15, -52, Math.PI / 2], [-6.4, -45, 0]];
const MANHOLES: readonly (readonly [number, number])[] = [[6, -66], [-6, -50], [20, 18]];

export function arrivalGroupItems(): GroupItem[] {
  const out: GroupItem[] = [];
  for (const x of QUEUE_X) out.push(item('taxi-queue', TAXI, x, QUEUE_Z, EAST));
  for (const [x, z, turn] of PILES) out.push(...pile(x, z, turn));
  for (const [x, z, yaw] of CAFES) out.push(item('cafe', CAFE, x, z, yaw));
  for (const z of FORECOURT_LAMPS_Z) {
    out.push(item('lamps', LAMP, -16.6, z, Math.PI / 2));
    out.push(item('lamps', LAMP, 14.6, z, -Math.PI / 2));
  }
  for (const x of LANE_LAMPS_X) out.push(item('lamps', LAMP, x, PEN.south - 2.5, 0));
  for (const [x, z] of BENCH_PAIRS) {
    out.push(item('benches', BENCH, x - 1.2, z, -Math.PI / 2));
    out.push(item('benches', BENCH, x + 1.2, z, Math.PI / 2));
  }
  for (const x of HEDGE_X) out.push(item('hedges', HEDGE, x, PEN.north + PEN.half + HEDGE.d / 2 + 0.1, 0, { alongWall: true }));
  for (let x = PEN.from + WALL_STEP / 2; x + WALL_STEP / 2 <= PEN.to + 0.01; x += WALL_STEP) {
    out.push(item('low-walls', WALL, x, PEN.south - PEN.half - (WALL.d * WALL_SCALE) / 2 - 0.1, 0, { scale: WALL_SCALE, alongWall: true }));
  }
  out.push(item('booth', BOOTH, BOOTH_AT.x, BOOTH_AT.z, 0));
  for (const [x, z, yaw] of DRAINS) out.push(item('drains', DRAIN, x, z, yaw));
  for (const [x, z] of MANHOLES) out.push(item('drains', MANHOLE, x, z, 0));
  return out;
}

// The corners and edge points of an item's footprint, every half metre or so.
export function footprintPoints(g: GroupItem): { x: number; z: number }[] {
  const w = g.w * g.scale;
  const d = g.d * g.scale;
  const cos = Math.cos(g.yaw);
  const sin = Math.sin(g.yaw);
  const nx = Math.max(1, Math.ceil(w / 0.5));
  const nz = Math.max(1, Math.ceil(d / 0.5));
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const lx = (i / nx - 0.5) * w;
      const lz = (j / nz - 0.5) * d;
      out.push({ x: g.x + lx * cos + lz * sin, z: g.z - lx * sin + lz * cos });
    }
  }
  return out;
}

// Within 18 m of the terminal, the ground clutter is twice as dense.
export const TERMINAL_REACH = 18;
export function nearTerminal(x: number, z: number): boolean {
  const t = buildingOf('terminal');
  return Math.abs(x - t.center.x) < t.size.x / 2 + TERMINAL_REACH && Math.abs(z - t.center.z) < t.size.z / 2 + TERMINAL_REACH;
}

// The items a device draws: a phone leaves out the models flagged desktop only.
export function groupItemsFor(phone: boolean): GroupItem[] {
  const flags = new Map<string, { role: PropRole; phone: boolean }>(PROP_THEMES.airport.map((e) => [e.key, { role: e.role, phone: e.phone }]));
  return arrivalGroupItems().filter((g) => !phone || flags.get(g.key)?.phone !== false);
}

export function groupPlacements(course: BuiltCourse, phone: boolean): PropPlacement[] {
  const roles = new Map<string, PropRole>(PROP_THEMES.airport.map((e) => [e.key, e.role]));
  return groupItemsFor(phone).map((g) => ({ key: g.key, role: roles.get(g.key) ?? 'clutter', x: g.x, y: (groundYAt(course, g.x, g.z) ?? 0) + g.lift, z: g.z, yaw: g.yaw, scale: g.scale }));
}

// The circles the scattered dressing keeps clear of: each item's footprint, round its middle; the small flush items (drains) leave a gap of their size only.
export function groupAvoids(): Avoid[] {
  return arrivalGroupItems().map((g) => ({ x: g.x, z: g.z, r: Math.max(g.w, g.d) * g.scale * 0.5 }));
}

// The keep-out boxes of the doors: the span of each exit, a metre wider, from the front wall ten metres out.
export function doorKeepOuts(course: BuiltCourse): { x0: number; x1: number; z0: number; z1: number }[] {
  const front = terminalFront(course)[0]!.center.z;
  return terminalDoors(course).map(([from, to]) => ({ x0: from - 1, x1: to + 1, z0: front - 10, z1: front + 1.5 }));
}

// Landmarks and hand-placed things a group must not stand on.
export function landmarkCircles(course: BuiltCourse): Avoid[] {
  return [
    { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.size / 2 },
    ...FLAGS.map((f) => ({ x: f.x, z: f.z, r: 0.3 })),
    ...palmAvenue(course).map((p) => ({ x: p.x, z: p.z, r: 0.5 })),
  ];
}
