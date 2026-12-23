import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { ENEMY_HALF, ENEMY_KNIFE_RANGE, ENEMY_SIGHT, PLAYER_CONTROLLER_OFFSET, TICK_RATE } from './constants';
import type { Box, BuiltCourse, GroundBox } from './course';
import { buildCourse } from './courses/build';
import { getCourse } from './courses/index';
import { buildEnemyNav, type EnemyNav } from './enemyNav';
import { createEnemies, type EnemyEvent, type EnemySnapshot } from './enemies';
import { IDENTITY, deepFreeze, vec3, type Vec3 } from './math';
import { buildStatics } from './statics';
import { makePatch } from './terrain';
import { createWorld, type World } from './world';

declare const performance: { now(): number };
declare const console: { log(...args: unknown[]): void };

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Box => ({
  center: vec3((x0 + x1) / 2, (bottom + top) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
});
const ground = (x0: number, x1: number, z0: number, z1: number, top = 0, bottom = -1): GroundBox => ({ ...box(x0, x1, z0, z1, bottom, top), surface: 'road' });
const wall = (x0: number, x1: number, z0: number, z1: number, bottom = 0, top = 3): Box => box(x0, x1, z0, z1, bottom, top);

const straight = buildCourse({ id: 'straight', segments: [{ type: 'road', length: 300 }, { type: 'road', length: 300 }], targetTime: 100 });
const FLOOR = ground(-20, 20, -100, 20);
let made = 0;
function level(walls: Box[], extra: GroundBox[] = [], patch?: BuiltCourse['terrain'], floor: GroundBox[] = [FLOOR], flag = true): BuiltCourse {
  return deepFreeze({
    ...straight,
    id: `nav-${made++}`,
    ground: [...floor, ...extra],
    walls,
    props: [],
    pickups: [],
    terrain: patch ?? [],
    ...(flag ? { enemyNav: true as const } : {}),
  });
}

// A wall across the whole floor at z = -40, with a door from x = a to b.
const acrossWithDoor = (a: number, b: number): Box[] => [wall(-20, a, -40.15, -39.85), wall(b, 20, -40.15, -39.85)];
const acrossSolid = [wall(-20, 20, -40.15, -39.85)];

// The nodes walked from `from` to the field's target, or null when there is no way.
function walk(nav: EnemyNav, from: Vec3, to: Vec3, max = 200): Vec3[] | null {
  const field = nav.field(to, max);
  if (!field) return null;
  const out: Vec3[] = [];
  let at = from;
  for (let i = 0; i < 2000; i++) {
    const step = nav.next(field, at);
    if (!step) return null;
    at = vec3(step.x, step.y, step.z);
    out.push(at);
    if (step.distance < 0.8) return out;
  }
  return null;
}

function make(course: BuiltCourse, plan: EnemyEvent[], seed = 1): World {
  const world = createWorld(RAPIER, { courseId: course.id, vehicleId: 'lodgy', enemies: true, enemyPlan: plan, enemySeed: seed, enemyPacing: false }, course);
  worlds.push(world);
  return world;
}
const at = (id: number, x: number, z: number, y?: number): EnemyEvent => ({ id, along: -z, side: 1, at: { x, z, ...(y === undefined ? {} : { y }) } });
const stand = (world: World, id: string, pos: Vec3) => {
  if (!world.snapshot().players.some((p) => p.playerId === id)) world.addPlayer(id);
  world.teleportPlayer(id, vec3(pos.x, pos.y + PLAYER_CONTROLLER_OFFSET, pos.z));
};
// Runs the world and returns the first enemy's snapshot each tick, and the stabs.
function run(world: World, seconds: number) {
  const trace: EnemySnapshot[] = [];
  let stabs = 0;
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
    stabs += world.step(new Map()).filter((e) => e.kind === 'stab').length;
    const e = world.snapshot().enemies?.[0];
    if (e) trace.push(e);
  }
  return { trace, stabs, last: trace[trace.length - 1]! };
}
const feetY = (e: EnemySnapshot) => e.y - ENEMY_HALF.y;

describe('the walk grid', () => {
  test('a way goes through the door of a wall between two rooms', () => {
    const nav = buildEnemyNav(level(acrossWithDoor(8, 10)));
    const path = walk(nav, vec3(-5, 0, -30), vec3(-5, 0, -50));
    expect(path).not.toBeNull();
    const crossing = path!.filter((p) => Math.abs(p.z + 40) < 0.3);
    expect(crossing.length).toBeGreaterThan(0);
    for (const p of crossing) expect(p.x).toBeGreaterThan(8.3);
    for (const p of crossing) expect(p.x).toBeLessThan(9.7);
    expect(nav.clearLine(vec3(-5, 0, -30), vec3(-5, 0, -50))).toBe(false);
    expect(nav.clearLine(vec3(-5, 0, -30), vec3(5, 0, -35))).toBe(true);
  });

  test('a wall with no door leaves no way', () => {
    const nav = buildEnemyNav(level(acrossSolid));
    expect(walk(nav, vec3(0, 0, -30), vec3(0, 0, -50))).toBeNull();
  });

  test('a 0.7 m gap is not used, wherever it lies on the grid; a 1.2 m aisle is', () => {
    for (const offset of [0, 0.1, 0.15, 0.25, 0.3, 0.4]) {
      const narrow = buildEnemyNav(level(acrossWithDoor(offset, offset + 0.7)));
      expect(walk(narrow, vec3(0, 0, -30), vec3(0, 0, -50)), `gap at ${offset}`).toBeNull();
      const aisle = buildEnemyNav(level(acrossWithDoor(offset, offset + 1.2)));
      expect(walk(aisle, vec3(0, 0, -30), vec3(0, 0, -50)), `aisle at ${offset}`).not.toBeNull();
    }
  });

  test('a 0.25 m step is walked, a 0.5 m ledge is not, and nothing is open under a low ceiling', () => {
    const step = buildEnemyNav(level([], [ground(-20, 20, -100, -40, 0.25)]));
    expect(walk(step, vec3(0, 0, -30), vec3(0, 0.25, -50))).not.toBeNull();
    const ledge = buildEnemyNav(level([], [ground(-20, 20, -100, -40, 0.5)]));
    expect(walk(ledge, vec3(0, 0, -30), vec3(0, 0.5, -50))).toBeNull();
    const low = buildEnemyNav(level([wall(-20, 20, -45, -35, 1.4, 3)]));
    expect(low.nodeAt(vec3(0, 0, -40))).toBe(-1);
    const high = buildEnemyNav(level([wall(-20, 20, -45, -35, 1.7, 3)]));
    expect(high.nodeAt(vec3(0, 0, -40))).toBeGreaterThanOrEqual(0);
  });

  test('a patch slope is walked up', () => {
    const hill = makePatch('hill', -6, -46, 1, 12, 12, (x, z) => Math.max(0, 1.8 - 0.3 * Math.hypot(x, z + 40)), 'gravel');
    const floor = [ground(-20, 20, -34, 20), ground(-20, 20, -100, -46), ground(-20, -6, -46, -34), ground(6, 20, -46, -34)];
    const nav = buildEnemyNav(level([], [], [hill], floor));
    const path = walk(nav, vec3(0, 0, -30), vec3(0, 1.8, -40));
    expect(path).not.toBeNull();
    expect(Math.max(...path!.map((p) => p.y))).toBeGreaterThan(1.5);
  });

  test('the same course gives the same field', () => {
    const course = level(acrossWithDoor(8, 10));
    const a = buildEnemyNav(course).field(vec3(-5, 0, -50), ENEMY_SIGHT)!;
    const nav = buildEnemyNav(course);
    const b = nav.field(vec3(-5, 0, -50), ENEMY_SIGHT)!;
    expect(b.dist).toEqual(a.dist);
    expect(b.parent).toEqual(a.parent);
    const again = nav.field(vec3(0, 0, -20), ENEMY_SIGHT)!;
    const reused = nav.field(vec3(-5, 0, -50), ENEMY_SIGHT, again)!;
    expect(reused).toBe(again);
    expect(reused.dist).toEqual(a.dist);
  });
});

// Two floors: a slab at y 4 for z < -40, a flight of 0.25 m steps up to it from z -32 at x 10..14, open under nothing.
const SLAB = ground(-20, 20, -60, -40, 4, 3.7);
const STAIRS = Array.from({ length: 15 }, (_, k) => ground(10, 14, -40 + (14 - k) * 0.5, -40 + (15 - k) * 0.5, 0.25 * (k + 1)));
const twoFloors = () => level([], [SLAB, ...STAIRS]);

describe('enemies on a course with a walk grid', () => {
  test('one goes through the door to a friend in the next room and stabs them', () => {
    const world = make(level(acrossWithDoor(8, 10)), [at(0, 0, -50)]);
    stand(world, 'p', vec3(0, 0, -30));
    const { trace, stabs, last } = run(world, 8);
    expect(stabs).toBeGreaterThan(0);
    expect(last.state).toBe('attack');
    expect(trace.filter((e) => Math.abs(e.z + 40) < 0.3).every((e) => e.x > 8.2 && e.x < 9.8)).toBe(true);
  });

  test('one with no way to a friend stands idle', () => {
    const world = make(level(acrossSolid), [at(0, 0, -50)]);
    stand(world, 'p', vec3(0, 0, -30));
    const { trace, stabs } = run(world, 3);
    expect(stabs).toBe(0);
    expect(trace.every((e) => e.state === 'idle' && e.x === 0 && e.z === -50)).toBe(true);
  });

  test('nobody is stabbed through a wall, a low rail or a floor', () => {
    const thin = make(level([wall(-20, 20, -40.05, -39.95)]), [at(0, 0, -40.4)]);
    stand(thin, 'p', vec3(0, 0, -39.6));
    expect(run(thin, 3).stabs).toBe(0);
    const rail = make(level([wall(-20, 20, -40.05, -39.95, 0, 1.1)]), [at(0, 0, -40.4)]);
    stand(rail, 'p', vec3(0, 0, -39.6));
    expect(run(rail, 3).stabs).toBe(0);
    const floors = make(level([], [ground(-3, 3, -43, -37, 1.4, 1.2)]), [at(0, 0, -40, 0)]);
    stand(floors, 'p', vec3(0, 1.4, -40));
    expect(run(floors, 1).stabs).toBe(0);
  });

  test('one climbs the stairs to a friend upstairs and does not stop under them', () => {
    const world = make(twoFloors(), [at(0, 5, -34, 0)]);
    stand(world, 'p', vec3(5, 4, -45));
    const { trace, stabs, last } = run(world, 12);
    expect(feetY(trace[0]!)).toBeCloseTo(0, 1);
    expect(stabs).toBeGreaterThan(0);
    expect(feetY(last)).toBeCloseTo(4, 1);
    // Up by the flight, never through the slab, and never off the side of it.
    for (let i = 1; i < trace.length; i++) expect(Math.abs(trace[i]!.y - trace[i - 1]!.y)).toBeLessThan(0.26);
    for (const e of trace) if (feetY(e) > 0.5 && feetY(e) < 3.6) expect(e.x).toBeGreaterThan(9.9);
  });

  test('an event with a y spawns on that floor', () => {
    const world = make(twoFloors(), [at(0, -5, -50, 4)]);
    expect(feetY(run(world, 0.1).last)).toBeCloseTo(4, 2);
    const below = make(twoFloors(), [at(0, -5, -50, 0)]);
    expect(feetY(run(below, 0.1).last)).toBeCloseTo(0, 2);
  });

  test('the friend with the shortest walk is chosen, not the nearest in a straight line', () => {
    const world = make(level(acrossWithDoor(16, 18)), [at(0, 0, -44)]);
    stand(world, 'behind', vec3(0, 0, -36));
    stand(world, 'open', vec3(0, 0, -58));
    const { last } = run(world, 1);
    expect(last.z).toBeLessThan(-47);
  });

  test('a friend who steps a few metres aside and stops is still found by a far enemy', () => {
    const world = make(level(acrossWithDoor(1, 3)), [at(0, 0, -68)]);
    stand(world, 'p', vec3(0, 0, -36));
    run(world, 1);
    stand(world, 'p', vec3(-3, 0, -36));
    const { stabs, last } = run(world, 12);
    expect(stabs).toBeGreaterThan(0);
    expect(Math.hypot(last.x + 3, last.z + 36)).toBeLessThanOrEqual(ENEMY_KNIFE_RANGE + 0.1);
  });

  test('a friend hugging a wall is still reached and stabbed', () => {
    const world = make(level([wall(-20, 20, -40.15, -39.85)]), [at(0, -6, -46)]);
    stand(world, 'p', vec3(0, 0, -40.45));
    expect(run(world, 4).stabs).toBeGreaterThan(0);
  });

  test('the same inputs give the same moves', () => {
    const go = () => {
      const world = make(level(acrossWithDoor(8, 10)), [at(0, -3, -52), at(1, 4, -55)], 5);
      stand(world, 'p', vec3(0, 0, -30));
      stand(world, 'q', vec3(-8, 0, -33));
      return JSON.stringify(run(world, 4).trace);
    };
    expect(go()).toBe(go());
  });

  test('a course without the flag runs straight at its friend, through the wall', () => {
    const course = level(acrossSolid, [], undefined, [FLOOR], false);
    const world = make(course, [at(0, 0, -50)]);
    stand(world, 'p', vec3(0, 0, -30));
    const { last } = run(world, 6);
    expect(last.z).toBeGreaterThan(-40);
    expect(Math.hypot(last.x, last.z + 30)).toBeLessThanOrEqual(ENEMY_KNIFE_RANGE);
  });
});

describe('cost', () => {
  const arrival = getCourse('arrival');

  test('the arrival grid builds in 300 ms and a field takes 3 ms', () => {
    expect(arrival.enemyNav).toBe(true);
    buildEnemyNav(arrival);
    const builds: number[] = [];
    let nav!: EnemyNav;
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      nav = buildEnemyNav(arrival);
      builds.push(performance.now() - start);
    }
    let field = nav.field(vec3(0, 0, -30), ENEMY_SIGHT)!;
    // The best of five per target keeps out other load.
    const times: number[] = new Array(40).fill(Infinity);
    for (let round = 0; round < 5; round++) {
      for (let i = 0; i < 40; i++) {
        const start = performance.now();
        field = nav.field(vec3(-20 + i, 0, -30), ENEMY_SIGHT, field)!;
        times[i] = Math.min(times[i]!, performance.now() - start);
      }
    }
    times.sort((a, b) => a - b);
    console.log(`nav: ${nav.nodes} nodes, build ${builds.map((b) => b.toFixed(0)).join('/')} ms, field median ${times[20]!.toFixed(2)} ms, reached ${field.count}`);
    expect(Math.min(...builds)).toBeLessThan(300);
    expect(times[20]!).toBeLessThan(3);
  });

  test('the average enemy step with 8 enemies and 6 friends takes 0.5 ms', () => {
    const nav = buildEnemyNav(arrival);
    const plan: EnemyEvent[] = Array.from({ length: 8 }, (_, i) => ({ id: i, along: 1 + i * 0.1, side: 1 as const, at: { x: -28 + 8 * i, z: -40 } }));
    const ticks = 300;
    // Friends circle at about 4.5 m/s, so fields are rebuilt often. The runs are identical, so each tick's best of five keeps out other load.
    const best: number[] = new Array(ticks).fill(Infinity);
    const play = () => {
      const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      const statics = buildStatics(RAPIER, physics, arrival);
      const enemies = createEnemies(RAPIER, physics, arrival.route, plan, 1, statics.surfaceOf, nav);
      physics.step();
      for (let t = 0; t < ticks; t++) {
        const targets = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, feet: vec3(-25 + 10 * i + 3 * Math.sin(t / 40 + i), 0, -12 + 3 * Math.cos(t / 40 + i)) }));
        const start = performance.now();
        enemies.step(arrival.playerStart!.pos, targets);
        best[t] = Math.min(best[t]!, performance.now() - start);
        physics.step();
      }
      expect(enemies.snapshot()!.length).toBe(8);
      physics.free();
    };
    for (let i = 0; i < 5; i++) play();
    const mean = best.reduce((sum, v) => sum + v, 0) / ticks;
    console.log(`nav: average enemy step ${mean.toFixed(3)} ms, slowest tick ${Math.max(...best).toFixed(2)} ms`);
    expect(mean).toBeLessThan(0.5);
  });
});
