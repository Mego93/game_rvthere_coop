import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { clamp } from '../../math';
import { DOOR_AHEAD, GAME_PIANO_AFTER, IDLE_SECONDS, INPUT_DEADZONE, LAMP_SECONDS, LAST_SECONDS, LAST_SECONDS_ALONE, LATE_PACE, PACE, PIANO_REACH, PIANO_X, RISE_SECONDS } from './constants';
import { endingAt, endingStart, type WalkStage } from './ending';

// The street at dawn: who walks where, the last seconds, the doors.

export type StreetInput = { move: number; use: boolean; played: boolean };
export type WalkEffect = { kind: 'sit' | 'rise'; id: CharacterId } | { kind: 'lamp' | 'door' | 'done' };
export interface WalkView {
  x: number;
  facing: 1 | -1;
  speed: number;
  auto: boolean;
  seated: boolean;
  canSit: boolean;
  canPlay: boolean;
  left: number | null;
  doorX: number | null;
  stage: WalkStage;
  into: number;
  length: number;
  pianist: 'huu' | 'game';
}
export interface WalkFriend {
  x: number;
  facing: 1 | -1;
  speed: number;
  idle: number;
  seated: boolean;
  away: boolean;
  use: boolean;
  // A direction already held when he sat, which must be let go before moving gets him up.
  held: boolean;
  sincePlay: number;
  riseIn: number | null;
  doorX: number | null;
}
export interface WalkHomeState {
  friends: Partial<Record<CharacterId, WalkFriend>>;
  left: number | null;
  lit: boolean;
  lastNotes: boolean;
  // Seconds since the doors; null before.
  after: number | null;
  done: boolean;
}

const EPS = 1e-9;
const NONE: StreetInput = { move: 0, use: false, played: false };

export const newWalkHome = (): WalkHomeState => ({ friends: {}, left: null, lit: false, lastNotes: false, after: null, done: false });

const present = (w: WalkHomeState): [CharacterId, WalkFriend][] =>
  CHARACTER_IDS.flatMap((id) => {
    const f = w.friends[id];
    return f && !f.away ? [[id, f] as [CharacterId, WalkFriend]] : [];
  });

const moveOf = (input: StreetInput): number => (Number.isNaN(input.move) ? 0 : clamp(input.move, -1, 1));
const moving = (input: StreetInput): boolean => Math.abs(moveOf(input)) > INPUT_DEADZONE;

export function enterStreet(w: WalkHomeState, id: CharacterId): void {
  const old = w.friends[id];
  if (old && !old.away) return;
  const f: WalkFriend = old ?? { x: 0, facing: 1, speed: 0, idle: 0, seated: false, away: false, use: false, held: false, sincePlay: 0, riseIn: null, doorX: null };
  Object.assign(f, { away: false, seated: false, use: false, speed: 0, idle: 0, riseIn: null });
  w.friends[id] = f;
  if (w.after !== null) {
    f.doorX ??= f.x;
    f.x = f.doorX;
  } else if (w.lit) {
    const reach = f.x + LATE_PACE * w.left!;
    f.doorX = Math.max(f.x, Math.min(f.doorX ?? reach, reach));
  }
}

export function leaveStreet(w: WalkHomeState, id: CharacterId): void {
  const f = w.friends[id];
  if (f) Object.assign(f, { away: true, seated: false, riseIn: null, speed: 0 });
}

export function closeMetro(w: WalkHomeState): void {
  if (w.left !== null) return;
  const here = present(w);
  w.left = here.length === 1 && here[0]![0] === 'huu' ? LAST_SECONDS_ALONE : LAST_SECONDS;
}

export function pianist(w: WalkHomeState): 'huu' | 'game' {
  const huu = w.friends.huu;
  return huu && !huu.away && huu.seated && (w.lastNotes || huu.sincePlay < GAME_PIANO_AFTER) ? 'huu' : 'game';
}

export const hearsHuu = (w: WalkHomeState, id: CharacterId): boolean => id !== 'huu' && w.friends[id]?.away === false;

const canSit = (w: WalkHomeState, id: CharacterId, f: WalkFriend): boolean => id === 'huu' && !f.seated && !w.lit && Math.abs(f.x - PIANO_X) <= PIANO_REACH;

function rise(id: CharacterId, f: WalkFriend, effects: WalkEffect[]): void {
  f.seated = false;
  f.riseIn = null;
  effects.push({ kind: 'rise', id });
}

// What happens at once when an input arrives, before any time passes.
function act(w: WalkHomeState, id: CharacterId, f: WalkFriend, input: StreetInput, effects: WalkEffect[]): void {
  const pressed = input.use && !f.use;
  f.use = input.use;
  if (!moving(input)) f.held = false;
  if (w.after !== null) return;
  const note = input.played && f.seated && !w.lit;
  if (note) f.sincePlay = 0;
  if (pressed || note || moving(input)) f.idle = 0;
  if (f.seated) {
    if (moving(input) && !f.held) rise(id, f, effects);
  } else if (pressed && canSit(w, id, f)) {
    Object.assign(f, { seated: true, x: PIANO_X, facing: 1, speed: 0, sincePlay: 0, held: moving(input) });
    effects.push({ kind: 'sit', id });
  }
}

// Time to the next moment at which something changes.
function nextMoment(w: WalkHomeState, inputs: Partial<Record<CharacterId, StreetInput>>): number {
  if (w.after !== null) return w.done ? Infinity : endingStart('done') - w.after;
  let h = w.left === null ? Infinity : w.lit ? w.left : w.left - LAMP_SECONDS;
  for (const [id, f] of present(w)) {
    if (f.idle < IDLE_SECONDS && !moving(inputs[id] ?? NONE)) h = Math.min(h, IDLE_SECONDS - f.idle);
    if (f.riseIn !== null) h = Math.min(h, f.riseIn);
  }
  return h;
}

function walk(w: WalkHomeState, f: WalkFriend, input: StreetInput, h: number): void {
  // Read before the clock moves: he walks on alone only once the 20 s are over.
  const auto = f.idle >= IDLE_SECONDS;
  f.sincePlay += h;
  if (!moving(input)) f.idle = f.idle + h >= IDLE_SECONDS - EPS ? IDLE_SECONDS : f.idle + h;
  if (f.seated) {
    f.speed = 0;
    return;
  }
  // After the lamp his feet know the way: neither early nor late.
  const v = w.lit ? Math.max(0, (f.doorX! - f.x) / w.left!) : auto ? PACE : moveOf(input) * PACE;
  if (v !== 0) f.facing = v > 0 ? 1 : -1;
  const from = f.x;
  f.x = Math.max(0, w.lit ? Math.min(f.doorX!, f.x + v * h) : f.x + v * h);
  f.speed = f.x === from || (w.lit && f.x >= f.doorX! - EPS) ? 0 : Math.abs(v);
}

function moments(w: WalkHomeState, effects: WalkEffect[]): void {
  for (const [id, f] of present(w)) {
    if (f.seated && f.idle >= IDLE_SECONDS) rise(id, f, effects);
  }
  if (w.left === null) return;
  if (!w.lit && w.left <= LAMP_SECONDS + EPS) {
    w.lastNotes = pianist(w) === 'huu';
    w.lit = true;
    w.left = LAMP_SECONDS;
    for (const [, f] of present(w)) {
      f.doorX = f.x + DOOR_AHEAD;
      if (f.seated) f.riseIn = RISE_SECONDS;
    }
    effects.push({ kind: 'lamp' });
  }
  for (const [id, f] of present(w)) {
    if (f.riseIn !== null && f.riseIn <= EPS) rise(id, f, effects);
  }
  if (w.after === null && w.left <= EPS) {
    w.left = 0;
    w.after = 0;
    for (const [, f] of present(w)) {
      f.x = f.doorX!;
      Object.assign(f, { speed: 0, idle: 0, facing: 1 });
    }
    effects.push({ kind: 'door' });
  }
}

export function stepWalkHome(w: WalkHomeState, dt: number, inputs: Partial<Record<CharacterId, StreetInput>>): WalkEffect[] {
  const effects: WalkEffect[] = [];
  for (const [id, f] of present(w)) act(w, id, f, inputs[id] ?? NONE, effects);
  let rest = Number.isFinite(dt) && dt > 0 ? dt : 0;
  while (rest > EPS) {
    const h = Math.min(rest, nextMoment(w, inputs));
    rest -= h;
    if (w.after !== null) {
      w.after += h;
      if (!w.done && w.after >= endingStart('done') - EPS) {
        w.after = Math.max(w.after, endingStart('done'));
        w.done = true;
        effects.push({ kind: 'done' });
      }
      continue;
    }
    for (const [id, f] of present(w)) {
      walk(w, f, inputs[id] ?? NONE, h);
      if (f.riseIn !== null) f.riseIn -= h;
    }
    if (w.left !== null) w.left -= h;
    moments(w, effects);
  }
  return effects;
}

export function walkView(w: WalkHomeState, id: CharacterId): WalkView | null {
  const f = w.friends[id];
  if (!f || f.away) return null;
  const ending = w.after === null ? { stage: 'street' as const, into: 0, length: 0 } : endingAt(w.after);
  return {
    x: f.x,
    facing: f.facing,
    speed: f.speed,
    auto: w.after === null && f.idle >= IDLE_SECONDS,
    seated: f.seated,
    canSit: canSit(w, id, f),
    canPlay: f.seated && !w.lit,
    left: w.left,
    doorX: f.doorX,
    ...ending,
    pianist: pianist(w),
  };
}
