import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_RADIUS, PLAYER_STEP_HEIGHT } from '../constants';
import { groundHeightAt } from '../groundProbe';
import { buildStatics } from '../statics';
import { terrainHeightAt } from '../terrain';
import { DRESSING_PLACES } from './dressingLayout';
import { villa } from './villa';
import { VILLA_POOL_RECT, VILLA_SOLIDS, VILLA_WALLS } from './villaSolids';

beforeAll(async () => {
  await RAPIER.init();
});

const CELL = 0.25;
// A friend takes a thing from about this near.
const REACH = 1.1;

const floorAt = (x: number, z: number): number => Math.max(groundHeightAt(villa.ground, x, z) ?? -Infinity, terrainHeightAt(villa, x, z) ?? -Infinity);

// Every grid cell a player capsule can walk to from the foot of the beds.
function walkable(): { x: number; z: number }[] {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, world, villa);
  world.step();
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  const fits = (x: number, z: number, h: number) =>
    Number.isFinite(h) &&
    [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].every(
      (up) => world.intersectionWithShape({ x, y: h + up, z }, { x: 0, y: 0, z: 0, w: 1 }, ball) === null,
    );
  const start: [number, number] = [Math.round(0.2 / CELL), Math.round(-11 / CELL)];
  const seen = new Set([start.join()]);
  const queue = [start];
  const cells: { x: number; z: number }[] = [];
  for (let at = 0; at < queue.length; at++) {
    const [i, j] = queue[at]!;
    cells.push({ x: i * CELL, z: j * CELL });
    const h = floorAt(i * CELL, j * CELL);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next: [number, number] = [i + di, j + dj];
      // The rooms and the terrace are all inside this.
      if (seen.has(next.join()) || Math.abs(next[0] * CELL) > 16 || next[1] * CELL < -26 || next[1] * CELL > 9) continue;
      const to = floorAt(next[0] * CELL, next[1] * CELL);
      if (Math.abs(to - h) > PLAYER_STEP_HEIGHT || !fits(next[0] * CELL, next[1] * CELL, to)) continue;
      seen.add(next.join());
      queue.push(next);
    }
  }
  world.free();
  return cells;
}

const crossesWall = (ax: number, az: number, bx: number, bz: number): boolean =>
  Array.from({ length: 41 }, (_, i) => i / 40).some((t) => {
    const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
    return VILLA_WALLS.some((w) => Math.abs(x - w.center.x) <= w.halfExtents.x && Math.abs(z - w.center.z) <= w.halfExtents.z);
  });

const spot = (p: { x: number; z: number }) => `(${p.x}, ${p.z})`;

describe('the places of the clothes', () => {
  test('are at least 40, 0.6 m apart or more', () => {
    expect(DRESSING_PLACES.length).toBeGreaterThanOrEqual(40);
    for (let i = 0; i < DRESSING_PLACES.length; i++)
      for (let j = i + 1; j < DRESSING_PLACES.length; j++) {
        const [a, b] = [DRESSING_PLACES[i]!, DRESSING_PLACES[j]!];
        expect(Math.hypot(a.x - b.x, a.z - b.z), `${spot(a)} ${spot(b)}`).toBeGreaterThanOrEqual(0.6);
      }
  });

  test('are spread over the bedrooms, the living room, the kitchen and the terrace', () => {
    const count = (x0: number, x1: number, z0: number, z1: number) => DRESSING_PLACES.filter((p) => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1).length;
    expect(count(-4, 10, -24, -2)).toBeGreaterThanOrEqual(12);
    expect(count(-13, -4, -10.2, -2)).toBeGreaterThanOrEqual(8);
    expect(count(-13, -4, -18, -10.2)).toBeGreaterThanOrEqual(6);
    expect(count(-34, 12, -2, 8)).toBeGreaterThanOrEqual(8);
  });

  test('none is in the pool', () => {
    const { x0, x1, z0, z1 } = VILLA_POOL_RECT;
    for (const p of DRESSING_PLACES) expect(p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1, spot(p)).toBe(false);
  });

  test('each lies on the floor in the clear, or on top of something', () => {
    for (const p of DRESSING_PLACES) {
      const floor = floorAt(p.x, p.z);
      const under = VILLA_SOLIDS.filter((s) => Math.abs(p.x - s.x) <= s.w / 2 + 0.1 && Math.abs(p.z - s.z) <= s.d / 2 + 0.1);
      if (p.y - floor < 0.01) expect(under.map((s) => s.key), spot(p)).toEqual([]);
      else expect(under.some((s) => p.y - s.floor <= s.h + 0.05 && p.y - s.floor >= 0.3), `${spot(p)} at ${p.y}`).toBe(true);
    }
  });

  test('each can be reached on foot, with no wall between', () => {
    const cells = walkable();
    for (const p of DRESSING_PLACES)
      expect(cells.some((c) => Math.hypot(c.x - p.x, c.z - p.z) <= REACH && !crossesWall(c.x, c.z, p.x, p.z)), spot(p)).toBe(true);
  });
});
