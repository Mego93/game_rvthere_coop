import type { CharacterId } from '../characters';
import type { ThingKind } from './dressing';
import type { Vec3 } from '../math';
import { SEARCH_SECONDS, SEARCH_SMALL_SECONDS, SEARCH_WARN_SECONDS, SHUTTLE_RADIUS } from './constants';

export const LANE_VEHICLES = Object.freeze(['shuttle', 'bakery', 'chickens', 'tourists', 'taxi'] as const);
export type LaneVehicle = (typeof LANE_VEHICLES)[number];

export interface SearchView {
  // How far the sky has come from black to pink, in whole percent.
  dawn: number;
  // Which vehicle stands at each place of LANES_VEHICLES.
  vehicles: LaneVehicle[];
  called: boolean;
  bread: CharacterId[];
  // Whole s, only in the last 30.
  left?: number;
  late?: true;
}

// After the morning: the cut to the balloons, then the view of them.
export interface RideView {
  left: number;
  ending: boolean;
}

export interface Search {
  vehicles: LaneVehicle[];
  limit: number;
  elapsed: number;
  called: boolean;
  bread: CharacterId[];
  late: boolean;
}

const EPSILON = 1e-6;
const WRONG: readonly LaneVehicle[] = ['bakery', 'chickens', 'tourists', 'tourists', 'taxi'];

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const at = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[at]] = [out[at]!, out[i]!];
  }
  return out;
}

// `nearest` is the place nearest to the start, which the right shuttle never takes.
export function newSearch(friends: number, nearest: number, random: () => number): Search {
  const [first, ...rest] = shuffled(WRONG, random);
  const vehicles = shuffled<LaneVehicle>([...rest, 'shuttle'], random);
  vehicles.splice(nearest, 0, first!);
  return { vehicles, limit: friends <= 2 ? SEARCH_SMALL_SECONDS : SEARCH_SECONDS, elapsed: 0, called: false, bread: [], late: false };
}

// True on the tick the time runs out.
export function stepSearch(s: Search, dt: number): boolean {
  if (s.late) return false;
  s.elapsed = Math.min(s.limit, s.elapsed + dt);
  if (s.elapsed < s.limit - EPSILON) return false;
  s.late = true;
  return true;
}

// What using the vehicle at `place` does, or nothing.
export function useVehicle(s: Search, id: CharacterId, place: number): 'bread' | 'chickens' | 'tourists' | 'taxi' | 'call' | null {
  const kind = s.vehicles[place];
  if (kind === 'shuttle') {
    if (s.called) return null;
    s.called = true;
    return 'call';
  }
  if (kind === 'bakery') {
    if (s.bread.includes(id)) return null;
    s.bread.push(id);
    return 'bread';
  }
  return kind ?? null;
}

export const searchDone = (s: Search, at: { x: number; z: number }, friends: readonly { pos: Vec3 }[]): boolean =>
  s.called && friends.length > 0 && friends.every(({ pos }) => Math.hypot(pos.x - at.x, pos.z - at.z) <= SHUTTLE_RADIUS + EPSILON);

export function searchView(s: Search): SearchView {
  const left = s.limit - s.elapsed;
  return {
    dawn: Math.min(100, Math.floor((s.elapsed / s.limit) * 100 + EPSILON)),
    vehicles: [...s.vehicles],
    called: s.called,
    bread: [...s.bread],
    ...(left <= SEARCH_WARN_SECONDS + EPSILON ? { left: Math.max(0, Math.ceil(left - EPSILON)) } : {}),
    ...(s.late ? { late: true as const } : {}),
  };
}

// What Friday's morning leaves for the flight.
export interface FridayMorning {
  // What each friend present at the alarm is still missing.
  missing: Partial<Record<CharacterId, ThingKind[]>>;
  late: boolean;
}
