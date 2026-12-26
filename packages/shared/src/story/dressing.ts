import type { CharacterId } from '../characters';
import { vec3, type Vec3 } from '../math';
import { DRESS_HORNS, DRESS_LOAD_SECONDS, DRESS_SECONDS, LOST_CLOTHES_MAX, THING_REACH, THROW_ANGLE, THROW_REACH } from './constants';

export const CLOTHES = Object.freeze(['top', 'trousers', 'jacket', 'shoeLeft', 'shoeRight'] as const);
export type ClothingKind = (typeof CLOTHES)[number];
export const SMALL_THINGS = Object.freeze(['sock', 'scarf', 'glove', 'sock2'] as const);
export type SmallKind = (typeof SMALL_THINGS)[number];
export type ThingKind = ClothingKind | SmallKind;

// `place` is an index of DRESSING_PLACES.
export type ThingAt = { place: number } | { floor: Vec3 } | { held: CharacterId } | { worn: CharacterId };
export interface Thing {
  owner: CharacterId;
  kind: ClothingKind;
  at: ThingAt;
}

export interface DressingView {
  left: number;
  // The minute has not begun: somebody is still loading.
  waiting: boolean;
  things: Thing[];
}

// `home` is the place a thing began at, and goes back to when its carrier leaves.
export interface Dressing {
  left: number;
  waiting: boolean;
  // s since the first friend had loaded.
  waited: number;
  things: (Thing & { home: number })[];
  // What each friend who left carried, by index of `things`.
  stash: Partial<Record<CharacterId, { index: number; at: ThingAt }[]>>;
}

export interface Dresser {
  pos: Vec3;
  yaw: number;
}

const EPSILON = 1e-6;
// m above or below a friend's feet a thing can still be reached: beds and tables.
const REACH_HEIGHT = 1.5;
const SMALL_LOST = 2;
const SMALL_LOST_ALONE = 4;

export function newDressing(present: readonly CharacterId[], places: number, random: () => number): Dressing {
  const free = Array.from({ length: places }, (_, i) => i);
  const things = present.flatMap((owner) =>
    CLOTHES.map((kind) => {
      const home = free.splice(Math.min(free.length - 1, Math.floor(random() * free.length)), 1)[0]!;
      return { owner, kind, at: { place: home } as ThingAt, home };
    }),
  );
  return { left: DRESS_SECONDS, waiting: true, waited: 0, things, stash: {} };
}

const lying = (thing: Thing): boolean => 'place' in thing.at || 'floor' in thing.at;
const heldBy = (d: Dressing, id: CharacterId) => d.things.find((thing) => 'held' in thing.at && thing.at.held === id);
const spot = (at: ThingAt, places: readonly Vec3[]): Vec3 | null => ('place' in at ? places[at.place]! : 'floor' in at ? at.floor : null);

// The minute runs once all have loaded, or some time after the first one has. It is over when the time is out or nothing of anybody here lies in the villa.
export function stepDressing(d: Dressing, dt: number, ready: 'none' | 'some' | 'all', present?: readonly CharacterId[]): { horn: boolean; over: boolean } {
  if (d.waiting) {
    if (ready !== 'none') d.waited += dt;
    if (ready !== 'all' && d.waited < DRESS_LOAD_SECONDS - EPSILON) return { horn: false, over: false };
    d.waiting = false;
  }
  const before = d.left;
  d.left = Math.max(0, d.left - dt);
  const horn = DRESS_HORNS.some((at) => before > at + EPSILON && d.left <= at + EPSILON);
  const waiting = d.things.some((thing) => lying(thing) && (!present || present.includes(thing.owner)));
  return { horn, over: d.left <= EPSILON || !waiting };
}

const wear = (d: Dressing, thing: Thing, id: CharacterId) => {
  thing.at = { worn: id };
};

// The nearest lying thing is taken: his own goes on, another's goes into his hands. With nothing near, what he holds goes on.
export function useThing(d: Dressing, id: CharacterId, who: Dresser, places: readonly Vec3[]): 'wore' | 'held' | null {
  let best: { thing: Thing; distance: number } | null = null;
  for (const thing of d.things) {
    const at = spot(thing.at, places);
    if (!at || Math.abs(at.y - who.pos.y) > REACH_HEIGHT) continue;
    const distance = Math.hypot(at.x - who.pos.x, at.z - who.pos.z);
    if (distance <= THING_REACH + EPSILON && (!best || distance < best.distance)) best = { thing, distance };
  }
  const held = heldBy(d, id);
  if (!best) {
    if (!held) return null;
    wear(d, held, id);
    return 'wore';
  }
  if (held) held.at = { floor: vec3(who.pos.x, who.pos.y, who.pos.z) };
  if (best.thing.owner === id) {
    wear(d, best.thing, id);
    return 'wore';
  }
  best.thing.at = { held: id };
  return 'held';
}

// What he holds flies to the nearest friend in front of him who can take it, else lies at his feet.
export function dropThing(d: Dressing, id: CharacterId, who: Dresser, others: readonly { id: CharacterId; pos: Vec3 }[]): 'given' | 'dropped' | null {
  const held = heldBy(d, id);
  if (!held) return null;
  const forward = { x: -Math.sin(who.yaw), z: -Math.cos(who.yaw) };
  let best: { id: CharacterId; distance: number } | null = null;
  for (const other of others) {
    const [dx, dz] = [other.pos.x - who.pos.x, other.pos.z - who.pos.z];
    const distance = Math.hypot(dx, dz);
    if (other.id === id || distance > THROW_REACH + EPSILON || dx * forward.x + dz * forward.z < distance * Math.cos(THROW_ANGLE) - EPSILON) continue;
    // Its owner needs no free hand: it goes straight on.
    if (other.id !== held.owner && heldBy(d, other.id)) continue;
    if (!best || distance < best.distance) best = { id: other.id, distance };
  }
  if (!best) {
    held.at = { floor: vec3(who.pos.x, who.pos.y, who.pos.z) };
    return 'dropped';
  }
  if (best.id === held.owner) wear(d, held, best.id);
  else held.at = { held: best.id };
  return 'given';
}

export function leaveDressing(d: Dressing, id: CharacterId): void {
  const stash: { index: number; at: ThingAt }[] = [];
  d.things.forEach((thing, index) => {
    const carried = ('held' in thing.at && thing.at.held === id) || ('worn' in thing.at && thing.at.worn === id && thing.owner !== id);
    if (!carried) return;
    stash.push({ index, at: thing.at });
    thing.at = { place: thing.home };
  });
  d.stash[id] = stash;
}

// A reload: he has again whatever nobody has taken meanwhile.
export function returnDressing(d: Dressing, id: CharacterId): void {
  for (const { index, at } of d.stash[id] ?? []) {
    const thing = d.things[index]!;
    if ('place' in thing.at && thing.at.place === thing.home && !('held' in at && heldBy(d, id))) thing.at = at;
  }
  delete d.stash[id];
}

// What each friend here is still missing: the clothes left in the villa, two at most, and the small things, more for a friend alone.
export function missingAfter(things: readonly Thing[], present: readonly CharacterId[]): Partial<Record<CharacterId, ThingKind[]>> {
  const small = SMALL_THINGS.slice(0, present.length === 1 ? SMALL_LOST_ALONE : SMALL_LOST);
  return Object.fromEntries(
    present.map((id) => {
      const left = CLOTHES.filter((kind) => things.some((thing) => thing.owner === id && thing.kind === kind && lying(thing)));
      return [id, [...left.slice(0, LOST_CLOTHES_MAX), ...small]];
    }),
  );
}

export const dressingView = (d: Dressing): DressingView => ({
  left: Math.ceil(d.left - EPSILON),
  waiting: d.waiting,
  things: d.things.map(({ owner, kind, at }) => ({ owner, kind, at })),
});
