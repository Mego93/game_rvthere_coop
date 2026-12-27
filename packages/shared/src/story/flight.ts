import { CHARACTER_IDS, type CharacterId } from '../characters';
import { PLAYER_MAX_HEALTH } from '../constants';
import { BASKET_SPOTS, FLIGHT_STOPS, levelY, liftSpots, placeAt, placeOf, placePos, type FlightStop } from '../courses/balloonLayout';
import { liftOffset, parachuteAt } from '../courses/balloonMotion';
import { skyHeight, type SkyState } from '../balloonSky';
import { vec3, type Vec3 } from '../math';
import {
  BAG_SIZE, BASKET, BOARD_SECONDS, BURN_MOVE, BURN_WARN, BURNER_RANGE, CHUTE_SECONDS, FALL_HEALTH, FALL_LINE, GARMENTS, GAS_SECONDS, GRAB_RANGE,
  HELP_RANGE, HELP_SECONDS, HOME_HAPPINESS, HORN_AT, LATE_PENALTY, LIFT_DELAY, PHOTO_AT, PILOT_WAIT, REWARD_ALL, REWARD_HALF, RIDE_HEALTH, RIDE_SECONDS,
  SEE_RANGE, SOLO_UP_SECONDS, STOP_SECONDS, STOP_SECONDS_FEW, SUNRISE_SECONDS, TAKEOFF_SECONDS, TEA_HEALTH, TIP_AT, TOUCHDOWN_AT, UP_HEALTH, type FlightPart, type Garment,
} from './flightConstants';

export type { FlightPart };

export interface MissingThing {
  id: string;
  owner: CharacterId;
  garment: Garment;
}

export interface FlightFriend {
  id: CharacterId;
  pos: Vec3;
  grounded: boolean;
  health: number;
}

export type FlightFriendState = 'up' | 'chute' | 'down' | 'lift';

// A garment or, with no owner, a gas bottle; `stop` and `place` are where it lies, or goes back to.
export interface FlightItem {
  id: string;
  owner: CharacterId | null;
  garment: Garment | null;
  stop: number;
  place: string;
  state: 'lying' | 'carried' | 'back' | 'lost';
}

interface Friend {
  pos: Vec3;
  grounded: boolean;
  health: number;
  state: FlightFriendState;
  // s under the parachute.
  t: number;
  // Goes down on landing.
  doomed: boolean;
  bag: FlightItem[];
  slot: number;
  helping: CharacterId | null;
  help: number;
  // s of getting up alone.
  solo: number | null;
  // s spent out of the basket at this stop.
  out: number;
  falls: number;
  fetched: number;
}

export interface Flight {
  late: boolean;
  part: FlightPart;
  t: number;
  // Of FLIGHT_STOPS: the one being flown, or the one last left.
  stop: number;
  length: number;
  started: boolean;
  over: boolean;
  items: FlightItem[];
  // In join order.
  present: CharacterId[];
  friends: Partial<Record<CharacterId, Friend>>;
  level: number;
  glide: { from: number; to: number };
  burn: { way: 1 | -1; by: CharacterId | 'pilot'; t: number } | null;
  burner: CharacterId | null;
  emptyFor: number;
  hornArmed: boolean;
  soloUsed: boolean;
  queue: FlightEffect[];
}

export type FlightEffect =
  | { kind: 'part'; part: FlightPart }
  | { kind: 'health'; id: CharacterId; health: number }
  | { kind: 'happiness'; id: CharacterId; amount: number }
  | { kind: 'back'; thing: string; owner: CharacterId; garment: Garment; by: CharacterId }
  | { kind: 'gas'; by: CharacterId }
  | { kind: 'grabbed'; id: CharacterId; what: string }
  | { kind: 'fall' | 'down' | 'up' | 'left' | 'arrived'; id: CharacterId }
  | { kind: 'phrase'; id: 'huu' }
  | { kind: 'place'; id: CharacterId; pos: Vec3 }
  | { kind: 'burner'; way: 1 | -1; by: CharacterId | 'pilot' }
  | { kind: 'horn' | 'photo' | 'touchdown' | 'board' | 'done' | 'lost' };

export interface FlightFriendView {
  state: FlightFriendState;
  // s left under the parachute, of the lift, or until a friend alone gets up; 0 otherwise.
  left: number;
  // 0 to 1 of being helped up.
  help: number;
  health: number;
  falls: number;
  // Their own garments not back, lost ones included.
  missing: Garment[];
  bag: (MissingThing | 'gas')[];
}

export interface FlightView {
  part: FlightPart;
  // s left of the part.
  left: number;
  // 1 to 4; in a ride the one just left.
  stop: number;
  level: number;
  basketY: number;
  burn: { way: 1 | -1; by: CharacterId | 'pilot'; warn: boolean } | null;
  burner: CharacterId | null;
  friends: Partial<Record<CharacterId, FlightFriendView>>;
  // Those the viewer sees.
  things: (MissingThing & { place: string; level: number })[];
  gas: { place: string; level: number }[];
  // Places of this stop, or in a ride of the next, that are not there yet.
  absent: string[];
  drift: { part: FlightPart; t: number };
}

export interface FlightBoard {
  friends: Partial<Record<CharacterId, { fetched: number; falls: number; missing: Garment[] }>>;
  bestDressed: CharacterId[];
  mostAir: CharacterId[];
}

const PARTS: readonly FlightPart[] = ['takeoff', 'stop1', 'ride1', 'stop2', 'ride2', 'stop3', 'ride3', 'stop4', 'sunrise', 'board'];
const EPS = 1e-6;

const isStop = (f: Flight): boolean => f.part.startsWith('stop');
// From the sunrise on nothing can go wrong.
const isCalm = (f: Flight): boolean => f.part === 'sunrise' || f.part === 'board';

export function newFlight(opts: { missing: readonly MissingThing[]; late?: boolean; rand: () => number }): Flight {
  const shuffled = [...opts.missing];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(opts.rand() * (i + 1)));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const dealt = FLIGHT_STOPS.map(() => 0);
  const items: FlightItem[] = shuffled.map((thing, i) => {
    const stop = i % FLIGHT_STOPS.length;
    const decks = FLIGHT_STOPS[stop]!.places.filter((place) => place.kind === 'high');
    return { ...thing, stop, place: decks[dealt[stop]!++ % decks.length]!.id, state: 'lying' };
  });
  FLIGHT_STOPS.forEach((stop, s) => items.push({ id: `gas${s + 1}`, owner: null, garment: null, stop: s, place: stop.gas, state: 'lying' }));
  return {
    late: opts.late ?? false, part: 'takeoff', t: 0, stop: 0, length: TAKEOFF_SECONDS, started: false, over: false, items, present: [], friends: {},
    level: FLIGHT_STOPS[0]!.start, glide: { from: 0, to: 0 }, burn: null, burner: null, emptyFor: 0, hornArmed: true, soloUsed: false, queue: [],
  };
}

export const basketY = (f: Flight): number => skyHeight(skyOf(f));

export function skyOf(f: Flight): SkyState {
  const riding = f.part.startsWith('ride') || f.part === 'sunrise';
  const landed = f.part === 'board' || (f.part === 'sunrise' && f.t >= TOUCHDOWN_AT - EPS);
  const y = levelY(f.level);
  const motion = riding ? { ...f.glide, t: f.t, wait: 0, move: RIDE_SECONDS }
    : f.burn ? { from: y, to: y + f.burn.way * levelY(1), t: f.burn.t, wait: BURN_WARN, move: BURN_MOVE }
    : { from: y, to: y, t: 0, wait: 0, move: 1 };
  return {
    ...motion,
    ...(isStop(f) ? { stop: f.stop, ...(f.present.some((id) => f.friends[id]!.state === 'lift') ? { lift: true as const } : {}) } : landed ? { landed: true as const } : { shut: true as const }),
  };
}

const spotOf = (f: Flight, id: CharacterId): Vec3 => {
  const spot = BASKET_SPOTS[CHARACTER_IDS.indexOf(id)]!;
  return vec3(spot.x, basketY(f), spot.z);
};

// On the sand beside the tipped basket, whose floor lay 0.2 m above it.
const sandSpot = (f: Flight, id: CharacterId): Vec3 =>
  vec3(BASKET.halfX + 1.5, basketY(f) - 0.2, (CHARACTER_IDS.indexOf(id) - (CHARACTER_IDS.length - 1) / 2) * 0.9);
const isTipped = (f: Flight): boolean => f.part === 'board' || (f.part === 'sunrise' && f.t >= TIP_AT - EPS);

const liftStop = (f: Flight): FlightStop => FLIGHT_STOPS[f.part.startsWith('ride') ? f.stop + 1 : f.stop]!;
const liftSpot = (f: Flight, slot: number): Vec3 => liftSpots(placeOf(liftStop(f), liftStop(f).arrival))[slot]!;

export function flightPose(f: Flight, id: CharacterId): { pos: Vec3 } | null {
  const friend = f.friends[id];
  if (!friend || friend.state === 'up') return null;
  if (friend.state === 'down') return { pos: spotOf(f, id) };
  if (friend.state === 'chute') return { pos: parachuteAt(friend.t, basketY(f), spotOf(f, id), false) };
  const at = liftSpot(f, friend.slot);
  const off = liftOffset(f.part.startsWith('ride') ? f.t : RIDE_SECONDS + f.t);
  return { pos: vec3(at.x + off.x, at.y + off.y, at.z + off.z) };
}

const posOf = (f: Flight, id: CharacterId): Vec3 => flightPose(f, id)?.pos ?? f.friends[id]!.pos;
const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function aboard(f: Flight, friend: Friend): boolean {
  const over = friend.pos.y - basketY(f);
  return friend.state === 'up' && Math.abs(friend.pos.x) <= BASKET.halfX && Math.abs(friend.pos.z) <= BASKET.halfZ && over >= -0.3 && over <= 1.5;
}

const atBurner = (f: Flight, friend: Friend): boolean => aboard(f, friend) && Math.hypot(friend.pos.x, friend.pos.z) <= BURNER_RANGE;

export function takeBurner(f: Flight, id: CharacterId): boolean {
  const friend = f.friends[id];
  if (!friend || f.burner !== null || isCalm(f) || !atBurner(f, friend)) return false;
  f.burner = id;
  return true;
}

export function leaveBurner(f: Flight, id: CharacterId): boolean {
  if (f.burner !== id) return false;
  f.burner = null;
  return true;
}

function startBurn(f: Flight, way: 1 | -1, by: CharacterId | 'pilot'): boolean {
  const level = f.level + way;
  if (!isStop(f) || f.burn || level < 0 || level >= FLIGHT_STOPS[f.stop]!.levels) return false;
  f.burn = { way, by, t: 0 };
  f.queue.push({ kind: 'burner', way, by });
  return true;
}

export function burn(f: Flight, id: CharacterId, way: 1 | -1): boolean {
  const friend = f.friends[id];
  return f.burner === id && !!friend && aboard(f, friend) && startBurn(f, way, id);
}

export function grab(f: Flight, id: CharacterId, what: string): boolean {
  const friend = f.friends[id];
  if (!friend || friend.state !== 'up' || !isStop(f) || friend.bag.length >= BAG_SIZE) return false;
  const stop = FLIGHT_STOPS[f.stop]!;
  const item = f.items.find((i) => i.state === 'lying' && i.stop === f.stop && (what === 'gas' ? i.owner === null : i.id === what) && distance(friend.pos, placePos(placeOf(stop, i.place))) <= GRAB_RANGE);
  if (!item) return false;
  item.state = 'carried';
  friend.bag.push(item);
  f.queue.push({ kind: 'grabbed', id, what });
  return true;
}

const canHelp = (f: Flight, helper: CharacterId, other: CharacterId): boolean => {
  const by = f.friends[helper];
  return !!by && f.friends[other]?.state === 'down' && aboard(f, by) && distance(by.pos, spotOf(f, other)) <= HELP_RANGE;
};

export function help(f: Flight, id: CharacterId, other: CharacterId | null): boolean {
  const friend = f.friends[id];
  if (!friend || (other !== null && !canHelp(f, id, other))) return false;
  friend.helping = other;
  return true;
}

function setHealth(f: Flight, id: CharacterId, health: number, out: FlightEffect[]) {
  const friend = f.friends[id]!;
  if (friend.health === health) return;
  friend.health = health;
  out.push({ kind: 'health', id, health });
}

function place(f: Flight, id: CharacterId, pos: Vec3, out: FlightEffect[]) {
  f.friends[id]!.pos = pos;
  out.push({ kind: 'place', id, pos });
}

function getUp(f: Flight, id: CharacterId, out: FlightEffect[]) {
  const friend = f.friends[id]!;
  Object.assign(friend, { state: 'up', help: 0, solo: null, pos: spotOf(f, id) });
  setHealth(f, id, UP_HEALTH, out);
  out.push({ kind: 'up', id });
}

function emptyBag(friend: Friend) {
  for (const item of friend.bag) item.state = 'lying';
  friend.bag = [];
}

function handOver(f: Flight, by: CharacterId, out: FlightEffect[]) {
  const friend = f.friends[by]!;
  for (const item of friend.bag) {
    item.state = 'back';
    if (item.owner === null) {
      if (!isStop(f)) continue;
      f.length += GAS_SECONDS;
      out.push({ kind: 'gas', by });
      continue;
    }
    friend.fetched += 1;
    out.push({ kind: 'back', thing: item.id, owner: item.owner, garment: item.garment!, by });
    out.push({ kind: 'happiness', id: item.owner, amount: HOME_HAPPINESS });
  }
  friend.bag = [];
}

// Returns whether anybody left.
function presence(f: Flight, friends: readonly FlightFriend[], out: FlightEffect[]): boolean {
  const ids = friends.map((x) => x.id);
  const gone = f.present.filter((id) => !ids.includes(id));
  // Whoever is not in the first step is as good as gone.
  const absent = f.started ? gone : f.items.flatMap((i) => (i.owner && !ids.includes(i.owner) ? [i.owner] : []));
  for (const id of gone) {
    emptyBag(f.friends[id]!);
    delete f.friends[id];
    if (f.burner === id) f.burner = null;
  }
  if (absent.length > 0) {
    f.items = f.items.filter((i) => i.owner === null || !absent.includes(i.owner));
    for (const friend of Object.values(f.friends)) friend.bag = friend.bag.filter((i) => f.items.includes(i));
  }
  f.present = ids;
  for (const { id, pos, grounded, health } of friends) {
    let friend = f.friends[id];
    if (!friend) {
      friend = f.friends[id] = { pos, grounded, health, state: 'up', t: 0, doomed: false, bag: [], slot: 0, helping: null, help: 0, solo: null, out: 0, falls: 0, fetched: 0 };
      if (health < TEA_HEALTH) setHealth(f, id, TEA_HEALTH, out);
      place(f, id, isTipped(f) ? sandSpot(f, id) : spotOf(f, id), out);
    } else {
      friend.grounded = grounded;
      friend.pos = flightPose(f, id)?.pos ?? pos;
    }
  }
  return gone.length > 0;
}

function fall(f: Flight, id: CharacterId, out: FlightEffect[]) {
  const friend = f.friends[id]!;
  out.push({ kind: 'fall', id });
  friend.falls += 1;
  setHealth(f, id, Math.max(0, friend.health - FALL_HEALTH), out);
  emptyBag(friend);
  if (id === 'huu') out.push({ kind: 'phrase', id });
  Object.assign(friend, { state: 'chute', t: 0, doomed: friend.health <= 0, helping: null });
  if (f.burner === id) f.burner = null;
}

function land(f: Flight, id: CharacterId, out: FlightEffect[]) {
  const friend = f.friends[id]!;
  friend.state = 'up';
  place(f, id, spotOf(f, id), out);
  friend.grounded = true;
  // What is carried by parachute counts on landing.
  handOver(f, id, out);
  if (!friend.doomed) return;
  friend.doomed = false;
  if (isCalm(f)) {
    setHealth(f, id, UP_HEALTH, out);
    return;
  }
  friend.state = 'down';
  out.push({ kind: 'down', id });
}

function helping(f: Flight, dt: number, out: FlightEffect[]) {
  for (const id of f.present) {
    const friend = f.friends[id]!;
    if (friend.helping && !canHelp(f, id, friend.helping)) friend.helping = null;
  }
  for (const id of f.present) {
    const friend = f.friends[id]!;
    if (friend.state !== 'down') continue;
    friend.help = f.present.some((by) => f.friends[by]!.helping === id) ? friend.help + dt : 0;
    if (friend.solo !== null) friend.solo += dt;
    if (friend.help >= HELP_SECONDS - EPS || (friend.solo ?? 0) >= SOLO_UP_SECONDS - EPS) getUp(f, id, out);
  }
}

function pilot(f: Flight, dt: number) {
  const friends = f.present.map((id) => f.friends[id]!);
  for (const friend of friends) friend.out = friend.state === 'up' && !aboard(f, friend) ? friend.out + dt : 0;
  if (friends.some((friend) => aboard(f, friend))) {
    f.emptyFor = 0;
    return;
  }
  f.emptyFor += dt;
  if (f.emptyFor < PILOT_WAIT - EPS || f.burn) return;
  const stop = FLIGHT_STOPS[f.stop]!;
  const waiting = friends
    .filter((friend) => friend.out > 0 && friend.grounded)
    .map((friend) => ({ out: friend.out, place: stop.places.find((p) => p.id === placeAt(stop, basketY(f), friend.pos)) }))
    .filter((w) => w.place)
    .sort((a, b) => b.out - a.out)[0];
  if (waiting && waiting.place!.level !== f.level) startBurn(f, waiting.place!.level > f.level ? 1 : -1, 'pilot');
}

function enter(f: Flight, part: FlightPart, out: FlightEffect[]) {
  const from = basketY(f);
  f.part = part;
  f.t = 0;
  f.burn = null;
  f.emptyFor = 0;
  out.push({ kind: 'part', part });
  const friends = () => f.present.map((id) => [id, f.friends[id]!] as const);
  if (isStop(f)) {
    f.stop = Number(part.slice(4)) - 1;
    f.level = FLIGHT_STOPS[f.stop]!.start;
    f.length = (f.present.length <= 2 ? STOP_SECONDS_FEW : STOP_SECONDS) - (f.late && f.stop === 0 ? LATE_PENALTY : 0);
    f.hornArmed = true;
    for (const [id, friend] of friends()) {
      friend.out = 0;
      if (f.stop > 0 && friend.state !== 'down' && !friend.doomed) setHealth(f, id, Math.max(friend.health, Math.min(PLAYER_MAX_HEALTH, friend.health + RIDE_HEALTH)), out);
    }
  } else if (part.startsWith('ride')) {
    f.length = RIDE_SECONDS;
    f.level = FLIGHT_STOPS[f.stop + 1]!.start;
    f.glide = { from, to: levelY(f.level) };
  } else if (part === 'sunrise') {
    f.length = SUNRISE_SECONDS;
    f.level = 0;
    f.glide = { from, to: 0 };
    f.burner = null;
    for (const [id, friend] of friends()) if (friend.state === 'down') getUp(f, id, out);
  } else {
    f.length = BOARD_SECONDS;
    const board = flightBoard(f);
    const things = f.items.filter((i) => i.owner !== null);
    const back = things.filter((i) => i.state === 'back').length;
    const amount = back === things.length ? REWARD_ALL : back * 2 >= things.length ? REWARD_HALF : 0;
    if (amount > 0) for (const id of Object.keys(board.friends) as CharacterId[]) out.push({ kind: 'happiness', id, amount });
    out.push({ kind: 'board' });
  }
}

// At zero: what is left behind is lost, and who is outside is given a lift, or a parachute after the last stop.
function leave(f: Flight, out: FlightEffect[]) {
  for (const item of f.items) if (item.stop === f.stop && item.state === 'lying') item.state = 'lost';
  const last = f.stop === FLIGHT_STOPS.length - 1;
  let slot = 0;
  for (const id of f.present) {
    const friend = f.friends[id]!;
    if (friend.state !== 'up' || aboard(f, friend)) continue;
    friend.helping = null;
    if (f.burner === id) f.burner = null;
    if (last) {
      Object.assign(friend, { state: 'chute', t: 0 });
      continue;
    }
    Object.assign(friend, { state: 'lift', slot: slot++ });
    for (const item of friend.bag) Object.assign(item, { stop: f.stop + 1, place: FLIGHT_STOPS[f.stop + 1]!.arrival });
    out.push({ kind: 'left', id });
  }
}

function stepPart(f: Flight, dt: number, out: FlightEffect[]) {
  const passed = (at: number) => f.t - dt < at - EPS && f.t >= at - EPS;
  if (isStop(f)) {
    const left = f.length - f.t;
    if (left > HORN_AT + EPS) f.hornArmed = true;
    else if (f.hornArmed && left > EPS) {
      f.hornArmed = false;
      out.push({ kind: 'horn' });
    }
    if (left > EPS) return;
    for (const id of f.present) if (aboard(f, f.friends[id]!)) handOver(f, id, out);
    // A bottle that was in the air at zero still counts.
    if (f.length - f.t > EPS) return;
    leave(f, out);
  } else if (f.part === 'sunrise') {
    if (passed(PHOTO_AT)) out.push({ kind: 'photo' });
    if (passed(TOUCHDOWN_AT)) out.push({ kind: 'touchdown' });
    // Out before the basket tips over.
    if (passed(TIP_AT)) {
      for (const id of f.present) {
        f.friends[id]!.state = 'up';
        place(f, id, sandSpot(f, id), out);
      }
    }
  }
  if (f.t < f.length - EPS) return;
  if (f.part === 'board') {
    f.over = true;
    out.push({ kind: 'done' });
    return;
  }
  enter(f, PARTS[PARTS.indexOf(f.part) + 1]!, out);
}

// Settles who is down: all get up, the lone friend starts to, or the day is lost.
function downed(f: Flight, someoneLeft: boolean, out: FlightEffect[]) {
  if (isCalm(f) || f.present.length === 0) return;
  const friends = f.present.map((id) => f.friends[id]!);
  // Who falls with no health left is as good as down for those who stay.
  if (someoneLeft && friends.every((friend) => friend.state === 'down' || friend.doomed)) {
    f.present.forEach((id, i) => {
      if (friends[i]!.state === 'down') return getUp(f, id, out);
      friends[i]!.doomed = false;
      setHealth(f, id, UP_HEALTH, out);
    });
    return;
  }
  if (!friends.every((friend) => friend.state === 'down')) return;
  if (friends.length === 1) {
    if (friends[0]!.solo !== null) return;
    if (!f.soloUsed) {
      f.soloUsed = true;
      friends[0]!.solo = 0;
      return;
    }
  }
  f.over = true;
  out.push({ kind: 'lost' });
}

export interface FlightStash {
  id: CharacterId;
  part: FlightPart;
  friend: Friend;
  items: FlightItem[];
}

// What the flight has of a friend whose page is going, to give it back if he returns.
export function stashFriend(f: Flight, id: CharacterId): FlightStash | null {
  const friend = f.friends[id];
  if (!friend) return null;
  return { id, part: f.part, friend: { ...friend, pos: { ...friend.pos }, bag: [], helping: null, help: 0 }, items: f.items.filter((i) => i.owner === id).map((i) => ({ ...i })) };
}

// Where a friend who is back is to be set down: the world has put him at y 0, which the basket may be well above.
function returnSpot(f: Flight, stash: FlightStash): Vec3 {
  if (isTipped(f)) return sandSpot(f, stash.id);
  // His own place counts only on a balloon of the stop he left, which has not moved since.
  const stop = FLIGHT_STOPS[f.stop]!;
  const place = isStop(f) && stash.part === f.part ? placeAt(stop, basketY(f), stash.friend.pos) : null;
  return place !== null && place !== '@' ? { ...stash.friend.pos } : spotOf(f, stash.id);
}

// Takes him back into the flight and says where he is to be; one never taken off it is only placed.
export function restoreFriend(f: Flight, stash: FlightStash): Vec3 {
  const { id } = stash;
  const present = f.friends[id];
  if (present) {
    const pose = flightPose(f, id);
    if (pose) return pose.pos;
    present.pos = returnSpot(f, stash);
    return present.pos;
  }
  // Stops before this one have been left.
  const behind = isCalm(f) ? FLIGHT_STOPS.length : f.part === 'takeoff' || isStop(f) ? f.stop : f.stop + 1;
  for (const item of stash.items) {
    const state = item.state === 'back' ? 'back' : item.stop < behind ? 'lost' : 'lying';
    f.items.push({ ...item, state });
  }
  const same = stash.part === f.part;
  const kept = stash.friend;
  const down = !isCalm(f) && kept.state === 'down';
  const friend: Friend = { ...kept, pos: { ...kept.pos }, bag: [], state: down ? 'down' : same ? kept.state : 'up', out: 0 };
  if (!same) Object.assign(friend, { t: 0, doomed: false });
  f.friends[id] = friend;
  f.present.push(id);
  if (friend.state === 'up') friend.pos = returnSpot(f, stash);
  return flightPose(f, id)?.pos ?? friend.pos;
}

export function stepFlight(f: Flight, dt: number, friends: readonly FlightFriend[]): FlightEffect[] {
  const out: FlightEffect[] = [];
  if (f.over) return out;
  const someoneLeft = presence(f, friends, out);
  if (!f.started) {
    f.started = true;
    out.unshift({ kind: 'part', part: f.part });
  }
  out.push(...f.queue.splice(0));
  for (const id of f.present) {
    const friend = f.friends[id]!;
    if (isStop(f) && friend.state === 'up' && friend.pos.y < FALL_LINE) fall(f, id, out);
    if (friend.grounded && aboard(f, friend)) handOver(f, id, out);
  }
  if (f.burner && !aboard(f, f.friends[f.burner]!)) f.burner = null;
  helping(f, dt, out);
  if (isStop(f)) pilot(f, dt);
  out.push(...f.queue.splice(0));
  f.t += dt;
  if (f.burn) {
    f.burn.t += dt;
    if (f.burn.t >= BURN_WARN + BURN_MOVE - EPS) {
      f.level += f.burn.way;
      f.burn = null;
    }
  }
  for (const id of f.present) {
    const friend = f.friends[id]!;
    if (friend.state === 'chute') {
      friend.t += dt;
      if (friend.t >= CHUTE_SECONDS - EPS) land(f, id, out);
    } else if (friend.state === 'lift' && isStop(f) && f.t >= LIFT_DELAY - EPS) {
      friend.state = 'up';
      friend.grounded = true;
      place(f, id, liftSpot(f, friend.slot), out);
      out.push({ kind: 'arrived', id });
    }
  }
  stepPart(f, dt, out);
  downed(f, someoneLeft, out);
  const here = (id: string) => (f.present as string[]).includes(id);
  return out.filter((e) => (!('id' in e) || here(e.id)) && (!('by' in e) || e.by === 'pilot' || here(e.by!)));
}

const missingOf = (f: Flight, id: CharacterId): Garment[] => GARMENTS.filter((garment) => f.items.some((i) => i.owner === id && i.garment === garment && i.state !== 'back'));

export function flightView(f: Flight, viewer: CharacterId): FlightView {
  const stop = FLIGHT_STOPS[f.stop]!;
  const eye = f.friends[viewer] ? posOf(f, viewer) : null;
  const seen = isStop(f)
    ? f.items.filter((i) => i.state === 'lying' && i.stop === f.stop && (f.burner === viewer || (eye !== null && distance(eye, placePos(placeOf(stop, i.place))) <= SEE_RANGE)))
    : [];
  const friends: FlightView['friends'] = {};
  for (const id of f.present) {
    const friend = f.friends[id]!;
    const left =
      friend.state === 'chute' ? CHUTE_SECONDS - friend.t
      : friend.state === 'lift' ? (f.part.startsWith('ride') ? RIDE_SECONDS - f.t : -f.t) + LIFT_DELAY
      : friend.solo !== null ? SOLO_UP_SECONDS - friend.solo
      : 0;
    friends[id] = {
      state: friend.state,
      left: Math.max(0, left),
      help: Math.min(1, friend.help / HELP_SECONDS),
      health: friend.health,
      falls: friend.falls,
      missing: missingOf(f, id),
      bag: friend.bag.map((i) => (i.owner === null ? 'gas' : { id: i.id, owner: i.owner, garment: i.garment! })),
    };
  }
  return {
    part: f.part,
    left: Math.max(0, f.length - f.t),
    stop: f.stop + 1,
    level: f.level,
    basketY: basketY(f),
    burn: f.burn ? { way: f.burn.way, by: f.burn.by, warn: f.burn.t < BURN_WARN - EPS } : null,
    burner: f.burner,
    friends,
    things: seen.flatMap((i) => (i.owner === null ? [] : [{ id: i.id, owner: i.owner, garment: i.garment!, place: i.place, level: placeOf(stop, i.place).level }])),
    gas: seen.filter((i) => i.owner === null).map((i) => ({ place: i.place, level: placeOf(stop, i.place).level })),
    absent: f.present.some((id) => f.friends[id]!.state === 'lift') ? [liftStop(f).arrival] : [],
    drift: { part: f.part, t: f.t },
  };
}

export function flightBoard(f: Flight): FlightBoard {
  const friends: FlightBoard['friends'] = {};
  for (const id of f.present) friends[id] = { fetched: f.friends[id]!.fetched, falls: f.friends[id]!.falls, missing: missingOf(f, id) };
  const fewest = Math.min(...f.present.map((id) => friends[id]!.missing.length));
  const most = Math.max(0, ...f.present.map((id) => friends[id]!.falls));
  return {
    friends,
    bestDressed: f.present.filter((id) => friends[id]!.missing.length === fewest),
    mostAir: most > 0 ? f.present.filter((id) => friends[id]!.falls === most) : [],
  };
}
