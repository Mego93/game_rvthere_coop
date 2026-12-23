import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { PLAYER_HEIGHT, PLAYER_JUMP_SPEED, PLAYER_RADIUS, PLAYER_STEP_HEIGHT, GRAVITY } from '../constants';
import { buildEnemyNav } from '../enemyNav';
import { buildStatics } from '../statics';
import { terrainHeightAt } from '../terrain';
import { createWorld, type World } from '../world';
import { NEUTRAL_INPUT } from '../protocol';
import { courseIds, getCourse } from './index';
import { souk } from './souk';
import {
  SOUK_ALLEYS, SOUK_AREAS, SOUK_BOUNDS, SOUK_LOOPS, SOUK_OPEN, SOUK_PARKING, SOUK_PASSAGES, SOUK_POSTS, SOUK_RAMPS, SOUK_ROOF, SOUK_SOLIDS, SOUK_SPOTS, SOUK_STALLS, SOUK_WALL_HEIGHT, soukFloor, soukInside, soukLayout,
  type SoukRect,
} from './soukLayout';

declare const console: { info(...args: unknown[]): void };

const worlds: World[] = [];
let physics: InstanceType<typeof RAPIER.World>;
const nav = buildEnemyNav(souk);
const car = SOUK_PARKING.pos;

beforeAll(async () => {
  await RAPIER.init();
  physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, physics, souk);
  physics.step();
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

// The floor a walker stands on: the paving, or a stair or the deck over it.
const floorAt = (x: number, z: number): number => {
  let y = terrainHeightAt(souk, x, z)!;
  for (const box of souk.ground) {
    if (Math.abs(x - box.center.x) <= box.halfExtents.x && Math.abs(z - box.center.z) <= box.halfExtents.z) y = Math.max(y, box.center.y + box.halfExtents.y);
  }
  return y;
};

const STILL = { x: 0, y: 0, z: 0, w: 1 };
// A player's capsule fits: two balls, above what he can step onto.
const fits = (x: number, z: number): boolean => {
  if (x <= SOUK_BOUNDS.x0 - 1 || x >= SOUK_BOUNDS.x1 + 1 || z <= SOUK_BOUNDS.z0 - 1 || z >= SOUK_BOUNDS.z1 + 1) return true;
  const y = floorAt(x, z);
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  return [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].every((up) => physics.intersectionWithShape({ x, y: y + up, z }, STILL, ball) === null);
};

const CELL = 0.25;
type Flood = { has(x: number, z: number): boolean; cells: [number, number][] };
const freeCells = new Map<string, number | null>();
const cellHeight = (i: number, j: number): number | null => {
  const key = `${i},${j}`;
  let height = freeCells.get(key);
  if (height === undefined) {
    const x = i * CELL;
    const z = j * CELL;
    const out = x < SOUK_BOUNDS.x0 || x > SOUK_BOUNDS.x1 || z < SOUK_BOUNDS.z0 || z > SOUK_BOUNDS.z1;
    height = !fits(x, z) ? null : out ? 0 : floorAt(x, z);
    freeCells.set(key, height);
  }
  return height;
};
// Both ways: neighbours connect when their floors differ by at most a step.
const flood = (from: { x: number; z: number }, shut: (x: number, z: number) => boolean = () => false): Flood => {
  const start: [number, number] = [Math.round(from.x / CELL), Math.round(from.z / CELL)];
  const seen = new Set([`${start[0]},${start[1]}`]);
  const cells = [start];
  for (let at = 0; at < cells.length; at++) {
    const [i, j] = cells[at]!;
    const height = cellHeight(i, j)!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + di},${j + dj}`;
      if (seen.has(key) || shut((i + di) * CELL, (j + dj) * CELL)) continue;
      const next = cellHeight(i + di, j + dj);
      if (next === null || Math.abs(next - height) > PLAYER_STEP_HEIGHT) continue;
      seen.add(key);
      cells.push([i + di, j + dj]);
      if (seen.size > 1e6) throw new Error('the flood left the map');
    }
  }
  return { has: (x, z) => seen.has(`${Math.round(x / CELL)},${Math.round(z / CELL)}`), cells };
};

describe('the souk', () => {
  test('is registered as souk, kept out of the lobby list and exported as a layout', () => {
    expect(getCourse('souk')).toBe(souk);
    expect(courseIds()).not.toContain('souk');
    expect(soukLayout.stalls).toBe(SOUK_STALLS);
    expect(souk.parked).toBe(true);
  });

  test('spans 120 x 90 m and has the five areas, 12 to 16 stalls with a post each, and five loops', () => {
    expect([SOUK_BOUNDS.x1 - SOUK_BOUNDS.x0, SOUK_BOUNDS.z1 - SOUK_BOUNDS.z0]).toEqual([120, 90]);
    expect(souk.areas!.map((a) => a.id)).toEqual(['spice', 'leather', 'lantern', 'shoe', 'jewellery']);
    expect(SOUK_STALLS.length).toBeGreaterThanOrEqual(12);
    expect(SOUK_STALLS.length).toBeLessThanOrEqual(16);
    expect(SOUK_POSTS).toHaveLength(SOUK_STALLS.length);
    for (const area of SOUK_AREAS) expect(SOUK_STALLS.filter((s) => s.areaId === area.id).length).toBe(3);
  });

  test('alleys are 2.6 to 5 m wide and the few passages 1.6 m', () => {
    const width = (r: SoukRect) => Math.min(r.x1 - r.x0, r.z1 - r.z0);
    for (const alley of SOUK_ALLEYS) {
      expect(width(alley), alley.id).toBeGreaterThanOrEqual(2.6 - 1e-9);
      expect(width(alley), alley.id).toBeLessThanOrEqual(5);
    }
    expect(SOUK_PASSAGES.length).toBeGreaterThanOrEqual(2);
    expect(SOUK_PASSAGES.length).toBeLessThanOrEqual(5);
    for (const passage of SOUK_PASSAGES) expect(width(passage), passage.id).toBeCloseTo(1.6, 6);
  });

  test('no dead end is over 8 m', () => {
    const squares = new Set(['entrance', 'shop', 'spice', 'shoe']);
    for (const way of SOUK_OPEN.filter((r) => !squares.has(r.id) && !r.id.startsWith('shop-'))) {
      const alongX = way.x1 - way.x0 >= way.z1 - way.z0;
      const [from, to] = alongX ? [way.x0, way.x1] : [way.z0, way.z1];
      const joins = SOUK_OPEN.filter((other) => other !== way && other.x0 <= way.x1 && other.x1 >= way.x0 && other.z0 <= way.z1 && other.z1 >= way.z0)
        // A shared corner is no way through.
        .filter((other) => Math.min(other.x1, way.x1) - Math.max(other.x0, way.x0) + Math.min(other.z1, way.z1) - Math.max(other.z0, way.z0) >= 1)
        .map((other) => (alongX ? [Math.max(other.x0, from), Math.min(other.x1, to)] : [Math.max(other.z0, from), Math.min(other.z1, to)]));
      expect(joins.length, way.id).toBeGreaterThan(0);
      expect(Math.min(...joins.map((j) => j[0]!)) - from, `${way.id} start`).toBeLessThanOrEqual(8);
      expect(to - Math.max(...joins.map((j) => j[1]!)), `${way.id} end`).toBeLessThanOrEqual(8);
    }
  });

  test('every area has at least two ways in', () => {
    for (const area of SOUK_AREAS) {
      const inArea = (x: number, z: number) => soukInside(area, x, z);
      // Without the area, the cells just outside it that the car reaches, in separate groups.
      const outside = flood(car, inArea);
      const rim = outside.cells.map(([i, j]) => [i * CELL, j * CELL] as const).filter(([x, z]) => [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]].some(([dx, dz]) => inArea(x + dx!, z + dz!)));
      const groups: (readonly [number, number])[][] = [];
      for (const [x, z] of rim) {
        const near = groups.filter((g) => g.some(([a, b]) => Math.hypot(a - x, b - z) <= 2 * CELL));
        const merged = [[x, z] as const, ...near.flat()];
        for (const g of near) groups.splice(groups.indexOf(g), 1);
        groups.push(merged);
      }
      expect(groups.filter((g) => g.length >= 2).length, area.id).toBeGreaterThanOrEqual(2);
    }
  });

  test('the ground is uneven: dips up to 1.2 m, stairs to a roof shortcut, nothing too steep', () => {
    expect(Math.max(...SOUK_RAMPS.map((r) => r.depth))).toBe(1.2);
    const patch = souk.terrain![0]!;
    expect(Math.min(...patch.heights)).toBeLessThan(-1.1);
    expect(Math.min(...patch.heights)).toBeGreaterThan(-1.3);
    expect(Math.max(...patch.heights)).toBeLessThanOrEqual(0.05);
    for (const stair of SOUK_ROOF.stairs) {
      expect(Math.abs(stair.to - stair.from) / stair.steps).toBeLessThanOrEqual(PLAYER_STEP_HEIGHT);
      // A walk grid cell apart is never more than one step.
      expect((stair.x1 - stair.x0) / stair.steps).toBeGreaterThanOrEqual(0.5);
    }
  });

  test('a player on the walk grid reaches every area, spot and seller post from the car and comes back', () => {
    const reach = flood(car);
    for (const area of SOUK_AREAS) expect(reach.has((area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2), area.id).toBe(true);
    for (const spot of SOUK_SPOTS) expect(reach.has(spot.pos.x, spot.pos.z), spot.id).toBe(true);
    for (const post of SOUK_POSTS) expect(reach.has(post.pos.x, post.pos.z), post.id).toBe(true);
    expect(reach.has((SOUK_ROOF.deck.x0 + SOUK_ROOF.deck.x1) / 2, (SOUK_ROOF.deck.z0 + SOUK_ROOF.deck.z1) / 2)).toBe(true);
    for (const [i, j] of reach.cells) {
      expect(soukInside(SOUK_BOUNDS, i * CELL, j * CELL), `${i * CELL},${j * CELL}`).toBe(true);
    }
  });

  test('every walkable open point is one the car reaches: no pocket to get stuck in', () => {
    const reach = flood(car);
    const lost: string[] = [];
    for (let x = SOUK_BOUNDS.x0 + 0.5; x < SOUK_BOUNDS.x1; x += 0.5) {
      for (let z = SOUK_BOUNDS.z0 + 0.5; z < SOUK_BOUNDS.z1; z += 0.5) {
        if (!SOUK_OPEN.some((r) => soukInside(r, x, z))) continue;
        const height = cellHeight(Math.round(x / CELL), Math.round(z / CELL));
        if (height !== null && !reach.has(x, z)) lost.push(`${x},${z}`);
      }
    }
    expect(lost).toEqual([]);
  });

  test('the shortcut over the roof is shorter than the way round', () => {
    const west = { x: -22.3, y: 0, z: 3.5 };
    const east = { x: -2, y: 0, z: 3.5 };
    const walked = nav.distance(nav.field(east, 200)!, west)!;
    expect(walked).toBeLessThan(23);
  });

  test('nothing to stand on lets a jump clear a wall', () => {
    const jump = PLAYER_JUMP_SPEED ** 2 / (2 * GRAVITY);
    for (const solid of SOUK_SOLIDS) expect(solid.floor + solid.h + jump, solid.key).toBeLessThan(SOUK_WALL_HEIGHT);
    expect(SOUK_ROOF.height + jump).toBeLessThan(SOUK_WALL_HEIGHT);
  });

  test('walls and goods are solid where they are listed and nowhere else, sampled every 10 cm at their edges', () => {
    const at = (x: number, y: number, z: number) => physics.intersectionWithShape({ x, y, z }, STILL, new RAPIER.Ball(0.01)) !== null;
    for (const solid of SOUK_SOLIDS) {
      const y = solid.floor + solid.h - 0.05;
      for (const fx of [-0.5, -0.25, 0, 0.25, 0.5]) {
        for (const fz of [-0.5, -0.25, 0, 0.25, 0.5]) {
          expect(at(solid.x + fx * (solid.w - 0.1), y, solid.z + fz * (solid.d - 0.1)), `${solid.key} inside`).toBe(true);
        }
      }
      // 10 cm past a face that stands in the open there is nothing.
      for (const [x, z] of [[solid.x - solid.w / 2 - 0.1, solid.z], [solid.x + solid.w / 2 + 0.1, solid.z], [solid.x, solid.z - solid.d / 2 - 0.1], [solid.x, solid.z + solid.d / 2 + 0.1]] as const) {
        const built = !SOUK_OPEN.some((r) => soukInside(r, x, z));
        const another = SOUK_SOLIDS.some((s) => s !== solid && Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2);
        if (!built && !another) expect(at(x, y, z), `${solid.key} outside ${x},${z}`).toBe(false);
      }
    }
    for (let x = SOUK_BOUNDS.x0 + 0.15; x < SOUK_BOUNDS.x1; x += 0.7) {
      for (let z = SOUK_BOUNDS.z0 + 0.15; z < SOUK_BOUNDS.z1; z += 0.7) {
        const built = !SOUK_OPEN.some((r) => soukInside(r, x, z));
        expect(at(x, SOUK_WALL_HEIGHT - 0.1, z), `wall ${x},${z}`).toBe(built);
      }
    }
  });

  test('goods stand inside the open ground, flush to a wall or a player\'s width from it', () => {
    const open = (x: number, z: number) => SOUK_OPEN.some((r) => soukInside(r, x, z));
    for (const solid of SOUK_SOLIDS) {
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) expect(open(solid.x + dx * (solid.w / 2 - 0.01), solid.z + dz * (solid.d / 2 - 0.01)), solid.key).toBe(true);
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const edge = dx !== 0 ? solid.w / 2 : solid.d / 2;
        const gapAt = (gap: number) => !open(solid.x + dx * (edge + gap), solid.z + dz * (edge + gap));
        if (gapAt(0.02)) continue;
        for (let gap = 0.1; gap <= 2 * PLAYER_RADIUS; gap += 0.05) expect(gapAt(gap), `${solid.key} at ${solid.x},${solid.z}`).toBe(false);
      }
    }
  });

  test('every crowd loop is clear on the walk grid and every post is on it', () => {
    for (const loop of SOUK_LOOPS) {
      for (let i = 0; i < loop.length; i++) {
        const [ax, az] = loop[i]!;
        const [bx, bz] = loop[(i + 1) % loop.length]!;
        const a = { x: ax, y: soukFloor(ax, az), z: az };
        const b = { x: bx, y: soukFloor(bx, bz), z: bz };
        expect(nav.clearLine(a, b), `${ax},${az} -> ${bx},${bz}`).toBe(true);
      }
    }
    const home = nav.field(car, 400)!;
    for (const post of SOUK_POSTS) expect(nav.distance(home, post.pos), post.id).not.toBeNull();
  });

  // The waypoints of the walk grid from the car's side to a target.
  const path = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
    const field = nav.field(to, 500)!;
    const points: { x: number; y: number; z: number }[] = [];
    let at = from;
    for (let i = 0; i < 2000; i++) {
      const next = nav.next(field, at)!;
      points.push(next);
      if (next.distance <= 0.71) return points;
      at = next;
    }
    throw new Error('no path');
  };

  test('a real player walks from the car into every area, over the roof, and back', () => {
    const world = createWorld(RAPIER, { courseId: 'souk', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    for (let i = 0; i < 30; i++) world.step(new Map());
    const me = () => world.snapshot().players[0]!.pos;
    const walk = (to: { x: number; y: number; z: number }) => {
      for (const point of path(me(), to)) {
        for (let t = 0; t < 120; t++) {
          const at = me();
          if (Math.hypot(point.x - at.x, point.z - at.z) < 0.45) break;
          world.step(new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1, yaw: Math.atan2(-(point.x - at.x), -(point.z - at.z)) }]]));
        }
      }
      const at = me();
      expect(Math.hypot(to.x - at.x, to.z - at.z), `to ${to.x},${to.z}, at ${at.x.toFixed(1)},${at.z.toFixed(1)}`).toBeLessThan(1.2);
    };
    const home = { x: -3.5, y: 0, z: 35 };
    for (const area of SOUK_AREAS) walk({ x: (area.x0 + area.x1) / 2, y: soukFloor((area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2), z: (area.z0 + area.z1) / 2 });
    walk({ x: -12, y: SOUK_ROOF.height, z: 3.5 });
    expect(me().y).toBeGreaterThan(2.4);
    walk(home);
  });

  test('the parked car cannot be boarded or pushed', () => {
    const world = createWorld(RAPIER, { courseId: 'souk', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    for (let i = 0; i < 90; i++) world.step(new Map());
    const before = world.snapshot().vehicle.pos;
    expect(Math.hypot(before.x - car.x, before.z - car.z)).toBeLessThan(0.1);
    const seat = world.vehicleConfig.seats[0]!;
    world.teleportPlayer('p1', { x: car.x + seat.side * 1.4, y: 0, z: car.z + seat.pos.z });
    for (let i = 0; i < 30; i++) world.step(new Map());
    const yaw = seat.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < 180; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, interact: i % 20 < 2, moveY: 1, yaw }]]));
    expect(world.snapshot().players[0]!.seat).toBeNull();
    const after = world.snapshot().vehicle.pos;
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    console.info('parked car moved', Math.hypot(after.x - before.x, after.z - before.z));
  });
});
