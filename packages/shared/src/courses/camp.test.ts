import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { NEUTRAL_INPUT } from '../protocol';
import { vec3 } from '../math';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_RADIUS, PLAYER_STEP_HEIGHT } from '../constants';
import { groundHeightAt } from '../groundProbe';
import { buildStatics } from '../statics';
import { createWorld, type World } from '../world';
import { terrainHeightAt } from '../terrain';
import { camp } from './camp';
import { CAMP_SOLIDS } from './campProps';
import { courseIds, getCourse } from './index';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const table = () => camp.spots!.find((spot) => spot.id === 'camp-table')!;
const spawn = () => camp.checkpoints[0]!.spawn.pos;

describe('the camp', () => {
  test('is registered as camp and kept out of the lobby list', () => {
    expect(getCourse('camp')).toBe(camp);
    expect(camp.id).toBe('camp');
    expect(courseIds()).not.toContain('camp');
  });

  test('has no race elements, corridor or ambient', () => {
    expect(camp.checkpoints.map((checkpoint) => checkpoint.id)).toEqual(['cp-0']);
    expect(camp.coins).toEqual([]);
    expect(camp.pickups).toEqual([]);
    expect(camp.props).toEqual([]);
    expect(camp.stops).toEqual([]);
    expect(camp.corridor).toBeUndefined();
    expect(camp.ambient).toBeUndefined();
  });

  test('spans about 40 m by 30 m', () => {
    const xs = [...camp.ground.flatMap((box) => [box.center.x - box.halfExtents.x, box.center.x + box.halfExtents.x]), ...camp.terrain!.flatMap((p) => [p.x0, p.x0 + p.cols * p.cell])];
    const zs = [...camp.ground.flatMap((box) => [box.center.z - box.halfExtents.z, box.center.z + box.halfExtents.z]), ...camp.terrain!.flatMap((p) => [p.z0, p.z0 + p.rows * p.cell])];
    expect(Math.max(...xs) - Math.min(...xs)).toBe(40);
    expect(Math.max(...zs) - Math.min(...zs)).toBe(30);
  });

  test('holds only the table spot, standing on the ground', () => {
    expect(camp.spots).toHaveLength(1);
    expect(table()).toMatchObject({ id: 'camp-table', kind: 'kitchen' });
    expect(groundHeightAt(camp.ground, table().pos.x, table().pos.z)).toBeCloseTo(table().pos.y, 6);
  });

  test('builds into a world with the buggy parked and a player that stay up', () => {
    const world = createWorld(RAPIER, { courseId: 'camp', vehicleId: 'buggy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    for (let i = 0; i < 60; i++) world.step(new Map());
    const snapshot = world.snapshot();
    expect(snapshot.vehicle.pos.y).toBeGreaterThan(0);
    expect(snapshot.vehicle.pos.y).toBeLessThan(2);
    expect(snapshot.players[0]!.pos.y).toBeGreaterThan(-0.1);
  });
});

const floorAt = (x: number, z: number): number | null => terrainHeightAt(camp, x, z) ?? groundHeightAt(camp.ground, x, z);

// A walkability grid over the static scene: a cell is free when a player capsule (two balls) fits, and neighbours connect when the ground differs by at most a step.
function reachable(from: { x: number; z: number }) {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, world, camp);
  world.step();
  const CELL = 0.5;
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  const key = (i: number, j: number) => `${i},${j}`;
  const heights = new Map<string, number | null>();
  const heightOf = (i: number, j: number): number | null => {
    const k = key(i, j);
    if (!heights.has(k)) {
      const h = floorAt(i * CELL, j * CELL);
      const blocked =
        h === null ||
        [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].some(
          (up) => world.intersectionWithShape({ x: i * CELL, y: h + up, z: j * CELL }, { x: 0, y: 0, z: 0, w: 1 }, ball) !== null,
        );
      heights.set(k, blocked ? null : h);
    }
    return heights.get(k)!;
  };
  const start: [number, number] = [Math.round(from.x / CELL), Math.round(from.z / CELL)];
  const seen = new Set([key(...start)]);
  const queue = [start];
  for (let at = 0; at < queue.length; at++) {
    const [i, j] = queue[at]!;
    const h = heightOf(i, j)!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = heightOf(i + di, j + dj);
      if (next === null || Math.abs(next - h) > PLAYER_STEP_HEIGHT || seen.has(key(i + di, j + dj))) continue;
      seen.add(key(i + di, j + dj));
      queue.push([i + di, j + dj]);
    }
  }
  world.free();
  return (x: number, z: number) => seen.has(key(Math.round(x / CELL), Math.round(z / CELL)));
}

describe('the camp: walking', () => {
  test('from the spawn a player can walk to the table', () => {
    expect(reachable(spawn())(table().pos.x, table().pos.z)).toBe(true);
  });

  test('the grid does not reach beyond the fence', () => {
    const can = reachable(spawn());
    expect(can(-25, 0)).toBe(false);
    expect(can(0, -20)).toBe(false);
  });

  test('the table is inside the tent, which is closed except for its door', () => {
    const can = reachable({ x: table().pos.x, z: table().pos.z });
    expect(can(spawn().x, spawn().z)).toBe(true);
    expect(can(-8.7, -8)).toBe(true);
    expect(can(-8, -8), 'the tent wall').toBe(false);
  });
});

describe('the camp: what stands and where', () => {
  const solids = () => camp.walls.slice(camp.walls.length - CAMP_SOLIDS.length);
  const toBox = (i: number, x: number, z: number) => {
    const s = CAMP_SOLIDS[i]!;
    const dx = x - s.x;
    const dz = z - s.z;
    const lx = Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz;
    const lz = Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz;
    return Math.hypot(Math.max(Math.abs(lx) - s.w / 2, 0), Math.max(Math.abs(lz) - s.d / 2, 0));
  };

  test('each solid thing is one box, standing on the ground inside the fence', () => {
    solids().forEach((box, i) => {
      const s = CAMP_SOLIDS[i]!;
      expect(box.halfExtents.x * 2).toBeCloseTo(s.w);
      const inTent = Math.abs(s.x) < 8 && s.z > -13 && s.z < -3;
      expect(box.center.y - box.halfExtents.y, s.kind).toBeCloseTo((s.lift ?? 0) + (inTent ? 0.05 : floorAt(s.x, s.z)!));
      expect(Math.abs(s.x)).toBeLessThan(19);
      expect(Math.abs(s.z)).toBeLessThan(14);
    });
  });

  test('keeps the dunes under 25 degrees and 1.5 m, and the middle flat for the buggy', () => {
    for (const patch of camp.terrain!) expect(Math.max(...patch.heights)).toBeLessThanOrEqual(1.5);
    for (let x = -12; x <= 12; x += 1) for (let z = -15; z <= 15; z += 1) expect(floorAt(x, z), `${x},${z}`).toBeCloseTo(Math.abs(x) <= 8 && z >= -13 && z <= -3 ? 0.05 : 0);
    expect(Math.max(...camp.terrain!.flatMap((p) => p.heights))).toBeGreaterThan(1.3);
  });

  test('leaves the table spot, the door and the way to it free', () => {
    CAMP_SOLIDS.forEach((s, i) => {
      expect(toBox(i, table().pos.x, table().pos.z), s.kind).toBeGreaterThan(0.5);
      for (let z = -5; z <= 6; z += 0.2) expect(toBox(i, 0, z), `${s.kind} on the way`).toBeGreaterThan(1.2);
      for (let x = -2; x <= 2; x += 0.2) expect(toBox(i, x, -3), `${s.kind} at the door`).toBeGreaterThan(0.05);
    });
  });
});

describe('the camp: nobody gets out and the buggy can turn', () => {
  const start = () => {
    const world = createWorld(RAPIER, { courseId: 'camp', vehicleId: 'buggy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    for (let i = 0; i < 30; i++) world.step(new Map());
    return world;
  };
  // Walks from a point towards (dx, dz), jumping again and again from the given tick on, and returns the places passed.
  const run = (world: World, x: number, z: number, y: number, dx: number, dz: number, delay: number) => {
    world.teleportPlayer('p1', vec3(x, y, z));
    for (let i = 0; i < 10; i++) world.step(new Map());
    const yaw = Math.atan2(-dx, -dz);
    return Array.from({ length: 90 }, (_, i) => {
      world.step(new Map([['p1', { ...NEUTRAL_INPUT, yaw, moveY: 1, jump: i >= delay && (i - delay) % 3 < 2 }]]));
      return world.snapshot().players[0]!.pos;
    });
  };

  test('no jump from the dunes carries over the fence', () => {
    const world = start();
    for (const side of [-1, 1]) for (const z of [-12, -11, -10, 1, 3, 12]) for (let delay = 0; delay < 24; delay += 4) {
      const x = side * 17.5;
      const path = run(world, x, z, terrainHeightAt(camp, x, z)! + 0.03, side, 0, delay);
      expect(Math.max(...path.map((p) => Math.abs(p.x))), `${side} z ${z} delay ${delay}`).toBeLessThan(20);
    }
  }, 60_000);

  test('nobody climbs from a small tent onto the great tent\'s walls', () => {
    const world = start();
    for (const side of [-1, 1]) for (let delay = 0; delay < 16; delay++) {
      const path = run(world, side * 10.4, -9.4, 1.6, -side, 0, delay);
      const inside = path.filter((p) => Math.abs(p.x) < 8.4 && p.y > 1);
      expect(inside, `${side} delay ${delay}`).toEqual([]);
    }
  }, 60_000);

  test('the parked buggy can pull away to either side', () => {
    for (const moveX of [-1, 1]) {
      const world = start();
      world.debugSeat('p1', 'driver');
      const from = world.snapshot().vehicle.pos;
      for (let i = 0; i < 150; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1, moveX }]]));
      const to = world.snapshot().vehicle.pos;
      expect(Math.hypot(to.x - from.x, to.z - from.z), `${moveX}`).toBeGreaterThan(3);
    }
  });
});
