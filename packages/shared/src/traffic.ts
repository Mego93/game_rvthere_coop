import { PLAYER_RADIUS, TICK_DT } from './constants';
import { GROUP_ANIMAL, GROUP_TRAFFIC, GROUP_WORLD, groups } from './groups';
import { groundHeightBelow } from './groundProbe';
import { AXIS_Y, quatFromAxisAngle, rotate, vec3, type Quat, type Vec3 } from './math';
import type { Rapier, RapierWorld, RigidBody } from './rapier';

export type TrafficKind = 'car' | 'scooter' | 'carriage';

export interface TrafficLane {
  id: string;
  // Ground points in driving order; a closed lane joins the last to the first.
  points: [x: number, z: number][];
  closed: boolean;
  kind: TrafficKind;
  // m/s.
  speed: number;
  // `at` (m along this lane) is where it gives way to the lanes `to` while one of their vehicles is between `from` and `until` (m along that lane).
  yields: { at: number; to: string[]; from: number; until: number }[];
}

export interface TrafficSnapshot {
  id: string;
  kind: TrafficKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  honk?: true;
  hit?: true;
}

export const TRAFFIC_COUNT: Readonly<Record<TrafficKind, number>> = { car: 14, scooter: 7, carriage: 3 };
export const TRAFFIC_HALF: Readonly<Record<TrafficKind, Vec3>> = { car: vec3(0.9, 0.75, 2.2), scooter: vec3(0.35, 0.7, 0.9), carriage: vec3(0.9, 1, 2.3) };
export const TRAFFIC_TIME_GAP = 1.2;
export const TRAFFIC_REST_GAP = 2;
export const HONK_AFTER = 2;
export const HONK_EVERY = 4;
export const TRAFFIC_BLOCKED_SECONDS = 20;
export const UNSEEN_NEAR = 60;
export const UNSEEN_FACING = 120;
export const HIT_STOP = 3;
export const TRAFFIC_SEND_RADIUS = 150;
// Snapshots between two tellings of a vehicle far from everyone (2 Hz).
export const TRAFFIC_FAR_EVERY = 10;

const ACCEL = 2.5;
const BRAKE = 9;
const YIELD_BRAKE = 3;
// m ahead of the front that is watched, beyond the gap the speed asks for.
const LOOK_BEYOND = 8;
// s of waiting at a line after which the others are made to give way.
const CLAIM_AFTER = 5;
const CLAIM_REACH = 20;
// m/s of the one that goes first out of a ring of vehicles each waiting for the next.
const CREEP = 2;
const STANDING = 0.5;
const SIDE_CLEAR = 0.1;
// m the car may move in a tick before it counts as put somewhere else, and how close that clears the traffic.
const JUMPED = 8;
const CLEARED = 14;
// The horn is told for this long, so a snapshot sees it.
const HONK_SHOWN = 0.5;
const HIT_SPEED = 1.5;
const FRIEND_HIT_SPEED = 2;

export interface TrafficFriend {
  id: string;
  pos: Vec3;
  yaw: number;
  onFoot: boolean;
}

export interface TrafficCar {
  pos: Vec3;
  rot: Quat;
  linvel: Vec3;
  half: Vec3;
}

export interface TrafficInput {
  vehicle: TrafficCar | null;
  friends: readonly TrafficFriend[];
}

export interface TrafficHit {
  playerId: string;
  id: string;
  pos: Vec3;
  vx: number;
  vz: number;
  speed: number;
}

export interface Traffic {
  // Moves everyone by one tick: call before the physics world steps.
  step(input: TrafficInput): { honks: Vec3[]; hits: TrafficHit[] };
  // After the physics step, with the car's velocity of before it: those it ran into stop and sound their horns, at the places returned.
  struck(vehicle: TrafficCar): Vec3[];
  snapshot(): TrafficSnapshot[];
  // Tests only.
  debug(): { id: string; lane: string; s: number; speed: number; x: number; z: number; stopped: number; yielding: number }[];
}

interface Path {
  lane: TrafficLane;
  starts: number[];
  length: number;
}

function pathOf(lane: TrafficLane): Path {
  const count = lane.points.length - (lane.closed ? 0 : 1);
  const starts = [0];
  for (let i = 0; i < count; i++) {
    const [ax, az] = lane.points[i]!;
    const [bx, bz] = lane.points[(i + 1) % lane.points.length]!;
    starts.push(starts[i]! + Math.hypot(bx - ax, bz - az));
  }
  return { lane, starts, length: starts[count]! };
}

const mod = (value: number, length: number): number => ((value % length) + length) % length;

function pointAt(path: Path, s: number): { x: number; z: number } {
  const at = mod(s, path.length);
  let low = 0;
  let high = path.starts.length - 2;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (path.starts[mid]! <= at) low = mid;
    else high = mid - 1;
  }
  const [ax, az] = path.lane.points[low]!;
  const [bx, bz] = path.lane.points[(low + 1) % path.lane.points.length]!;
  const t = (at - path.starts[low]!) / (path.starts[low + 1]! - path.starts[low]! || 1);
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t };
}

interface Entry {
  id: string;
  path: Path;
  s: number;
  speed: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  body: RigidBody;
  stopped: number;
  blocked: number;
  sinceHonk: number;
  honk: number;
  hit: number;
  touching: boolean;
  // s since it first stopped at a line; 0 away from one.
  yielding: number;
  // The vehicle it is waiting for, if it is one.
  waitsFor: number;
}

// A round obstacle on the ground: a vehicle is up to three of them along its length.
interface Circle {
  x: number;
  z: number;
  r: number;
  // Index of the vehicle, -1 for the car or a friend.
  of: number;
}

function circlesOf(x: number, z: number, yaw: number, half: Vec3, of: number): Circle[] {
  const r = half.x;
  const reach = Math.max(0, half.z - r);
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  return (reach > 0 ? [-reach, 0, reach] : [0]).map((d) => ({ x: x + fx * d, z: z + fz * d, r, of }));
}

// mulberry32
function randomOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const unseen = (x: number, z: number, friends: readonly TrafficFriend[]): boolean =>
  friends.every((friend) => {
    const dx = x - friend.pos.x;
    const dz = z - friend.pos.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= UNSEEN_NEAR) return false;
    // Facing it: within 60 degrees either side.
    return distance > UNSEEN_FACING || (-Math.sin(friend.yaw) * dx - Math.cos(friend.yaw) * dz) / distance < 0.5;
  });

// How many of each kind drive each lane: by the lanes' lengths, the remainders to the largest.
function shares(paths: Path[]): { path: Path; s: number }[] {
  return (Object.keys(TRAFFIC_COUNT) as TrafficKind[]).flatMap((kind) => {
    const own = paths.filter((path) => path.lane.kind === kind);
    const total = own.reduce((sum, path) => sum + path.length, 0);
    if (total === 0) return [];
    const exact = own.map((path) => (TRAFFIC_COUNT[kind] * path.length) / total);
    const count = exact.map(Math.floor);
    const rest = exact.map((value, i) => [value - count[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; count.reduce((sum, n) => sum + n, 0) < TRAFFIC_COUNT[kind]; k++) count[rest[k]![1]]! += 1;
    return own.flatMap((path, i) => Array.from({ length: count[i]! }, (_, n) => ({ path, s: (n * path.length) / count[i]! })));
  });
}

// The traffic of the server's world. `placed` (tests only) puts exactly these vehicles instead of the 24.
export function createTraffic(rapier: Rapier, physics: RapierWorld, lanes: readonly TrafficLane[], seed: number, placed?: readonly { lane: string; s: number }[]): Traffic {
  const paths = lanes.map(pathOf);
  const byId = new Map(paths.map((path) => [path.lane.id, path]));
  const random = randomOf(seed);
  const shapes = new Map<TrafficKind, InstanceType<Rapier['Cuboid']>>();
  const shapeOf = (kind: TrafficKind) => {
    let shape = shapes.get(kind);
    if (!shape) {
      const half = TRAFFIC_HALF[kind];
      shape = new rapier.Cuboid(half.x, half.y, half.z);
      shapes.set(kind, shape);
    }
    return shape;
  };
  let carShape: InstanceType<Rapier['Cuboid']> | null = null;
  let lastCar: Vec3 | null = null;
  // The car of the first step may have been set down on top of someone.
  let stepped = false;

  const yawAt = (path: Path, s: number): number => {
    const a = pointAt(path, s - 1.5);
    const b = pointAt(path, s + 1.5);
    return Math.atan2(-(b.x - a.x), -(b.z - a.z));
  };

  const locate = (entry: Entry): void => {
    const at = pointAt(entry.path, entry.s);
    const half = TRAFFIC_HALF[entry.path.lane.kind];
    const ground = groundHeightBelow(rapier, physics, at.x, at.z, entry.y + 3, 12) ?? entry.y - half.y;
    entry.x = at.x;
    entry.z = at.z;
    entry.y = ground + half.y;
    entry.yaw = yawAt(entry.path, entry.s);
  };

  // Puts it somewhere at once, rather than driving it there.
  const putAt = (entry: Entry, s: number): void => {
    entry.s = s;
    // Above any ground it can stand on, within reach of the ray.
    entry.y = 8;
    locate(entry);
    entry.body.setTranslation(vec3(entry.x, entry.y, entry.z), true);
    entry.body.setRotation(quatFromAxisAngle(AXIS_Y, entry.yaw), true);
    entry.speed = 0;
    entry.stopped = 0;
    entry.blocked = 0;
    entry.yielding = 0;
    entry.hit = 0;
    entry.touching = false;
    entry.waitsFor = -1;
  };

  const starts = placed
    ? placed.map(({ lane, s }) => ({ path: byId.get(lane)!, s }))
    : (() => {
        const offset = paths.map((path) => random() * path.length);
        const taken: { x: number; z: number }[] = [];
        return shares(paths).map(({ path, s }) => {
          let at = s + offset[paths.indexOf(path)]!;
          // Lanes share streets: move on until clear of those already there.
          for (let tries = 0; tries < 60 && taken.some((p) => Math.hypot(p.x - pointAt(path, at).x, p.z - pointAt(path, at).z) < 14); tries++) at += 7;
          taken.push(pointAt(path, at));
          return { path, s: mod(at, path.length) };
        });
      })();

  const entries: Entry[] = starts.map(({ path, s }, i) => {
    const half = TRAFFIC_HALF[path.lane.kind];
    const body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased());
    physics.createCollider(rapier.ColliderDesc.cuboid(half.x, half.y, half.z).setCollisionGroups(groups(GROUP_ANIMAL | GROUP_TRAFFIC, GROUP_WORLD)), body);
    const entry: Entry = { id: `t${i}`, path, s, speed: 0, x: 0, y: 0, z: 0, yaw: 0, body, stopped: 0, blocked: 0, sinceHonk: HONK_EVERY, honk: 0, hit: 0, touching: false, yielding: 0, waitsFor: -1 };
    putAt(entry, s);
    return entry;
  });

  // Puts a vehicle on a stretch of its lane that nobody sees and nothing stands on; false when there is none this time.
  const comeBack = (entry: Entry, friends: readonly TrafficFriend[], car: Vec3 | null): boolean => {
    for (let tries = 0; tries < 20; tries++) {
      const s = random() * entry.path.length;
      const at = pointAt(entry.path, s);
      if (!unseen(at.x, at.z, friends) || (car && Math.hypot(at.x - car.x, at.z - car.z) < 25)) continue;
      if (entries.some((other) => other !== entry && Math.hypot(other.x - at.x, other.z - at.z) < 15)) continue;
      putAt(entry, s);
      return true;
    }
    return false;
  };

  // The nearest thing on the lane ahead: m of free road from the front, and what it is.
  const ahead = (index: number, circles: readonly Circle[], ignore: number): { gap: number; of: number | null } => {
    const entry = entries[index]!;
    const half = TRAFFIC_HALF[entry.path.lane.kind];
    const look = TRAFFIC_REST_GAP + TRAFFIC_TIME_GAP * entry.path.lane.speed + LOOK_BEYOND;
    const reach = half.z + look + 3;
    const near = circles.filter((c) => c.of !== index && (c.of < 0 || c.of !== ignore) && Math.abs(c.x - entry.x) <= reach && Math.abs(c.z - entry.z) <= reach);
    if (near.length === 0) return { gap: Infinity, of: null };
    const hitAt = (d: number): Circle | undefined => {
      const at = pointAt(entry.path, entry.s + half.z + d);
      return near.find((c) => Math.hypot(c.x - at.x, c.z - at.z) <= c.r + half.x + SIDE_CLEAR);
    };
    for (let d = 0; d <= look; d += 0.5) {
      const found = hitAt(d);
      if (!found) continue;
      // Closer to where it begins, so that the speed behind a leader does not jump.
      let [low, high] = [Math.max(0, d - 0.5), d];
      for (let i = 0; i < 6; i++) {
        const mid = (low + high) / 2;
        if (hitAt(mid)) high = mid;
        else low = mid;
      }
      // The sample reaches the thing that much before the front does.
      return { gap: high + half.x + SIDE_CLEAR, of: found.of };
    }
    return { gap: Infinity, of: null };
  };

  // The vehicle of a lane in `to` that is between `from` and `until`.
  const inStretch = (self: Entry, to: readonly string[], from: number, until: number): number =>
    entries.findIndex((other) => {
      if (other === self || !to.includes(other.path.lane.id)) return false;
      return mod(other.s - from, other.path.length) <= until - from;
    });

  return {
    step({ vehicle, friends }) {
      const honks: Vec3[] = [];
      const hits: TrafficHit[] = [];
      if (vehicle && (!stepped || (lastCar !== null && Math.hypot(vehicle.pos.x - lastCar.x, vehicle.pos.z - lastCar.z) > JUMPED))) {
        // Backed up along its lane until clear of the car and of the others, so that nothing is set down inside anything.
        for (const entry of entries) {
          if (Math.hypot(entry.x - vehicle.pos.x, entry.z - vehicle.pos.z) >= CLEARED) continue;
          for (let back = 6; back < entry.path.length; back += 6) {
            const s = mod(entry.s - back, entry.path.length);
            const at = pointAt(entry.path, s);
            if (Math.hypot(at.x - vehicle.pos.x, at.z - vehicle.pos.z) < CLEARED) continue;
            if (entries.some((other) => other !== entry && Math.hypot(other.x - at.x, other.z - at.z) < 6)) continue;
            putAt(entry, s);
            break;
          }
        }
      }
      lastCar = vehicle ? vec3(vehicle.pos.x, vehicle.pos.y, vehicle.pos.z) : null;
      stepped = true;

      const circles: Circle[] = entries.flatMap((e, i) => circlesOf(e.x, e.z, e.yaw, TRAFFIC_HALF[e.path.lane.kind], i));
      if (vehicle) {
        const forward = rotate(vehicle.rot, vec3(0, 0, -1));
        circles.push(...circlesOf(vehicle.pos.x, vehicle.pos.z, Math.atan2(-forward.x, -forward.z), vehicle.half, -1));
      }
      for (const friend of friends) if (friend.onFoot) circles.push({ x: friend.pos.x, z: friend.pos.z, r: PLAYER_RADIUS, of: -1 });

      // Those who have waited long make the others stop short of the stretch they need.
      const claims = entries.flatMap((entry) =>
        entry.yielding < CLAIM_AFTER ? [] : entry.path.lane.yields.filter((y) => mod(y.at - entry.s - TRAFFIC_HALF[entry.path.lane.kind].z, entry.path.length) < 1),
      );

      // Where the lines of waiting close on themselves, the first of the ring goes.
      const goes = new Set<number>();
      entries.forEach((entry, i) => {
        let at = entry.waitsFor;
        for (let n = 0; at >= 0 && n < entries.length; n++) {
          if (at === i) {
            goes.add(i);
            break;
          }
          if (at < i) break;
          at = entries[at]!.waitsFor;
        }
      });

      const moves = entries.map((entry, i) => {
        const lane = entry.path.lane;
        const half = TRAFFIC_HALF[lane.kind];
        const ignored = goes.has(i) ? entry.waitsFor : -1;
        const { gap, of } = ahead(i, circles, ignored);
        const front = entry.s + half.z;

        // m to the nearest line it must stop at.
        let line = Infinity;
        let holder = -1;
        const stopAt = (distance: number, waited: number) => {
          // Past it already, or too close to stop before it.
          if (distance > entry.path.length / 2 || distance < (entry.speed * entry.speed) / (2 * BRAKE) - 0.5) return;
          if (distance < line) {
            line = distance;
            holder = waited;
          }
        };
        let atLine = false;
        for (const y of lane.yields) {
          const distance = mod(y.at - front, entry.path.length);
          if (distance < 1) atLine = true;
          if (distance > 15) continue;
          const other = inStretch(entry, y.to, y.from, y.until);
          if (other >= 0 && other !== ignored) stopAt(distance, other);
        }
        if (entry.yielding < CLAIM_AFTER) {
          for (const claim of claims) {
            if (!claim.to.includes(lane.id)) continue;
            const distance = mod(claim.from - 3.5 - front, entry.path.length);
            if (distance <= CLAIM_REACH) stopAt(distance, -1);
          }
        }

        let target = lane.speed;
        target = Math.min(target, gap <= TRAFFIC_REST_GAP ? 0 : (gap - TRAFFIC_REST_GAP) / TRAFFIC_TIME_GAP);
        target = Math.min(target, line < 0.2 ? 0 : Math.sqrt(2 * YIELD_BRAKE * line));
        // Come to a stand instead of creeping up for ever.
        if (target < STANDING) target = 0;
        if (ignored >= 0) target = Math.min(lane.speed, CREEP);
        let speed = target > entry.speed ? Math.min(target, entry.speed + ACCEL * TICK_DT) : Math.max(target, entry.speed - BRAKE * TICK_DT);
        // Never into another vehicle or past a line; a person or the car can step in closer than it can stop.
        if (of !== null && of >= 0 && ignored < 0) speed = Math.min(speed, Math.max(0, gap - 0.5) / TICK_DT);
        speed = Math.min(speed, line / TICK_DT);
        if (entry.hit > 0) speed = 0;

        const still = speed < 0.1;
        const waitsFor = !still ? -1 : line < 0.5 && holder >= 0 ? holder : of !== null && of >= 0 && gap <= TRAFFIC_REST_GAP + 1 ? of : -1;
        const yielding = entry.yielding > 0 ? (atLine || line < 1 ? entry.yielding + TICK_DT : 0) : still && line < 1 ? TICK_DT : 0;
        const obstructed = still && of !== null && gap <= TRAFFIC_REST_GAP + 1;
        return { speed, waitsFor, yielding, obstructed };
      });

      entries.forEach((entry, i) => {
        const { speed, waitsFor, yielding, obstructed } = moves[i]!;
        entry.speed = speed;
        entry.waitsFor = waitsFor;
        entry.yielding = yielding;
        entry.stopped = speed < 0.1 ? entry.stopped + TICK_DT : 0;
        entry.blocked = obstructed ? entry.blocked + TICK_DT : 0;
        entry.sinceHonk += TICK_DT;
        entry.honk = Math.max(0, entry.honk - TICK_DT);
        entry.hit = Math.max(0, entry.hit - TICK_DT);
        if (entry.blocked >= HONK_AFTER && entry.sinceHonk >= HONK_EVERY - 1e-9) {
          entry.sinceHonk = 0;
          entry.honk = HONK_SHOWN;
          honks.push(vec3(entry.x, entry.y, entry.z));
        }
        if (speed > 0) {
          entry.s = mod(entry.s + speed * TICK_DT, entry.path.length);
          locate(entry);
          entry.body.setNextKinematicTranslation(vec3(entry.x, entry.y, entry.z));
          entry.body.setNextKinematicRotation(quatFromAxisAngle(AXIS_Y, entry.yaw));
        }
        if (entry.stopped >= TRAFFIC_BLOCKED_SECONDS && unseen(entry.x, entry.z, friends)) comeBack(entry, friends, vehicle?.pos ?? null);
      });

      // A friend on foot under a moving vehicle.
      for (const friend of friends) {
        if (!friend.onFoot) continue;
        for (const entry of entries) {
          if (entry.speed <= FRIEND_HIT_SPEED) continue;
          const half = TRAFFIC_HALF[entry.path.lane.kind];
          const dx = friend.pos.x - entry.x;
          const dz = friend.pos.z - entry.z;
          const [fx, fz] = [-Math.sin(entry.yaw), -Math.cos(entry.yaw)];
          if (Math.abs(dx * fx + dz * fz) > half.z + PLAYER_RADIUS || Math.abs(dx * -fz + dz * fx) > half.x + PLAYER_RADIUS || Math.abs(friend.pos.y - (entry.y - half.y)) > 2) continue;
          hits.push({ playerId: friend.id, id: entry.id, pos: vec3(entry.x, entry.y, entry.z), vx: fx * entry.speed, vz: fz * entry.speed, speed: entry.speed });
          entry.speed = 0;
          break;
        }
      }
      return { honks, hits };
    },

    struck(vehicle) {
      if (!carShape) carShape = new rapier.Cuboid(vehicle.half.x + 0.15, vehicle.half.y + 0.15, vehicle.half.z + 0.15);
      const out: Vec3[] = [];
      for (const entry of entries) {
        if (Math.abs(entry.x - vehicle.pos.x) > 8 || Math.abs(entry.z - vehicle.pos.z) > 8) {
          entry.touching = false;
          continue;
        }
        const touching = carShape.intersectsShape(vehicle.pos, vehicle.rot, shapeOf(entry.path.lane.kind), vec3(entry.x, entry.y, entry.z), quatFromAxisAngle(AXIS_Y, entry.yaw));
        const relative = Math.hypot(vehicle.linvel.x + Math.sin(entry.yaw) * entry.speed, vehicle.linvel.z + Math.cos(entry.yaw) * entry.speed);
        if (touching && !entry.touching && entry.hit === 0 && relative > HIT_SPEED) {
          entry.hit = HIT_STOP;
          entry.speed = 0;
          entry.honk = HONK_SHOWN;
          entry.sinceHonk = 0;
          out.push(vec3(entry.x, entry.y, entry.z));
        }
        entry.touching = touching;
      }
      return out;
    },

    snapshot() {
      const round = (value: number) => Math.round(value * 100) / 100 || 0;
      return entries.map((e) => ({
        id: e.id,
        kind: e.path.lane.kind,
        x: round(e.x),
        y: round(e.y),
        z: round(e.z),
        yaw: round(e.yaw),
        speed: round(e.speed),
        ...(e.honk > 0 ? { honk: true as const } : {}),
        ...(e.hit > 0 ? { hit: true as const } : {}),
      }));
    },

    debug: () => entries.map((e) => ({ id: e.id, lane: e.path.lane.id, s: e.s, speed: e.speed, x: e.x, z: e.z, stopped: e.stopped, yielding: e.yielding })),
  };
}

export interface TrafficFeed {
  // Who to put in this snapshot; `full` tells everyone.
  next(all: readonly TrafficSnapshot[], friends: readonly { x: number; z: number }[], full: boolean): TrafficSnapshot[];
}

// Rule 13, for the room, as sellerFeed does for the sellers: one per person told.
export function createTrafficFeed(): TrafficFeed {
  const told = new Map<string, TrafficSnapshot>();
  let calls = 0;
  return {
    next(all, friends, full) {
      calls += 1;
      if (full) told.clear();
      const out = all.filter((now) => {
        const last = told.get(now.id);
        if (!last || last.honk !== now.honk || last.hit !== now.hit) return true;
        if (last.x === now.x && last.y === now.y && last.z === now.z && last.yaw === now.yaw && last.speed === now.speed) return false;
        return calls % TRAFFIC_FAR_EVERY === 0 || friends.some((friend) => Math.hypot(friend.x - now.x, friend.z - now.z) <= TRAFFIC_SEND_RADIUS);
      });
      for (const entry of out) told.set(entry.id, entry);
      return out;
    },
  };
}
