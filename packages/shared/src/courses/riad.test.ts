import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { PLAYER_RADIUS, TICK_RATE } from '../constants';
import { createWorld, type World } from '../world';
import { footOfRect, overlap, type Foot } from './footprint';
import { courseIds, getCourse } from './index';
import { riad } from './riad';
import { RIAD_BOUNDS, RIAD_HEIGHTS, RIAD_MASSEURS, RIAD_POOL, RIAD_SOLIDS, RIAD_START, RIAD_TABLES, RIAD_TEA, RIAD_TEA_TABLE, riadFloorAt } from './riadLayout';

const worlds: World[] = [];
beforeAll(async () => {
  await RAPIER.init();
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const feet = (): Foot[] => RIAD_SOLIDS.filter((s) => s.key !== 'riad.wall').map((s, i) => ({ id: `${s.key}-${i}`, x: s.x, z: s.z, hx: s.w / 2, hz: s.d / 2, yaw: 0 }));

describe('the riad', () => {
  test('is a closed room of 22 by 16 m, two floors high, for the story only', () => {
    expect([RIAD_BOUNDS.x1 - RIAD_BOUNDS.x0, RIAD_BOUNDS.z1 - RIAD_BOUNDS.z0]).toEqual([22, 16]);
    expect(RIAD_HEIGHTS.walls).toBeGreaterThanOrEqual(2 * RIAD_HEIGHTS.gallery);
    expect([RIAD_POOL.x1 - RIAD_POOL.x0, RIAD_POOL.z1 - RIAD_POOL.z0]).toEqual([6, 3.5]);
    expect([RIAD_POOL.x0 + RIAD_POOL.x1, RIAD_POOL.z0 + RIAD_POOL.z1]).toEqual([0, 0]);
    expect(getCourse('riad')).toBe(riad);
    expect(courseIds()).not.toContain('riad');
    expect(riad.parked).toBe(true);
  });

  test('has six tables round the pool in order, each with a masseur, and six seats at the tea', () => {
    expect(riad.riad).toEqual({ tables: RIAD_TABLES, tea: RIAD_TEA });
    expect([RIAD_TABLES.length, RIAD_MASSEURS.length, RIAD_TEA.length]).toEqual([6, 6, 6]);
    RIAD_TABLES.forEach((t, i) => i > 0 && expect(t.x).toBeGreaterThan(RIAD_TABLES[i - 1]!.x));
    // The curve: the ends come down beside the pool.
    expect(RIAD_TABLES[0]!.z).toBeGreaterThan(RIAD_TABLES[2]!.z + 1.5);
    for (const t of RIAD_TEA) {
      // Facing the tea table.
      expect(t.x - Math.sin(t.yaw) * 1.5).toBeCloseTo(RIAD_TEA_TABLE.x, 6);
      expect(t.z - Math.cos(t.yaw) * 1.5).toBeCloseTo(RIAD_TEA_TABLE.z, 6);
    }
  });

  test('has nothing inside anything else, nothing in the pool, and its masseurs stand free', () => {
    const all = [...feet(), footOfRect(RIAD_POOL), ...RIAD_MASSEURS.map((m, i): Foot => ({ id: `masseur-${i}`, x: m.x, z: m.z, hx: 0.25, hz: 0.25, yaw: 0 }))];
    const clashes: string[] = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => overlap(a, b) && clashes.push(`${a.id} ${b.id}`)));
    expect(clashes).toEqual([]);
    for (const a of all) expect(Math.abs(a.x) + a.hx <= 11 && Math.abs(a.z) + a.hz <= 8, a.id).toBe(true);
  });

  test('every table and seat is reached on foot from the door', () => {
    const CELL = 0.2;
    const solids = feet();
    const free = (x: number, z: number) => Math.abs(x) <= 11 - PLAYER_RADIUS && Math.abs(z) <= 8 - PLAYER_RADIUS && riadFloorAt(x, z) !== null && !solids.some((s) => Math.abs(x - s.x) < s.hx + PLAYER_RADIUS && Math.abs(z - s.z) < s.hz + PLAYER_RADIUS);
    const key = (i: number, j: number) => `${i},${j}`;
    const start = [Math.round(RIAD_START.x / CELL), Math.round(RIAD_START.z / CELL)] as const;
    const seen = new Set([key(...start)]);
    const open: (readonly [number, number])[] = [start];
    while (open.length > 0) {
      const [i, j] = open.pop()!;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
        if (seen.has(key(a, b)) || !free(a * CELL, b * CELL)) continue;
        seen.add(key(a, b));
        open.push([a, b]);
      }
    }
    const near = (x: number, z: number, reach: number) => [...seen].some((k) => {
      const [i, j] = k.split(',').map(Number);
      return Math.hypot(i! * CELL - x, j! * CELL - z) <= reach;
    });
    RIAD_TABLES.forEach((t, i) => expect(near(t.x + 0.85, t.z, 0.4), `table ${i}`).toBe(true));
    RIAD_TEA.forEach((t, i) => expect(near(t.x, t.z, 0.9), `seat ${i}`).toBe(true));
  });

  test('a world holds a friend at his table', () => {
    const world = createWorld(RAPIER, { courseId: 'riad', vehicleId: 'lodgy', story: true, harmless: true });
    worlds.push(world);
    world.addPlayer('p1');
    const table = RIAD_TABLES[2]!;
    world.pin('p1', table);
    for (let i = 0; i < TICK_RATE; i++) world.step(new Map());
    const at = world.snapshot().players[0]!.pos;
    expect([at.x, at.y, at.z]).toEqual([table.x, table.y, table.z]);
  });
});
