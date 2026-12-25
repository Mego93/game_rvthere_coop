import { deepFreeze } from '../../math';
import { CASE_HOLD_SECONDS, LANE_END, TOWER_HOLD_SECONDS } from './constants';

// The lane seen from the side: x from the lounge to the plane, y up. Everything a friend can stand on or run into is here; the client draws from the same data.

export type LaneAreaId = 'lounge' | 'duty-free' | 'belts' | 'walkways' | 'jet-bridge';

export interface LaneArea {
  id: LaneAreaId;
  x0: number;
  x1: number;
}

export interface LaneSpan {
  x0: number;
  x1: number;
}

export interface LaneRect extends LaneSpan {
  y0: number;
  y1: number;
}

export type ObstacleKind = 'ramp' | 'tower' | 'belts' | 'shutter' | 'case';

export interface LaneObstacle extends LaneSpan {
  id: string;
  kind: ObstacleKind;
  // Where a friend stands to open it; a suitcase is opened where it is.
  control: number;
  // s that `use` is held; 0 for one press.
  hold: number;
  // What stands in the way while it is closed. The belts and the ramp are gaps in the floor, not solids.
  solids: readonly LaneRect[];
}

export type PlatformKind = 'counter' | 'kiosk' | 'sign' | 'bench';

// A higher way, behind the lane: a friend lands on it from above and passes before it from below.
export interface LanePlatform extends LaneSpan {
  kind: PlatformKind;
  level: 0 | 1 | 2;
  top: number;
}

export interface LaneBottle {
  id: string;
  x: number;
  y: number;
}

export interface LaneToilet {
  id: string;
  x: number;
}

export const LANE_AREAS: readonly LaneArea[] = deepFreeze([
  { id: 'lounge', x0: 0, x1: 50 },
  { id: 'duty-free', x0: 50, x1: 110 },
  { id: 'belts', x0: 110, x1: 180 },
  { id: 'walkways', x0: 180, x1: 245 },
  { id: 'jet-bridge', x0: 245, x1: LANE_END },
]);

export const areaAt = (x: number): LaneArea => LANE_AREAS.find((a) => x < a.x1) ?? LANE_AREAS.at(-1)!;

export const LOUNGE_HEIGHT = 2;
export const PLANE_HEIGHT = 2.4;
export const LANE_RAMP = deepFreeze({ x0: 36, x1: 44 });
export const LANE_BRIDGE = deepFreeze({ x0: 250, x1: 290 });
// The stairs the ramp unfolds over.
export const LANE_STAIRS = deepFreeze({ x0: 36, rise: 0.25, tread: 0.5, steps: 8 });

const FLOOR: readonly (readonly [number, number])[] = [[0, LOUNGE_HEIGHT], [LANE_RAMP.x0, LOUNGE_HEIGHT], [LANE_RAMP.x1, 0], [LANE_BRIDGE.x0, 0], [LANE_BRIDGE.x1, PLANE_HEIGHT], [LANE_END, PLANE_HEIGHT]];

const piece = (x: number) => {
  const i = Math.max(1, FLOOR.findIndex(([at], n) => n > 0 && x <= at));
  return x > LANE_END ? null : ([FLOOR[i - 1]!, FLOOR[i]!] as const);
};

// The floor the trolley rolls on, as it is once everything is open.
export function floorAt(x: number): number {
  const found = piece(Math.max(0, x));
  if (!found) return PLANE_HEIGHT;
  const [[a, p], [b, q]] = found;
  return p + ((q - p) * (Math.max(0, x) - a)) / (b - a);
}

// Rise over run.
export function slopeAt(x: number): number {
  const found = piece(Math.max(0, x));
  if (!found) return 0;
  const [[a, p], [b, q]] = found;
  return (q - p) / (b - a);
}

// ---------- The belts ----------

export const LANE_BELTS: readonly LaneSpan[] = deepFreeze([{ x0: 126, x1: 138 }, { x0: 139.6, x1: 151.6 }, { x0: 153.2, x1: 165.2 }]);
// Open pits between the belts until the switch is thrown.
export const LANE_PITS: readonly LaneSpan[] = deepFreeze([{ x0: 138, x1: 139.6 }, { x0: 151.6, x1: 153.2 }]);
export const PIT_DEPTH = 0.9;
export const LANE_WALKWAYS: readonly LaneSpan[] = deepFreeze([{ x0: 184, x1: 194 }, { x0: 199, x1: 212 }, { x0: 217, x1: 230 }]);

const within = (spans: readonly LaneSpan[], x: number) => spans.some((s) => x >= s.x0 && x <= s.x1);
export const onBelt = (x: number): boolean => within(LANE_BELTS, x);
export const onWalkway = (x: number): boolean => within(LANE_WALKWAYS, x);

// ---------- Obstacles ----------

export const TOWER_HEIGHT = 1.8;
export const TOWER_STEP = 0.9;
export const SHUTTER_GAP = 1;
export const SHUTTER_TOP = 6.5;
export const CASE_HEIGHT = 0.75;
const CASE_HALF = 0.2;

const tower = (id: string, x: number): LaneObstacle => ({
  id, kind: 'tower', x0: x, x1: x + 4, control: x + 4.7, hold: TOWER_HOLD_SECONDS,
  solids: [{ x0: x, x1: x + 1, y0: 0, y1: TOWER_STEP }, { x0: x + 1, x1: x + 3, y0: 0, y1: TOWER_HEIGHT }, { x0: x + 3, x1: x + 4, y0: 0, y1: TOWER_STEP }],
});
const shutter = (id: string, x: number): LaneObstacle => ({ id, kind: 'shutter', x0: x - 0.15, x1: x + 0.15, control: x + 1.4, hold: 0, solids: [{ x0: x - 0.15, x1: x + 0.15, y0: SHUTTER_GAP, y1: SHUTTER_TOP }] });
const rolling = (id: string, x: number): LaneObstacle => ({
  id, kind: 'case', x0: x - CASE_HALF, x1: x + CASE_HALF, control: x, hold: CASE_HOLD_SECONDS, solids: [{ x0: x - CASE_HALF, x1: x + CASE_HALF, y0: floorAt(x), y1: floorAt(x) + CASE_HEIGHT }],
});

// In the order the trolley meets them.
export const LANE_OBSTACLES: readonly LaneObstacle[] = deepFreeze([
  { id: 'ramp', kind: 'ramp', x0: LANE_RAMP.x0, x1: LANE_RAMP.x1, control: 45.6, hold: 0, solids: [] },
  tower('tower-1', 65),
  tower('tower-2', 90),
  { id: 'belts', kind: 'belts', x0: LANE_BELTS[0]!.x0, x1: LANE_BELTS.at(-1)!.x1, control: 168, hold: 0, solids: [] },
  shutter('shutter-1', 196),
  shutter('shutter-2', 214),
  shutter('shutter-3', 232),
  rolling('case-1', 258),
  rolling('case-2', 265),
  rolling('case-3', 272),
  rolling('case-4', 279),
]);

// ---------- Higher ways and water ----------

const over = (kind: PlatformKind, level: 0 | 1 | 2, x0: number, x1: number, height: number): LanePlatform => ({ kind, level, x0, x1, top: Math.round((Math.min(floorAt(x0), floorAt(x1)) + height) * 100) / 100 });

export const LANE_PLATFORMS: readonly LanePlatform[] = deepFreeze([
  over('counter', 0, 12, 16, 1), over('kiosk', 1, 17.5, 20.5, 2), over('sign', 2, 23.5, 27, 3),
  over('counter', 0, 54, 57, 1), over('kiosk', 1, 58.5, 61.5, 2),
  over('counter', 0, 79, 81.5, 1), over('kiosk', 1, 82.5, 85, 2), over('sign', 2, 86, 88.5, 3),
  over('counter', 0, 112, 115, 1), over('kiosk', 1, 116.5, 119, 2),
  over('counter', 0, 170.5, 173, 1), over('kiosk', 1, 174, 176, 2), over('sign', 2, 177, 179.5, 3),
  over('counter', 0, 199, 202, 1), over('kiosk', 1, 203.5, 205.5, 2), over('sign', 2, 207, 210, 3),
  over('counter', 0, 218, 220.5, 1), over('kiosk', 1, 221.5, 224, 2), over('sign', 2, 225.5, 228.5, 3),
  over('bench', 0, 260, 262, 1), over('bench', 1, 263.2, 264.2, 1.8),
]);

const on = (id: string, x: number): LaneBottle => ({ id, x, y: LANE_PLATFORMS.filter((p) => x > p.x0 && x < p.x1).reduce((top, p) => Math.max(top, p.top), 0) });

export const LANE_BOTTLES: readonly LaneBottle[] = deepFreeze([
  on('lounge-low', 14), on('lounge-high', 25.5), on('duty-low', 55.5), on('duty-high', 87.5), on('belts-low', 113.5), on('belts-high', 178.5),
  on('walk-low', 200.5), on('walk-high', 209.5), on('walk-top', 227.5), on('bridge-low', 261),
]);

export const LANE_TOILETS: readonly LaneToilet[] = deepFreeze([22, 77, 121.5, 208.4, 247].map((x, i) => ({ id: `toilet-${i + 1}`, x })));

// Rug edges, cable covers, the belts' seams, the folds of the ramp and the bridge.
export const LANE_BUMPS: readonly number[] = deepFreeze([30, 36, 44, 58, 100, 126, 138.8, 152.4, 165.2, 199, 217, 250]);
