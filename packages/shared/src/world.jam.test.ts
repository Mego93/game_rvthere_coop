import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { TICK_RATE } from './constants';
import type { BuiltCourse } from './course';
import { footOfBox, overlap, type Foot } from './courses/footprint';
import { jam } from './courses/jam';
import { JAM_SITES, JAM_WAY, jamFloor } from './courses/jamLayout';
import { quarter } from './courses/quarter';
import { JAM_MOVE_UP, jamPose } from './jamQueue';
import { quatFromAxisAngle, vec3, yawOf, type Pose } from './math';
import { NEUTRAL_INPUT, type InputFields } from './protocol';
import { TRAFFIC_HALF } from './traffic';
import { getVehicleConfig } from './vehicles';
import { createWorld, type World, type WorldEvent } from './world';

declare const console: { info(...args: unknown[]): void };
declare const performance: { now(): number };

const LODGY = getVehicleConfig('lodgy').halfExtents;
const SECOND = TICK_RATE;
const worlds: World[] = [];
beforeAll(async () => {
  await RAPIER.init();
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

function make(friends = 1, course: BuiltCourse = jam): World {
  const world = createWorld(RAPIER, { courseId: 'jam', vehicleId: 'lodgy', story: true, weather: 'rain', itemSeed: 5 }, course);
  worlds.push(world);
  for (let i = 1; i <= friends; i++) world.addPlayer(`p${i}`);
  return world;
}

const inputs = (by: Record<string, Partial<InputFields>> = {}) => new Map(Object.entries(by).map(([id, fields]) => [id, { ...NEUTRAL_INPUT, ...fields }]));
const run = (world: World, seconds: number, by: Record<string, Partial<InputFields>> = {}): WorldEvent[] => {
  const events: WorldEvent[] = [];
  for (let i = 0; i < Math.round(seconds * SECOND); i++) events.push(...world.step(inputs(by)));
  return events;
};

const car = (world: World) => world.snapshot().vehicle;
const player = (world: World, id: string) => world.snapshot().players.find((p) => p.playerId === id)!;
const prop = (world: World, id: string) => world.snapshot().props.find((p) => p.id === id)!;
const carFoot = (world: World): Foot => {
  const state = car(world);
  return { id: 'car', x: state.pos.x, z: state.pos.z, hx: LODGY.x, hz: LODGY.z, yaw: yawOf(state.rot) };
};
const corners = (f: Foot): [number, number][] =>
  [-1, 1].flatMap((a) => [-1, 1].map((b): [number, number] => [f.x + a * f.hx * Math.cos(f.yaw) + b * f.hz * Math.sin(f.yaw), f.z - a * f.hx * Math.sin(f.yaw) + b * f.hz * Math.cos(f.yaw)]));
const pose = (x: number, z: number, yaw: number): Pose => ({ pos: vec3(x, jamFloor(x, z), z), rot: quatFromAxisAngle(vec3(0, 1, 0), yaw) });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const towards = (from: { x: number; z: number }, x: number, z: number) => Math.atan2(-(x - from.x), -(z - from.z));

// The middle of the way `s` m along a queue, and `right` m beside it.
function beside(q: number, s: number, right: number): [number, number] {
  const queue = jam.jam!.queues[q]!;
  const at = jamPose({ ...queue, vehicles: [{ along: s, side: 1, kind: 'car' }] }, 0, 0);
  const mid = jamPose({ ...queue, vehicles: [{ along: s, side: -1, kind: 'car' }] }, 0, 0);
  const [mx, mz] = [(at.x + mid.x) / 2, (at.z + mid.z) / 2];
  return [mx + Math.cos(at.yaw) * right, mz - Math.sin(at.yaw) * right];
}

// How far each queue has moved, read from where its first vehicle is.
function advances(world: World): number[] {
  let first = 0;
  return jam.jam!.queues.map((queue) => {
    const seen = world.snapshot().traffic![first]!;
    first += queue.vehicles.length;
    let best = 0;
    for (let a = 0; a <= 20; a += 0.25) if (Math.hypot(jamPose(queue, 0, a).x - seen.x, jamPose(queue, 0, a).z - seen.z) < Math.hypot(jamPose(queue, 0, best).x - seen.x, jamPose(queue, 0, best).z - seen.z)) best = a;
    return best;
  });
}

// The driver's line: past each group on its free side, through each way, and to the marked place.
function line(moved: readonly number[]): [number, number][] {
  const out: [number, number][] = [[43, 290]];
  const blockage = (i: number) => {
    const { pos, yaw } = JAM_SITES[i]!;
    for (const d of [-5, 0, 5]) out.push([pos.x - Math.sin(yaw) * d, pos.z - Math.cos(yaw) * d]);
  };
  jam.jam!.queues.forEach((queue, q) => {
    for (let i = 3 * Math.ceil(queue.vehicles.length / 3) - 3; i >= 0; i -= 3) {
      const group = queue.vehicles.slice(i, i + 3);
      const [first, last] = [group[0]!, group[group.length - 1]!];
      const from = last.along - TRAFFIC_HALF[last.kind].z + moved[q]! - 2.5;
      const to = first.along + TRAFFIC_HALF[first.kind].z + moved[q]! + 2;
      for (let s = from; s < to; s += 3) out.push(beside(q, s, -first.side * 1.2));
      out.push(beside(q, to, -first.side * 1.2));
    }
    blockage(q);
  });
  out.push([-26, -31.5], [-40, -30.5], [-52, -30], [-56.5, -33], [-57.6, -40], [-57.6, -55], [-57.6, -94]);
  return out;
}

// Follows the line a few metres ahead of the car, and stands at its end; the line follows the queues as they creep.
function driver() {
  let points: [number, number][] = [];
  let at = 0;
  let calls = 0;
  const redraw = (world: World) => {
    const path = line(advances(world));
    points = [path[0]!];
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1]!;
      const [bx, bz] = path[i]!;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let k = 1; k <= n; k++) points.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    const here = car(world).pos;
    const distance = (i: number) => Math.hypot(points[i]![0] - here.x, points[i]![1] - here.z);
    at = points.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0);
  };
  return (world: World, top = 4): Partial<InputFields> => {
    if (calls++ % 30 === 0) redraw(world);
    const state = car(world);
    const distance = (i: number) => Math.hypot(points[i]![0] - state.pos.x, points[i]![1] - state.pos.z);
    for (let i = at + 1; i < Math.min(points.length, at + 20); i++) if (distance(i) < distance(at)) at = i;
    const [tx, tz] = points[Math.min(points.length - 1, at + 7)]!;
    const [ex, ez] = points[points.length - 1]!;
    const left = Math.hypot(ex - state.pos.x, ez - state.pos.z);
    const speed = Math.hypot(state.linvel.x, state.linvel.z);
    if (left < 0.6 + (speed * speed) / 8) return { jump: true };
    const error = wrap(towards(state.pos, tx, tz) - yawOf(state.rot));
    const want = Math.abs(error) > 0.25 ? Math.min(top, 2.5) : Math.min(top, 1 + left / 4);
    return { moveX: Math.max(-1, Math.min(1, -error * 2.5)), moveY: speed < want ? 0.6 : 0, jump: speed > want + 1 };
  };
}

describe('the jam world', () => {
  test('has its 24 queued vehicles, its props and three shut ways; other courses have no blockages', () => {
    const world = make(6);
    expect(world.snapshot().traffic).toHaveLength(24);
    expect(world.jamClear()).toEqual([false, false, false]);
    expect(world.snapshot().props.map((p) => p.id)).toEqual(jam.props.map((p) => p.id));
    const villa = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(villa);
    expect(villa.jamClear()).toEqual([]);
    villa.openBlockage(0, 'drivers');
  });
});

describe('the drive (T3)', () => {
  test('a scripted Lodgy goes from the start to the marked place with the ways open, touching nothing, in the rain', () => {
    const world = make(1);
    for (const i of [0, 1, 2]) world.openBlockage(i, 'drivers');
    run(world, JAM_MOVE_UP + 2);
    world.debugSeat('p1', 'driver');
    const drive = driver();
    const fixed = [
      ...jam.walls.filter((w) => w.halfExtents.x < 200 && w.halfExtents.z < 200).map((w, i) => footOfBox(`wall-${i}`, w)),
      ...JAM_SITES.flatMap((s) => s.flankers.map((f, k): Foot => ({ id: `flanker-${k}`, x: f.x, z: f.z, hx: TRAFFIC_HALF[f.kind].x, hz: TRAFFIC_HALF[f.kind].z, yaw: f.yaw }))),
    ];
    const touched: string[] = [];
    const events: WorldEvent[] = [];
    const stop = jam.jam!.stop;
    let ticks = 0;
    let still = 0;
    for (; ticks < 180 * SECOND && still < SECOND; ticks++) {
      events.push(...world.step(inputs({ p1: drive(world, 5) })));
      const state = car(world);
      const there = Math.abs(state.pos.x - stop.center.x) <= stop.halfExtents.x && Math.abs(state.pos.z - stop.center.z) <= stop.halfExtents.z;
      still = there && Math.hypot(state.linvel.x, state.linvel.z) < 0.3 ? still + 1 : 0;
      if (ticks % 3 !== 0 || touched.length > 5) continue;
      const own = carFoot(world);
      const near = [...fixed, ...world.snapshot().traffic!.map((v): Foot => ({ id: v.id, x: v.x, z: v.z, hx: TRAFFIC_HALF[v.kind].x, hz: TRAFFIC_HALF[v.kind].z, yaw: v.yaw }))];
      for (const other of near) {
        if (Math.abs(other.x - own.x) < 30 && Math.abs(other.z - own.z) < 30 && overlap(own, other)) touched.push(`${other.id} at ${own.x.toFixed(1)},${own.z.toFixed(1)}`);
      }
    }
    console.info(`jam drive: ${(ticks / SECOND).toFixed(1)} s, ended at ${car(world).pos.x.toFixed(2)},${car(world).pos.z.toFixed(2)}`);
    expect(touched).toEqual([]);
    expect(events.filter((e) => e.kind === 'impact')).toEqual([]);
    expect(car(world).health).toBe(1);
    expect(still).toBeGreaterThanOrEqual(SECOND);
  }, 120_000);
});

describe('shut ways (T4)', () => {
  // Full power from `from`; the furthest any corner of the car gets along `dir`.
  const charge = (from: Pose, dir: [number, number], steer: number): number => {
    const world = make(1);
    world.parkVehicle(from);
    world.debugSeat('p1', 'driver');
    let furthest = -Infinity;
    for (let i = 0; i < 6 * SECOND; i++) {
      world.step(inputs({ p1: { moveY: 1, moveX: steer } }));
      for (const [x, z] of corners(carFoot(world))) furthest = Math.max(furthest, x * dir[0] + z * dir[1]);
    }
    world.dispose();
    worlds.splice(worlds.indexOf(world), 1);
    return furthest;
  };
  const WEST = Math.PI / 2;

  for (const [name, from, dir, limit] of [
    ['the scooter', pose(43.4, 186, 0), [0, -1], -177.2],
    ['the cart', pose(41.575, 17, 0), [0, -1], -7.2],
    ['the argument', pose(-4, -31.575, WEST), [-1, 0], 12.4],
    ['the barrier across the boulevard', pose(43, 294, Math.PI), [0, 1], 302.4],
    ['the barrier on the Lanternes', pose(-57.6, -96, 0), [0, -1], 106.2],
    ['the west barrier of the Remparts', pose(35, 50, WEST), [-1, 0], -29.6],
    ['the east barrier of the Remparts', pose(46.5, 50, -WEST), [1, 0], 50.4],
  ] as [string, Pose, [number, number], number][]) {
    test(`a Lodgy at full power does not pass ${name}`, () => {
      for (const steer of [0, -0.3, 0.3]) expect(charge(from, dir, steer), `steer ${steer}`).toBeLessThanOrEqual(limit + 0.1);
    });
  }

  for (const [name, from, line, side] of [
    ['on the boulevard', pose(43.5, 275, -0.6), [46.15, 'x'], 1],
    ['on the boulevard by its queue', pose(43.5, 100, -1.2), [46.15, 'x'], 1],
    ['into the old works, east', pose(41.6, 25, -1), [44.65, 'x'], 1],
    ['into the old works, west', pose(41.6, -15, 1), [35.35, 'x'], -1],
    ['on the Safran, north', pose(10, -31.575, WEST - 0.9), [-34.65, 'z'], -1],
    ['on the Safran, south', pose(2, -31.575, WEST + 0.9), [-25.35, 'z'], 1],
    ['round the old gate, west', pose(42, 52, 1.2), [35.35, 'x'], -1],
  ] as [string, Pose, [number, 'x' | 'z'], 1 | -1][]) {
    test(`a Lodgy cannot pass a queue on the pavement ${name}`, () => {
      for (const steer of [0, -0.5, 0.5]) {
        // Without the queues, so that only the kerb holds it.
        const world = make(1, { ...jam, jam: { ...jam.jam!, queues: [] } });
        world.parkVehicle(from);
        world.debugSeat('p1', 'driver');
        for (let i = 0; i < 6 * SECOND; i++) {
          world.step(inputs({ p1: { moveY: 1, moveX: steer } }));
          expect(car(world).pos[line[1]] * side, `steer ${steer}`).toBeLessThan(line[0] * side);
        }
      }
    });
  }

  test('nor the divider', () => {
    for (const yaw of [0.5, 1, 1.4]) {
      const west = charge(pose(43.5, 150, yaw), [-1, 0], 0);
      expect(west, `yaw ${yaw}`).toBeLessThanOrEqual(-39.85 + 0.1);
    }
  });

  test('a walker does not leave the route', () => {
    const CELL = 0.5;
    const R = 0.3;
    const [x0, z0, cols, rows] = [-80, -130, 280, 900];
    const blocked = new Uint8Array(cols * rows);
    for (const wall of jam.walls) {
      const f = footOfBox('w', wall);
      if (f.hx > 200 || f.hz > 200) continue;
      const reach = Math.hypot(f.hx, f.hz) + R;
      for (let i = Math.max(0, Math.floor((f.x - reach - x0) / CELL)); i <= Math.min(cols - 1, Math.ceil((f.x + reach - x0) / CELL)); i++) {
        for (let j = Math.max(0, Math.floor((f.z - reach - z0) / CELL)); j <= Math.min(rows - 1, Math.ceil((f.z + reach - z0) / CELL)); j++) {
          const [dx, dz] = [x0 + i * CELL - f.x, z0 + j * CELL - f.z];
          if (Math.abs(dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) <= f.hx + R && Math.abs(dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw)) <= f.hz + R) blocked[j * cols + i] = 1;
        }
      }
    }
    const start = Math.round((290 - z0) / CELL) * cols + Math.round((43 - x0) / CELL);
    const seen = new Uint8Array(cols * rows);
    const open = [start];
    seen[start] = 1;
    const bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    while (open.length > 0) {
      const at = open.pop()!;
      const [i, j] = [at % cols, Math.floor(at / cols)];
      const [x, z] = [x0 + i * CELL, z0 + j * CELL];
      Object.assign(bounds, { x0: Math.min(bounds.x0, x), x1: Math.max(bounds.x1, x), z0: Math.min(bounds.z0, z), z1: Math.max(bounds.z1, z) });
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [a, b] = [i + di, j + dj];
        if (a < 0 || b < 0 || a >= cols || b >= rows || seen[b * cols + a] || blocked[b * cols + a]) continue;
        seen[b * cols + a] = 1;
        open.push(b * cols + a);
      }
    }
    expect(bounds.x0).toBeGreaterThanOrEqual(-67.5);
    expect(bounds.x1).toBeLessThanOrEqual(50.4);
    expect(bounds.z0).toBeGreaterThanOrEqual(-106);
    expect(bounds.z1).toBeLessThanOrEqual(302.4);
    expect(bounds.z0).toBeLessThan(-94);
  });
});

// A friend's script: what he presses, tick by tick, until it ends.
type Script = Generator<Partial<InputFields>, void, void>;

function* walk(world: World, id: string, x: number, z: number, reach = 0.35, seconds = 8, done = () => false): Script {
  for (let ticks = 0; ticks < seconds * SECOND && !done(); ticks++) {
    const at = player(world, id).pos;
    if (Math.hypot(at.x - x, at.z - z) < reach) return;
    yield { moveY: 1, sprint: true, yaw: towards(at, x, z) };
  }
}

// How far a prop is beyond its blockage, and right of its way.
function where(world: World, i: number, id: string): [on: number, right: number] {
  const { pos, yaw } = JAM_SITES[i]!;
  const at = prop(world, id).pos;
  const [dx, dz] = [at.x - pos.x, at.z - pos.z];
  return [dx * -Math.sin(yaw) + dz * -Math.cos(yaw), dx * Math.cos(yaw) - dz * Math.sin(yaw)];
}

// Walks in behind the prop and pushes it on, out of the strip. Blockages 0 and 1 head north.
function* push(world: World, i: number, friend: string, id: string): Script {
  const at = () => prop(world, id).pos;
  const me = () => player(world, friend).pos;
  const way = JAM_SITES[i]!.pos.x;
  // Round it on the side of the way's middle, so as not to push it back on the way there.
  const aside = at().x + Math.sign(way - at().x || 1) * 1.4;
  const behind = [at().x, at().z + 1.3] as const;
  if (me().z < behind[1] - 0.3) {
    yield* walk(world, friend, aside, me().z);
    yield* walk(world, friend, aside, behind[1] + 0.2);
  }
  yield* walk(world, friend, ...behind);
  for (let ticks = 0; ticks < 20 * SECOND && where(world, i, id)[0] < 2.7; ticks++) yield { moveY: 1, sprint: true, yaw: towards(me(), at().x, at().z - 0.3) };
}

// Runs one friend's script, the others standing; returns the seconds it took.
function play(world: World, id: string, script: Script): number {
  let ticks = 0;
  for (const press of script) {
    world.step(inputs({ [id]: press }));
    ticks++;
  }
  return ticks / SECOND;
}

describe('one friend clears a way (T5)', () => {
  for (const [i, kind] of [[0, 'scooter'], [1, 'cart']] as const) {
    test(`pushes the ${kind}'s props out of the way, each in under 30 s`, () => {
      const world = make(1);
      const { pos } = JAM_SITES[i]!;
      world.teleportPlayer('p1', vec3(pos.x, jamFloor(pos.x, pos.z + 4), pos.z + 4));
      for (const id of jam.jam!.blockages[i]!.props) {
        const at = prop(world, id).pos;
        world.teleportPlayer('p1', vec3(at.x, jamFloor(at.x, at.z + 1.3), at.z + 1.3));
        const seconds = play(world, 'p1', push(world, i, 'p1', id));
        const [on, right] = where(world, i, id);
        console.info(`${id} pushed in ${seconds.toFixed(1)} s, ${on.toFixed(2)} m on, ${right.toFixed(2)} m aside`);
        expect(seconds).toBeLessThan(30);
        expect(on).toBeGreaterThanOrEqual(2);
      }
      expect(world.jamClear()[i]).toBe(true);
    }, 120_000);
  }
});

describe("the drivers' clearing (T7)", () => {
  test('sets the props at the kerb, clear of a friend standing there, and the way stays open after a restart', () => {
    const world = make(1);
    const [kx, kz] = JAM_SITES[1]!.kerb[0]!;
    world.teleportPlayer('p1', vec3(kx, jamFloor(kx, kz), kz));
    run(world, 0.5);
    world.openBlockage(1, 'drivers');
    run(world, 1);
    expect(world.jamClear()).toEqual([false, true, false]);
    const friend = player(world, 'p1').pos;
    for (const id of jam.jam!.blockages[1]!.props) {
      const at = prop(world, id).pos;
      expect(Math.hypot(at.x - friend.x, at.z - friend.z), id).toBeGreaterThanOrEqual(0.9);
      expect(Math.abs(at.x - JAM_SITES[1]!.pos.x), id).toBeGreaterThan(JAM_WAY / 2);
    }
    world.restartCheckpoint();
    run(world, 1);
    expect(world.jamClear()).toEqual([false, true, false]);
  });

  test("when the friends open the way, what lies in the car's path within 10 m is set at the kerb, what is out of it stays", () => {
    const world = make(1);
    const { pos } = JAM_SITES[1]!;
    const place = (id: string, x: number, z: number) => world.debugBody(id)!.setTranslation(vec3(x, jamFloor(x, z) + 0.35, z), true);
    place('jam-crate-0', pos.x, pos.z - 9);
    place('jam-crate-1', pos.x, pos.z - 11.5);
    place('jam-crate-2', pos.x - 2.2, pos.z - 6);
    run(world, 0.2);
    const before = ['jam-crate-1', 'jam-crate-2'].map((id) => prop(world, id).pos);
    world.openBlockage(1, 'friends');
    run(world, 0.2);
    expect(Math.abs(prop(world, 'jam-crate-0').pos.x - pos.x)).toBeGreaterThan(JAM_WAY / 2);
    ['jam-crate-1', 'jam-crate-2'].forEach((id, k) => expect(Math.hypot(prop(world, id).pos.x - before[k]!.x, prop(world, id).pos.z - before[k]!.z)).toBeLessThan(0.1));
  });

  test("the queue behind it moves up, and the others do not", () => {
    const world = make(1);
    const at = () => world.snapshot().traffic!.map((v) => v.z);
    const before = at();
    world.openBlockage(0, 'friends');
    run(world, 12);
    const moved = at().map((z, i) => before[i]! - z);
    for (const m of moved.slice(0, 9)) expect(m).toBeGreaterThanOrEqual(JAM_MOVE_UP - 0.1);
    for (const m of moved.slice(9, 18)) expect(m).toBeLessThan(7);
  });
});

describe('the attendant has the car', () => {
  test('it does not move for its driver, a pushing friend or after a restart', () => {
    const world = make(2);
    world.debugSeat('p1', 'driver');
    run(world, 1);
    world.holdVehicle();
    for (const restart of [false, true]) {
      if (restart) world.restartCheckpoint();
      run(world, 1);
      world.debugSeat('p1', 'driver');
      const before = car(world).pos;
      run(world, 3, { p1: { moveY: 1 } });
      expect(Math.hypot(car(world).pos.x - before.x, car(world).pos.z - before.z)).toBeLessThan(0.02);
    }
  });
});

describe('a scratch (rule 13)', () => {
  test('driving into a queued vehicle damages the car and earns a honk', () => {
    const world = make(1);
    const first = world.snapshot().traffic!.reduce((a, b) => (b.z > a.z ? b : a));
    world.parkVehicle(pose(first.x, first.z + 14, 0));
    world.debugSeat('p1', 'driver');
    const events = run(world, 5, { p1: { moveY: 1 } });
    expect(car(world).health).toBeLessThan(1);
    expect(events.some((e) => e.kind === 'honk')).toBe(true);
    expect(world.status().wallet).toBe(0);
  });
});

describe('to the riad in time (T6)', () => {
  // m from the car's front to the blockage's way, along the route there.
  const short = (world: World, i: number) => {
    const { pos, yaw } = JAM_SITES[i]!;
    const state = car(world);
    return (pos.x - state.pos.x) * -Math.sin(yaw) + (pos.z - state.pos.z) * -Math.cos(yaw) - LODGY.z;
  };
  const stopped = (world: World) => Math.hypot(car(world).linvel.x, car(world).linvel.z) < 0.3;
  const arrived = (world: World) => {
    const stop = jam.jam!.stop;
    const { pos } = car(world);
    return Math.abs(pos.x - stop.center.x) <= stop.halfExtents.x && Math.abs(pos.z - stop.center.z) <= stop.halfExtents.z && stopped(world);
  };
  // The way on foot from the start to each blockage.
  const FOOT: [number, number][][] = [[[43.4, 179]], [[43, 60], [41.6, 40], [41.6, 9]], [[41.6, -26], [35, -31.6], [-11, -31.6]]];

  function* clear(world: World, i: number, id: string): Script {
    for (const [x, z] of FOOT[i]!) yield* walk(world, id, x, z, 0.8, 40);
    if (i < 2) {
      for (const each of jam.jam!.blockages[i]!.props) yield* push(world, i, id, each);
      expect(world.jamClear()[i], `blockage ${i} is clear`).toBe(true);
    } else {
      const man = jam.jam!.blockages[2]!.men![0];
      yield* walk(world, id, man.x, man.z, 1.5, 15);
      for (let t = 0; t < 3 * SECOND; t++) yield {};
    }
    world.openBlockage(i, 'friends');
  }

  test('a group of six, one running ahead, arrives in under 180 s', () => {
    const world = make(6);
    world.debugSeat('p1', 'driver');
    const drive = driver();
    function* ahead(): Script {
      for (const i of [0, 1, 2]) yield* clear(world, i, 'p2');
    }
    const script = ahead();
    let next = 0;
    let ticks = 0;
    for (; ticks < 240 * SECOND && !arrived(world); ticks++) {
      const press = script.next().value ?? {};
      // The driver waits 8 m short of a shut way.
      const shut = next < 3 && short(world, next) <= 8;
      world.step(inputs({ p1: shut ? { jump: true } : drive(world, 5), p2: press }));
      if (next < 3 && world.debugBlockageOpen(next)) next++;
    }
    console.info(`a group of six: at the riad after ${(ticks / SECOND).toFixed(0)} s, health ${car(world).health.toFixed(2)}`);
    expect(arrived(world)).toBe(true);
    expect(ticks / SECOND).toBeLessThan(180);
  }, 240_000);

  test('a friend alone arrives in under 240 s', () => {
    const world = make(1);
    world.debugSeat('p1', 'driver');
    const drive = driver();
    let ticks = 0;
    const until = (done: () => boolean, press: () => Partial<InputFields>, seconds: number) => {
      for (let t = 0; t < seconds * SECOND && !done(); t++, ticks++) world.step(inputs({ p1: press() }));
    };
    for (const i of [0, 1, 2]) {
      until(() => short(world, i) <= 8, () => drive(world, 5), 90);
      until(() => stopped(world), () => ({ jump: true }), 3);
      world.step(inputs({ p1: { interact: true } }));
      world.step(inputs());
      ticks += 2;
      expect(player(world, 'p1').seat).toBeNull();
      const door = { ...player(world, 'p1').pos };
      const { pos, yaw } = JAM_SITES[i]!;
      const gate = [pos.x + Math.sin(yaw) * 4, pos.z + Math.cos(yaw) * 4] as const;
      function* there(): Script {
        yield* walk(world, 'p1', ...gate, 0.8, 20);
        if (i < 2) for (const each of jam.jam!.blockages[i]!.props) yield* push(world, i, 'p1', each);
        else {
          const man = jam.jam!.blockages[2]!.men![0];
          yield* walk(world, 'p1', man.x, man.z, 1.5, 15);
          for (let t = 0; t < 3 * SECOND; t++) yield {};
        }
        world.openBlockage(i, 'friends');
        yield* walk(world, 'p1', ...gate, 0.8, 20);
        yield* walk(world, 'p1', door.x, door.z, 0.8, 20);
      }
      ticks += Math.round(play(world, 'p1', there()) * SECOND);
      world.debugSeat('p1', 'driver');
    }
    until(() => arrived(world), () => drive(world, 5), 120);
    console.info(`a friend alone: at the riad after ${(ticks / SECOND).toFixed(0)} s, health ${car(world).health.toFixed(2)}`);
    expect(arrived(world)).toBe(true);
    expect(ticks / SECOND).toBeLessThan(240);
  }, 240_000);
});

describe('cost (T8)', () => {
  test('the queues cost less a tick than the traffic of Tuesday', () => {
    const measure = (course: BuiltCourse, id: string) => {
      const world = createWorld(RAPIER, { courseId: id, vehicleId: 'lodgy', story: true }, course);
      for (let i = 1; i <= 6; i++) world.addPlayer(`p${i}`);
      for (let t = 0; t < 300; t++) world.step(new Map());
      const from = performance.now();
      for (let t = 0; t < 1200; t++) world.step(new Map());
      const mean = (performance.now() - from) / 1200;
      world.dispose();
      return mean;
    };
    const bare: BuiltCourse = { ...jam, jam: { ...jam.jam!, queues: [] } };
    const still: BuiltCourse = { ...quarter, quarter: { ...quarter.quarter!, lanes: [] } };
    const runs = Array.from({ length: 5 }, () => [measure(jam, 'jam') - measure(bare, 'jam'), measure(quarter, 'quarter') - measure(still, 'quarter')] as const);
    const [own, tuesday] = [Math.min(...runs.map((r) => r[0])), Math.min(...runs.map((r) => r[1]))];
    console.info(`jam queues ${own.toFixed(3)} ms a tick, Tuesday's traffic ${tuesday.toFixed(3)} ms`);
    expect(own).toBeLessThan(tuesday);
  }, 180_000);
});

