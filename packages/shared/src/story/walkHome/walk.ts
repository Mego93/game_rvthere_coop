import type { CharacterId } from '../../characters';
import {
  BAY, BUZZ_SECONDS, DARK_SECONDS, DOOR_FIX_SECONDS, ENTER_SECONDS, GROUP_SECONDS, HURRY_SPEED, IDLE_SECONDS, LAST_SECONDS, LIGHT_SECONDS, WALK_ACCEL, WALK_SPEED, WORDS_SECONDS,
} from './constants';
import { bayX } from './street';

export type WalkPhase = 'street' | 'buzz' | 'group' | 'enter' | 'light' | 'dark' | 'words' | 'done';

export interface Walker {
  id: CharacterId;
  x: number;
  speed: number;
  facing: 1 | -1;
  // s without input.
  idle: number;
  // His bay; null until the end is near.
  door: number | null;
}

export interface WalkHome {
  clock: number;
  riding: CharacterId[];
  walkers: Partial<Record<CharacterId, Walker>>;
  endAt: number | null;
  seed: number;
}

export interface WalkView {
  x: number;
  speed: number;
  facing: 1 | -1;
  alone: boolean;
  door: number | null;
  phase: WalkPhase;
  phaseSeconds: number;
  left: number | null;
  seed: number;
}

// For sums of time steps and of distances.
const EPS = 1e-9;

export const newWalkHome = (options: { riding: readonly CharacterId[]; seed: number }): WalkHome => ({ clock: 0, riding: [...options.riding], walkers: {}, endAt: null, seed: options.seed });

// Where he is after h seconds of easing to `target`, when he has to stand still `left` seconds from now.
function advance(x: number, speed: number, target: number, h: number, left: number): { x: number; speed: number } {
  const ramp = Math.abs(target - speed) / WALK_ACCEL;
  const at = (s: number) => {
    const eased = s >= ramp ? target : speed + Math.sign(target - speed) * WALK_ACCEL * s;
    const limit = WALK_ACCEL * Math.max(0, left - s);
    return Math.min(limit, Math.max(-limit, eased));
  };
  // The speed is a straight line between these times.
  const times = [ramp, left - Math.abs(target) / WALK_ACCEL, (left - speed / WALK_ACCEL) / 2, (left + speed / WALK_ACCEL) / 2, h].filter((s) => s > 0 && s <= h).sort((a, b) => a - b);
  let time = 0;
  let last = at(0);
  let to = x;
  for (const s of times) {
    const next = at(s);
    to += ((last + next) / 2) * (s - time);
    time = s;
    last = next;
  }
  return to < 0 ? { x: 0, speed: 0 } : { x: to, speed: last };
}

// The farthest he can still get.
const reach = (x: number, speed: number, left: number) => advance(x, speed, HURRY_SPEED, left, left).x;

// The largest value in 0..top that passes, for a test that passes at 0 and fails past some point.
function largest(top: number, passes: (value: number) => boolean): number {
  let low = 0;
  let high = top;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (passes(mid)) low = mid;
    else high = mid;
  }
  return low;
}

function giveDoor(walker: Walker, left: number): number {
  let door = Math.max(1, Math.round((walker.x + WALK_SPEED * left) / BAY));
  // One who came in late takes a nearer door.
  while (door > 1 && reach(walker.x, walker.speed, left) < bayX(door)) door--;
  walker.door = door;
  return door;
}

function standAtDoor(walker: Walker, door: number): void {
  walker.door = door;
  walker.x = bayX(door);
  walker.speed = 0;
}

function walk(walker: Walker, move: number, h: number, left: number): void {
  const door = walker.door;
  const away = walker.idle >= IDLE_SECONDS - EPS;
  let target = away ? WALK_SPEED : move * WALK_SPEED;
  // Backward, he eases to a stop where the street begins.
  if (target < 0) {
    const drop = WALK_ACCEL * h;
    const room = drop * drop + 8 * WALK_ACCEL * walker.x - 4 * drop * Math.max(0, -walker.speed);
    target = Math.max(target, -Math.max(0, (Math.sqrt(Math.max(0, room)) - drop) / 2));
  }
  let next: { x: number; speed: number };
  if (door === null) {
    next = advance(walker.x, walker.speed, target, h, Infinity);
  } else {
    const goal = bayX(door) - EPS;
    // Forward goes at the pace that ends at the door.
    if (target > 0) target = largest(HURRY_SPEED, (pace) => advance(walker.x, walker.speed, pace, left, left).x < goal);
    next = advance(walker.x, walker.speed, target, h, left);
    if (reach(next.x, next.speed, left - h) < goal) {
      // His own way as long as the door stays in reach, then hurrying.
      const own = largest(h, (s) => {
        const part = advance(walker.x, walker.speed, target, s, left);
        return reach(part.x, part.speed, left - s) >= goal;
      });
      const part = advance(walker.x, walker.speed, target, own, left);
      next = advance(part.x, part.speed, HURRY_SPEED, h - own, left - own);
    }
  }
  walker.x = next.x;
  // Adding 0 turns -0 into 0.
  walker.speed = next.speed + 0;
  if (Math.abs(next.speed) > 1e-6) walker.facing = next.speed > 0 ? 1 : -1;
  else if (move !== 0) walker.facing = move > 0 ? 1 : -1;
}

function startLastSeconds(home: WalkHome): void {
  if (home.endAt === null && home.riding.length === 0) home.endAt = home.clock + LAST_SECONDS;
}

function enter(home: WalkHome, id: CharacterId): void {
  const walker: Walker = { id, x: 0, speed: 0, facing: 1, idle: 0, door: null };
  home.walkers[id] = walker;
  startLastSeconds(home);
  // Too late to get to any door on foot.
  if (home.endAt === null) return;
  const left = Math.max(0, home.endAt - home.clock);
  if (reach(0, 0, left) < bayX(1)) standAtDoor(walker, 1);
  else if (left <= DOOR_FIX_SECONDS + EPS) giveDoor(walker, left);
}

export function dropRider(home: WalkHome, id: CharacterId): void {
  const at = home.riding.indexOf(id);
  if (at < 0) return;
  home.riding.splice(at, 1);
  startLastSeconds(home);
}

export function leaveMetro(home: WalkHome, id: CharacterId): void {
  const at = home.riding.indexOf(id);
  if (at < 0) return;
  home.riding.splice(at, 1);
  enter(home, id);
}

export function joinStreet(home: WalkHome, id: CharacterId): void {
  if (!home.walkers[id] && !home.riding.includes(id)) enter(home, id);
}

export function stepWalkHome(home: WalkHome, dt: number, moves: Partial<Record<CharacterId, number>>): void {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const endAt = home.endAt ?? Infinity;
  const from = home.clock;
  let to = from + dt;
  if (Math.abs(to - endAt) < EPS) to = endAt;
  home.clock = to;
  if (from >= endAt) return;
  for (const walker of Object.values(home.walkers)) {
    const raw = moves[walker.id];
    const move = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
    if (move !== 0) walker.idle = 0;
    const stop = Math.min(to, endAt);
    // A long step is cut where something changes: the door, and walking on alone.
    for (let time = from; stop - time > EPS; ) {
      let h = stop - time;
      let left = endAt - time;
      if (walker.door === null) {
        if (left <= DOOR_FIX_SECONDS + EPS) giveDoor(walker, left);
        else h = Math.min(h, left - DOOR_FIX_SECONDS);
      }
      if (move === 0 && walker.idle < IDLE_SECONDS - EPS) h = Math.min(h, IDLE_SECONDS - walker.idle);
      walk(walker, move, h, walker.door === null ? Infinity : left);
      if (move === 0) walker.idle += h;
      time += h;
    }
    if (to >= endAt) standAtDoor(walker, walker.door ?? giveDoor(walker, 0));
  }
}

const AFTER: readonly [WalkPhase, number][] = [
  ['buzz', BUZZ_SECONDS], ['group', GROUP_SECONDS], ['enter', ENTER_SECONDS], ['light', LIGHT_SECONDS], ['dark', DARK_SECONDS], ['words', WORDS_SECONDS],
];

export function phaseAt(sinceEnd: number): { phase: WalkPhase; seconds: number } {
  if (sinceEnd < -EPS) return { phase: 'street', seconds: 0 };
  let seconds = Math.max(0, sinceEnd);
  for (const [phase, length] of AFTER) {
    if (seconds < length - EPS) return { phase, seconds };
    seconds = Math.max(0, seconds - length);
  }
  return { phase: 'done', seconds };
}

export function walkView(home: WalkHome, id: CharacterId): WalkView | null {
  const walker = home.walkers[id];
  if (!walker) return null;
  const { x, speed, facing, door, idle } = walker;
  const left = home.endAt === null ? null : Math.max(0, home.endAt - home.clock);
  const { phase, seconds } = phaseAt(home.endAt === null ? -1 : home.clock - home.endAt);
  const street = phase === 'street';
  const hurried = door !== null && left !== null && reach(x, speed, left) <= bayX(door) + 1e-6;
  return { x, speed, facing, alone: street && (idle >= IDLE_SECONDS - EPS || hurried), door, phase, phaseSeconds: street ? home.clock : seconds, left, seed: home.seed };
}
