import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_JUMP_SPEED, PLAYER_RADIUS, PLAYER_STEP_HEIGHT } from '../constants';
import { NEUTRAL_INPUT } from '../protocol';
import { createWorld } from '../world';
import {
  SOUK_ALLEYS, SOUK_AREAS, SOUK_BOUNDS, SOUK_BUILDINGS, SOUK_DOORS, SOUK_ENTRANCE, SOUK_ISLANDS, SOUK_LOOPS, SOUK_OPEN, SOUK_PARKING, SOUK_PASSAGES, SOUK_POSTS, SOUK_ROOF, SOUK_SOLIDS, SOUK_SPOTS, SOUK_WALL_HEIGHT, soukFloor, soukInside,
  type SoukRect, type SoukSolid,
} from './soukLayout';

beforeAll(async () => {
  await RAPIER.init();
});

const LANE = 1.6;
const rectOf = (s: SoukSolid): SoukRect => ({ id: s.key, x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 });
const gap = (a: SoukRect, b: SoukRect): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1));
const spice = SOUK_AREAS.find((a) => a.id === 'spice')!;
const shoe = SOUK_AREAS.find((a) => a.id === 'shoe')!;
const on = (r: SoukRect) => SOUK_ISLANDS.filter((s) => soukInside(r, s.x, s.z));
const share = (r: SoukRect) => on(r).reduce((sum, s) => sum + s.w * s.d, 0) / ((r.x1 - r.x0) * (r.z1 - r.z0));

describe('the souk\'s market islands', () => {
  test('crowd the spice square and the entrance, about half as much the shoe corner', () => {
    expect(on(spice).length).toBeGreaterThanOrEqual(12);
    expect(on(SOUK_ENTRANCE).length).toBeGreaterThanOrEqual(12);
    expect(on(shoe).length).toBeGreaterThanOrEqual(6);
    expect(share(spice)).toBeGreaterThanOrEqual(0.14);
    expect(share(shoe)).toBeLessThan(share(spice) * 0.75);
    expect(on(spice).length + on(shoe).length + on(SOUK_ENTRANCE).length).toBe(SOUK_ISLANDS.length);
    for (const kind of ['baskets', 'lidded', 'sacks', 'bagRack', 'table', 'counter', 'crates', 'stools', 'lamp']) {
      expect(SOUK_ISLANDS.some((s) => s.key === `souk.isle.${kind}`), kind).toBe(true);
    }
    for (const island of SOUK_ISLANDS) expect(SOUK_SOLIDS).toContain(island);
  });

  test('a three-armed lamp stands in the middle of the spice square and one on the entrance', () => {
    const lamps = SOUK_ISLANDS.filter((s) => s.key === 'souk.isle.lamp');
    expect(lamps.filter((s) => soukInside(spice, s.x, s.z) && Math.hypot(s.x - (spice.x0 + spice.x1) / 2, s.z - (spice.z0 + spice.z1) / 2) < 2)).toHaveLength(1);
    expect(lamps.filter((s) => soukInside(SOUK_ENTRANCE, s.x, s.z))).toHaveLength(1);
  });

  test('leave lanes of 1.6 m between each other and every other solid, and stand flush to a wall or 1.6 m off it', () => {
    const walls = [...SOUK_BUILDINGS, { id: 'north', x0: -60, x1: 60, z0: -99, z1: SOUK_BOUNDS.z0 }, { id: 'south', x0: -60, x1: 60, z0: SOUK_BOUNDS.z1, z1: 99 }];
    for (const island of SOUK_ISLANDS) {
      const name = `${island.key} at ${island.x},${island.z}`;
      for (const other of SOUK_SOLIDS) if (other !== island) expect(gap(rectOf(island), rectOf(other)), `${name} to ${other.key}`).toBeGreaterThanOrEqual(LANE - 1e-6);
      for (const wall of walls) {
        const g = gap(rectOf(island), wall);
        expect(g < 1e-6 || g >= LANE - 1e-6, `${name}: ${g.toFixed(2)} m to ${wall.id}`).toBe(true);
      }
    }
  });

  test('keep the ways into the squares, the posts, the spots and the car clear', () => {
    const ways = [...SOUK_ALLEYS, ...SOUK_PASSAGES, ...SOUK_DOORS, SOUK_ROOF.passage];
    const car = { id: 'car', x0: SOUK_PARKING.pos.x - 1, x1: SOUK_PARKING.pos.x + 1, z0: SOUK_PARKING.pos.z - 2.3, z1: SOUK_PARKING.pos.z + 2.3 };
    const point = (x: number, z: number): SoukRect => ({ id: 'p', x0: x, x1: x, z0: z, z1: z });
    for (const island of SOUK_ISLANDS) {
      const name = `${island.key} at ${island.x},${island.z}`;
      for (const way of ways) expect(gap(rectOf(island), way), `${name} by ${way.id}`).toBeGreaterThanOrEqual(1.2 - 1e-6);
      expect(gap(rectOf(island), car), `${name} by the car`).toBeGreaterThanOrEqual(3);
      for (const p of [...SOUK_POSTS, ...SOUK_SPOTS]) expect(gap(rectOf(island), point(p.pos.x, p.pos.z)), `${name} by ${p.id}`).toBeGreaterThanOrEqual(1);
      for (const loop of SOUK_LOOPS) {
        loop.forEach(([ax, az], i) => {
          const [bx, bz] = loop[(i + 1) % loop.length]!;
          for (let t = 0; t <= 1; t += 0.01) expect(gap(rectOf(island), point(ax + (bx - ax) * t, az + (bz - az) * t)), `${name} on a loop`).toBeGreaterThanOrEqual(PLAYER_RADIUS + 0.4);
        });
      }
    }
  });

  test('no jump from the goods, one after another, gets a player onto a wall or out of the souk', () => {
    const rise = PLAYER_JUMP_SPEED ** 2 / (2 * GRAVITY) + PLAYER_STEP_HEIGHT;
    const open = (x: number, z: number) => SOUK_OPEN.some((r) => soukInside(r, x, z));
    // The tops a player can get onto from the paving, directly or from another top.
    const tops = new Set(SOUK_SOLIDS.filter((s) => s.h <= rise));
    for (let grew = true; grew; ) {
      grew = false;
      for (const s of SOUK_SOLIDS) {
        if (!tops.has(s) && [...tops].some((t) => gap(rectOf(s), rectOf(t)) <= 3.5 && s.floor + s.h - (t.floor + t.h) <= rise)) {
          tops.add(s);
          grew = true;
        }
      }
    }
    const nearWall = [...tops].filter((s) => [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([dx, dz]) => !open(s.x + dx! * (1 + s.w / 3), s.z + dz! * (1 + s.d / 3))));
    expect(nearWall.length).toBeGreaterThan(8);
    const highest = [...nearWall].sort((a, b) => b.floor + b.h - (a.floor + a.h)).slice(0, 12);
    const world = createWorld(RAPIER, { courseId: 'souk', vehicleId: 'lodgy', story: true });
    world.addPlayer('p1');
    for (const s of highest) {
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        world.teleportPlayer('p1', { x: s.x, y: s.floor + s.h + 0.05, z: s.z });
        for (let t = 0; t < 150; t++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1, yaw, jump: t % 30 < 3 }]]));
        const at = world.snapshot().players[0]!.pos;
        expect(open(at.x, at.z), `from ${s.key} at ${s.x},${s.z} to ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}`).toBe(true);
        expect(at.y - soukFloor(at.x, at.z)).toBeLessThan(SOUK_WALL_HEIGHT - 0.5);
      }
    }
    world.dispose();
  }, 60_000);
});
