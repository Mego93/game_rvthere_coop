import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_RADIUS, PLAYER_SPRINT_SPEED, PLAYER_STEP_HEIGHT } from '../constants';
import type { Box } from '../course';
import { NEUTRAL_INPUT } from '../protocol';
import { buildStatics } from '../statics';
import { terrainHeightAt } from '../terrain';
import { createWorld } from '../world';
import { courseIds, getCourse } from './index';
import { lanes } from './lanes';
import {
  LANES_BOUNDS, LANES_GATES, LANES_GROCERY, LANES_START, LANES_TREES, LANES_VEHICLE, LANES_VEHICLES, LANES_VILLA_GATE, LANES_WALLS, lanesOutside,
} from './lanesLayout';

const CELL = 0.5;
const floor = (x: number, z: number): number => terrainHeightAt(lanes, x, z)!;
type Point = { x: number; z: number };

// Shortest walks from the start over a grid of places where a capsule fits, eight ways.
let distance = new Map<number, number>();
let parent = new Map<number, number>();
const COLS = 401;
const keyOf = (i: number, j: number) => (j + 200) * COLS + i + 200;
const pointOf = (key: number): Point => ({ x: ((key % COLS) - 200) * CELL, z: (Math.floor(key / COLS) - 200) * CELL });

beforeAll(async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, world, lanes);
  world.step();
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  const known = new Map<number, number | null>();
  const heightOf = (i: number, j: number): number | null => {
    const key = keyOf(i, j);
    if (!known.has(key)) {
      const [x, z] = [i * CELL, j * CELL];
      const h = terrainHeightAt(lanes, x, z);
      const free =
        h !== null &&
        [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].every(
          (up) => world.intersectionWithShape({ x, y: h + up, z }, { x: 0, y: 0, z: 0, w: 1 }, ball) === null,
        );
      known.set(key, free ? h : null);
    }
    return known.get(key)!;
  };
  const start = keyOf(Math.round(LANES_START.x / CELL), Math.round(LANES_START.z / CELL));
  distance = new Map([[start, 0]]);
  parent = new Map();
  // Buckets of a tenth of a metre stand in for a heap.
  const buckets: number[][] = [[start]];
  for (let at = 0; at < buckets.length; at++)
    for (const key of buckets[at] ?? []) {
      const d = distance.get(key)!;
      if (Math.floor(d * 10) !== at) continue;
      const [i, j] = [(key % COLS) - 200, Math.floor(key / COLS) - 200];
      const h = heightOf(i, j)!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const next = heightOf(i + di, j + dj);
        if (next === null || Math.abs(next - h) > PLAYER_STEP_HEIGHT) continue;
        const to = d + CELL * Math.hypot(di, dj);
        const k = keyOf(i + di, j + dj);
        if (to >= (distance.get(k) ?? Infinity)) continue;
        distance.set(k, to);
        parent.set(k, key);
        (buckets[Math.floor(to * 10)] ??= []).push(k);
      }
    }
  world.free();
}, 60_000);

// The reachable cell nearest the middle of a vehicle.
function beside(place: Point): { key: number; gap: number } {
  let best = { key: -1, gap: Infinity };
  for (const key of distance.keys()) {
    const p = pointOf(key);
    const gap = Math.hypot(p.x - place.x, p.z - place.z);
    if (gap < best.gap) best = { key, gap };
  }
  return best;
}

function pathTo(key: number): Point[] {
  const path = [pointOf(key)];
  for (let at = parent.get(key); at !== undefined; at = parent.get(at)) path.unshift(pointOf(at));
  return path;
}

// How far a point is from a box, on the ground plan.
function gapTo(box: Box, x: number, z: number): number {
  const yaw = 2 * Math.atan2(box.rot.y, box.rot.w);
  const [dx, dz] = [x - box.center.x, z - box.center.z];
  const [u, v] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];
  return Math.hypot(Math.max(0, Math.abs(u) - box.halfExtents.x), Math.max(0, Math.abs(v) - box.halfExtents.z));
}

const wallBoxes = () => lanes.walls.slice(0, LANES_WALLS.length);
const outline = (v: { x: number; z: number; yaw: number }): Point[] => {
  const [hw, hl] = [LANES_VEHICLE.width / 2, LANES_VEHICLE.length / 2];
  return [-1, -0.5, 0, 0.5, 1].flatMap((a) => [-1, -0.5, 0, 0.5, 1].map((b) => ({
    x: v.x + a * hw * Math.cos(v.yaw) + b * hl * Math.sin(v.yaw),
    z: v.z - a * hw * Math.sin(v.yaw) + b * hl * Math.cos(v.yaw),
  })));
};

describe('the lanes', () => {
  test('are a story course, on foot, about 200 by 200 m', () => {
    expect(getCourse('lanes')).toBe(lanes);
    expect(courseIds()).not.toContain('lanes');
    expect(lanes.parked).toBe(true);
    expect(lanes.playerStart).toEqual({ pos: { x: LANES_START.x, y: 0, z: LANES_START.z }, yaw: LANES_START.yaw });
    expect(LANES_BOUNDS).toEqual({ x0: -100, x1: 100, z0: -100, z1: 100 });
    expect(floor(LANES_START.x, LANES_START.z)).toBeCloseTo(0, 2);
  });

  test('lie on uneven ground, level under each vehicle', () => {
    const heights = lanes.terrain![0]!.heights;
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1.8);
    for (const v of LANES_VEHICLES) for (const p of outline(v)) expect(floor(p.x, p.z), `${v.x},${v.z}`).toBeCloseTo(floor(v.x, v.z), 1);
  });

  test('have six vehicle places 12 m apart or more, the nearest first', () => {
    expect(LANES_VEHICLES).toHaveLength(6);
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 6; j++) expect(Math.hypot(LANES_VEHICLES[i]!.x - LANES_VEHICLES[j]!.x, LANES_VEHICLES[i]!.z - LANES_VEHICLES[j]!.z)).toBeGreaterThanOrEqual(12);
    const walks = LANES_VEHICLES.map((v) => distance.get(beside(v).key)!);
    expect(Math.min(...walks)).toBe(walks[0]);
    expect(walks[0]).toBeGreaterThanOrEqual(45);
    expect(walks[0]).toBeLessThanOrEqual(60);
    expect(Math.max(...walks)).toBeGreaterThanOrEqual(130);
    expect(Math.max(...walks)).toBeLessThanOrEqual(160);
  });

  test('every vehicle can be walked up to', () => {
    for (const v of LANES_VEHICLES) expect(beside(v).gap, `${v.x},${v.z}`).toBeLessThanOrEqual(3);
  });

  test('keep every walker inside, far from the edge', () => {
    for (const key of distance.keys()) {
      const p = pointOf(key);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(97);
    }
  });

  test('leave room to pass between a vehicle or a trunk and the walls', () => {
    for (const v of LANES_VEHICLES)
      for (const p of outline(v)) for (const wall of wallBoxes()) expect(gapTo(wall, p.x, p.z), `${v.x},${v.z}`).toBeGreaterThanOrEqual(1.2);
    for (const tree of LANES_TREES) for (const wall of wallBoxes()) expect(gapTo(wall, tree.x, tree.z), `${tree.x},${tree.z}`).toBeGreaterThanOrEqual(1.4);
    expect(LANES_TREES.length).toBeGreaterThanOrEqual(30);
  });

  test('show no vehicle place from the start: the walls stand between', () => {
    for (const v of LANES_VEHICLES)
      for (const p of outline(v)) {
        const steps = Math.ceil(Math.hypot(p.x - LANES_START.x, p.z - LANES_START.z) / 0.2);
        const hidden = Array.from({ length: steps }, (_, i) => i / steps).some((t) => {
          const [x, z] = [LANES_START.x + (p.x - LANES_START.x) * t, LANES_START.z + (p.z - LANES_START.z) * t];
          return lanesOutside(x, z) > 0.3;
        });
        expect(hidden, `${v.x},${v.z}`).toBe(true);
      }
  });

  test('set the villa gate at the start, and three gates and the grocery in the walls', () => {
    expect(Math.hypot(LANES_VILLA_GATE.x - LANES_START.x, LANES_VILLA_GATE.z - LANES_START.z)).toBeLessThan(8);
    expect(LANES_GATES).toHaveLength(3);
    for (const place of [...LANES_GATES, LANES_GROCERY]) {
      expect(Math.abs(lanesOutside(place.x, place.z))).toBeLessThan(0.2);
      // It faces the lane.
      expect(lanesOutside(place.x - Math.sin(place.yaw) * 1.5, place.z - Math.cos(place.yaw) * 1.5)).toBeLessThan(-0.5);
    }
  });

  test('let one friend visit all six in the worst order within 240 s at a run', () => {
    // Walks between places are no longer than by way of the start.
    const walks = LANES_VEHICLES.map((v) => distance.get(beside(v).key)!);
    const sum = walks.reduce((a, b) => a + b, 0);
    expect((2 * sum - Math.min(...walks)) / PLAYER_SPRINT_SPEED).toBeLessThan(240);
  });

  test('a running player reaches all six', () => {
    const world = createWorld(RAPIER, { courseId: 'lanes', vehicleId: 'lodgy', story: true });
    world.addPlayer('p1');
    world.step(new Map());
    let seq = 0;
    const pos = () => world.snapshot().players[0]!.pos;
    const follow = (path: Point[]) => {
      for (let i = 3; i < path.length + 3; i += 3) {
        const to = path[Math.min(i, path.length - 1)]!;
        for (let tick = 0; tick < 90; tick++) {
          const at = pos();
          if (Math.hypot(to.x - at.x, to.z - at.z) < 0.6) break;
          world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: ++seq, moveY: 1, sprint: true, yaw: Math.atan2(-(to.x - at.x), -(to.z - at.z)) }]]));
        }
      }
    };
    for (const v of LANES_VEHICLES) {
      const path = pathTo(beside(v).key);
      world.teleportPlayer('p1', { x: LANES_START.x, y: 0.05, z: LANES_START.z });
      follow(path);
      const at = pos();
      expect(Math.hypot(at.x - v.x, at.z - v.z), `${v.x},${v.z} from ${at.x.toFixed(1)},${at.z.toFixed(1)}`).toBeLessThan(3.5);
    }
    world.dispose();
  }, 120_000);
});
