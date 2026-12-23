import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, test } from 'vitest';
import { PLAYER_STEP_HEIGHT, TICK_DT } from '../constants';
import { groundHeightAt } from '../groundProbe';
import { vec3 } from '../math';
import { NEUTRAL_INPUT } from '../protocol';
import { GOLF_FIELD, GOLF_RINGS } from '../story/primegolf';
import { terrainHeightAt } from '../terrain';
import { createWorld } from '../world';
import { courseIds, getCourse } from './index';
import { GOLF_MOUNDS, GOLF_WALKWAY, primegolf } from './primegolf';
import { GOLF_BUILDING, GOLF_SOLIDS } from './primegolfSolids';

describe('the primegolf course', () => {
  test('is registered, labelled and kept out of the lobby list', () => {
    expect(getCourse('primegolf')).toBe(primegolf);
    expect(primegolf.label).toBe('PrimeGolf');
    expect(courseIds()).not.toContain('primegolf');
  });

  test('has no race elements and no spots', () => {
    expect(primegolf.coins).toEqual([]);
    expect(primegolf.props).toEqual([]);
    expect(primegolf.stops).toEqual([]);
    expect(primegolf.spots).toBeUndefined();
    expect(primegolf.checkpoints).toHaveLength(1);
  });

  test('has a tee on solid ground and a 240 by 80 m field behind every ring', () => {
    const tee = primegolf.golf!.tee;
    expect(groundHeightAt(primegolf.ground, tee.x, tee.z)).toBeCloseTo(tee.y, 6);
    expect(GOLF_FIELD).toEqual({ length: 240, width: 80 });
    for (const ring of GOLF_RINGS) {
      const x = tee.x + ring.x;
      const z = tee.z + ring.z;
      expect(groundHeightAt(primegolf.ground, x, z)).not.toBeNull();
      expect(Math.abs(ring.x) + ring.radius).toBeLessThanOrEqual(GOLF_FIELD.width / 2);
      expect(-ring.z + ring.radius).toBeLessThanOrEqual(GOLF_FIELD.length);
    }
  });

  test('has a waiting area with ground behind the tee, where the crew spawns', () => {
    const spawn = primegolf.checkpoints[0]!.spawn.pos;
    expect(spawn.z).toBeGreaterThan(primegolf.golf!.tee.z + 5);
    expect(groundHeightAt(primegolf.ground, spawn.x, spawn.z)).not.toBeNull();
  });
});

const RADIUS = 0.3;
// Where someone on foot can get to from the car park, on a 0.2 m grid.
const reachable = (): Set<string> => {
  const step = 0.2;
  const low = primegolf.walls.filter((box) => box.center.y - box.halfExtents.y < 1.8);
  const free = (x: number, z: number) => low.every((box) => Math.abs(x - box.center.x) > box.halfExtents.x + RADIUS || Math.abs(z - box.center.z) > box.halfExtents.z + RADIUS);
  const seen = new Set<string>();
  const queue: [number, number][] = [[0, Math.round(21 / step)]];
  while (queue.length > 0) {
    const [i, j] = queue.pop()!;
    const key = `${i},${j}`;
    if (seen.has(key) || Math.abs(i * step) > 45 || j * step > 35 || j * step < -10 || !free(i * step, j * step)) continue;
    seen.add(key);
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return seen;
};

describe('the dressed range (step 43d)', () => {
  test('the ground stays flat from the tee to the far end, between the grass banks', () => {
    const inner = GOLF_FIELD.width / 2 - GOLF_MOUNDS.inset;
    for (let x = -inner; x <= inner; x += 0.5) {
      for (let z = 0; z >= -GOLF_FIELD.length; z -= 2) expect(terrainHeightAt(primegolf, x, z) ?? 0).toBeCloseTo(0, 9);
    }
  });

  test('the banks lie within 8 m of the side edges, outside every ring', () => {
    expect(primegolf.terrain).toHaveLength(2);
    for (const patch of primegolf.terrain!) {
      const inner = Math.min(Math.abs(patch.x0), Math.abs(patch.x0 + patch.cols * patch.cell));
      expect(inner).toBeGreaterThanOrEqual(GOLF_FIELD.width / 2 - 8);
      for (const ring of GOLF_RINGS) expect(Math.abs(ring.x) + ring.radius).toBeLessThan(inner);
      expect(Math.min(...patch.heights)).toBe(0);
      expect(Math.max(...patch.heights)).toBeGreaterThan(1);
    }
  });

  test('every solid has its box in the walls', () => {
    for (const s of GOLF_SOLIDS) {
      const box = primegolf.walls.find((w) => w.center.x === s.x && w.center.z === s.z && w.center.y === s.y + s.h / 2);
      expect(box?.halfExtents, s.kind).toEqual({ x: s.w / 2, y: s.h / 2, z: s.d / 2 });
    }
  });

  test('walks from the car park through the door to the tee, the bar and the screen, never into another bay', () => {
    const seen = reachable();
    const at = (x: number, z: number) => seen.has(`${Math.round(x / 0.2)},${Math.round(z / 0.2)}`);
    expect(at(0, GOLF_BUILDING.back)).toBe(true);
    expect(at(0, 1)).toBe(true);
    expect(at(5.8, 12.4)).toBe(true);
    expect(at(-5.6, 15.4)).toBe(true);
    for (const s of [-1, 1]) for (const z of [0, 6, 14]) expect(at(s * 14, z), `${s * 14},${z}`).toBe(false);
  });

  test('keeps everything solid low where the aim camera looks', () => {
    for (const s of GOLF_SOLIDS) {
      if (s.z - s.d / 2 > 9 || Math.abs(s.x) - s.w / 2 > 7) continue;
      expect(s.y + s.h, s.kind).toBeLessThanOrEqual(1.4);
    }
  });
});

describe('the front of the range', () => {
  const height = (x: number, z: number) => groundHeightAt(primegolf.ground, x, z)!;

  test('has a raised walkway along the whole front, one step up from the forecourt', () => {
    for (const x of [-18, -6, 0, 6, 18]) {
      expect(height(x, 17.6), `${x}`).toBeCloseTo(GOLF_WALKWAY.top, 6);
      expect(height(x, 18.75), `${x}`).toBeCloseTo(GOLF_WALKWAY.top / 2, 6);
      expect(height(x, 19.5), `${x}`).toBeLessThan(0.02);
    }
    for (let z = 22; z > 14; z -= 0.05) expect(Math.abs(height(0, z - 0.05) - height(0, z))).toBeLessThanOrEqual(PLAYER_STEP_HEIGHT);
  });

  test('a player walks from the forecourt over the walkway and through the door', async () => {
    await RAPIER.init();
    const world = createWorld(RAPIER, { courseId: 'primegolf', vehicleId: 'lodgy', story: true });
    world.addPlayer('p1');
    world.teleportPlayer('p1', vec3(0.6, 0.02, 21));
    world.step(new Map());
    for (let i = 0; i < 3 / TICK_DT; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: 0, moveY: 1, yaw: 0 }]]));
    expect(world.snapshot().players[0]!.pos.z).toBeLessThan(15);
  });
});
