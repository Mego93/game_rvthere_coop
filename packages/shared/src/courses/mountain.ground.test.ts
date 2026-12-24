import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { ROAD_JOINT_LIP, ROAD_WIDTH, TICK_RATE } from '../constants';
import { corridorHeightAt, corridorOf, routeFrame } from '../corridor';
import type { Box, GroundBox } from '../course';
import { vec3 } from '../math';
import { NEUTRAL_INPUT } from '../protocol';
import { buildSegment } from '../segments';
import { surfaceYAt } from '../surfaceHeight';
import { columnAt, largestStep } from '../surfaceProbe';
import { createWorld } from '../world';
import { getCourse, getCourseDef, segmentRanges } from './index';

const HALF = ROAD_WIDTH / 2;
// m of shoulder past the road's edge that must be even, and how even.
const NEAR_SHOULDER = 3;
const SHOULDER_STEP = 0.15;
// m of room a solid above a road must leave.
const ROOM = 6;

const course = getCourse('mountain');
const def = getCourseDef('mountain')!;
const frame = routeFrame(course);
const corridor = corridorOf(course)!;
const ranges = segmentRanges(def);
const locals = def.segments.map((s) => buildSegment(s));
const bases = locals.reduce<number[]>((list, local) => [...list, list[list.length - 1]! + local.exit.pos.y], [0]);
const total = ranges[ranges.length - 1]!.to;
const bends = def.segments.flatMap((s, i) => (s.type === 'road' && s.curve && s.slope ? [i] : []));

// The road's own height from the segments, so that nothing built on top of it can answer for it.
function heightAt(along: number): number {
  const i = ranges.findIndex((r) => along <= r.to + 1e-9);
  const index = i < 0 ? ranges.length - 1 : i;
  const local = locals[index]!;
  const last = local.route.slice(1).reduce((sum, [x, z], k) => sum + Math.hypot(x - local.route[k]![0], z - local.route[k]![1]), 0);
  return bases[index]! + local.surfaceAt(Math.max(0, Math.min(last, along - ranges[index]!.from))).pos.y;
}

const at = (along: number, lateral: number) => {
  const c = frame.pointAt(along);
  return { x: c.x - c.tz * lateral, z: c.z + c.tx * lateral };
};

// Boxes by the 32 m cell they can reach.
function cells<T extends Box>(boxes: readonly T[]) {
  const map = new Map<string, T[]>();
  for (const box of boxes) {
    const reach = Math.hypot(box.halfExtents.x, box.halfExtents.y, box.halfExtents.z);
    for (let i = Math.floor((box.center.x - reach) / 32); i <= Math.floor((box.center.x + reach) / 32); i++) {
      for (let j = Math.floor((box.center.z - reach) / 32); j <= Math.floor((box.center.z + reach) / 32); j++) {
        const list = map.get(`${i},${j}`);
        if (list) list.push(box);
        else map.set(`${i},${j}`, [box]);
      }
    }
  }
  return (x: number, z: number): readonly T[] => map.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) ?? [];
}

describe('the mountain road and what stands around it (step 40b, rules 5 and 6)', () => {
  test('has bends that climb', () => {
    expect(bends.length).toBeGreaterThan(20);
  });

  test('no solid and no land lies on a road or hangs low over it, and no road has a hole', () => {
    const ground = cells<GroundBox>(course.ground);
    const walls = cells<Box>(course.walls.filter((w) => !w.rock));
    const bad: string[] = [];
    for (let along = 0.5; along < total; along += 1) {
      const h = heightAt(along);
      for (let lateral = -HALF + 0.1; lateral < HALF; lateral += 0.5) {
        const { x, z } = at(along, lateral);
        const top = surfaceYAt(course, x, z, true);
        // Mud lies a finger above the road.
        if (top === null || Math.abs(top - h) > 0.08) bad.push(`ground at ${along}/${lateral.toFixed(1)}: ${top} for ${h.toFixed(2)}`);
        const land = corridorHeightAt(corridor, x, z);
        if (land !== null && land > h - 0.01) bad.push(`land at ${along}/${lateral.toFixed(1)}: ${land.toFixed(2)} for ${h.toFixed(2)}`);
        for (const box of [...ground(x, z), ...walls(x, z)]) {
          if ((box as GroundBox).bump) continue;
          const column = columnAt(box, x, z);
          if (column && column[1] > h + 0.1 && column[0] < h + ROOM) bad.push(`solid over ${along}/${lateral.toFixed(1)}: ${column[0].toFixed(2)} to ${column[1].toFixed(2)} for ${h.toFixed(2)}`);
        }
      }
    }
    expect(bad.slice(0, 10), `${bad.length} samples`).toEqual([]);
  }, 120_000);

  test('the shoulders have no step over 15 cm within 3 m of the road, and the land does not rise through them', () => {
    const near = (x: number, z: number) => {
      const d = frame.nearest(x, z).d;
      return d > HALF && d < HALF + NEAR_SHOULDER;
    };
    const worst = largestStep(course, course.ground.filter((b) => b.surface === 'gravel'), near, 0.5);
    expect(worst.step, `at ${worst.x}, ${worst.z}`).toBeLessThanOrEqual(SHOULDER_STEP);
    for (let along = 0.5; along < total; along += 1) {
      for (const side of [-1, 1]) {
        for (let out = 0.25; out <= NEAR_SHOULDER; out += 0.5) {
          const { x, z } = at(along, side * (HALF + out));
          const top = surfaceYAt(course, x, z);
          expect(top, `no shoulder at ${along}, ${side * (HALF + out)}`).not.toBeNull();
          expect(corridorHeightAt(corridor, x, z)!, `land at ${along}, ${side * (HALF + out)}`).toBeLessThanOrEqual(top! + SHOULDER_STEP);
        }
      }
    }
  }, 120_000);

  test('the road has no step over the lip at any joint', () => {
    // The route cuts a bend's arc by a few centimetres, so the very edge is left to the shoulders' test.
    const onRoad = (x: number, z: number) => frame.nearest(x, z).d < HALF - 0.1;
    const roads = course.ground.filter((b) => b.halfExtents.x === HALF && !b.bump && b.surface !== 'mud');
    const worst = largestStep(course, roads, onRoad);
    expect(worst.step, `at ${worst.x}, ${worst.z}`).toBeLessThanOrEqual(ROAD_JOINT_LIP);
  }, 120_000);

  test('no shoulder floats: the land or the bank reaches up to its outer edge', () => {
    let worst = 0;
    let where = '';
    for (const box of course.ground) {
      if (box.surface !== 'gravel') continue;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // A hair inside each top corner.
          const local = vec3(sx * (box.halfExtents.x - 0.05), box.halfExtents.y, sz * (box.halfExtents.z - 0.05));
          const q = box.rot;
          const tx = 2 * (q.y * local.z - q.z * local.y);
          const ty = 2 * (q.z * local.x - q.x * local.z);
          const tz = 2 * (q.x * local.y - q.y * local.x);
          const x = box.center.x + local.x + q.w * tx + q.y * tz - q.z * ty;
          const y = box.center.y + local.y + q.w * ty + q.z * tx - q.x * tz;
          const z = box.center.z + local.z + q.w * tz + q.x * ty - q.y * tx;
          const top = surfaceYAt(course, x, z)!;
          const land = corridorHeightAt(corridor, x, z)!;
          const gap = Math.min(y, top) - box.halfExtents.y * 2 - land;
          if (gap > worst) {
            worst = gap;
            where = `${x.toFixed(0)}, ${z.toFixed(0)}`;
          }
        }
      }
    }
    // m of daylight under a 1 m slab, as much as a straight of the steepest slope has.
    expect(worst, where).toBeLessThanOrEqual(1.5);
  }, 120_000);

  // Test 8: there is something to land on all round every bend.
  test('there is land or ground under every step off a sloped bend', () => {
    for (const i of bends) {
      for (let along = ranges[i]!.from; along <= ranges[i]!.to; along += 4) {
        for (let lateral = -45; lateral <= 45; lateral += 3) {
          const { x, z } = at(along, lateral);
          const floor = Math.max(surfaceYAt(course, x, z) ?? -Infinity, corridorHeightAt(corridor, x, z) ?? -Infinity);
          expect(floor, `segment ${i}, ${along.toFixed(0)}/${lateral}`).toBeGreaterThan(course.killPlaneY);
        }
      }
    }
  }, 120_000);

  describe('a player walking off a sloped bend', () => {
    beforeAll(async () => {
      await RAPIER.init();
    });
    // The longest bends are the hairpins over the drop.
    const picked = [...bends].sort((a, b) => ranges[b]!.to - ranges[b]!.from - (ranges[a]!.to - ranges[a]!.from)).slice(0, 3);

    test.each(picked.flatMap((i) => [[i, -1], [i, 1]]))('off segment %i, side %i, comes to stand on solid ground', (i, side) => {
      const world = createWorld(RAPIER, { courseId: 'mountain', vehicleId: 'lodgy' }, course);
      world.addPlayer('p1');
      const along = (ranges[i]!.from + ranges[i]!.to) / 2;
      const start = at(along, side * (HALF + 1));
      world.teleportPlayer('p1', vec3(start.x, heightAt(along) + 0.3, start.z));
      const c = frame.pointAt(along);
      // Outward, away from the centre line.
      const out = { x: -c.tz * side, z: c.tx * side };
      const yaw = Math.atan2(-out.x, -out.z);
      for (let tick = 0; tick < 8 * TICK_RATE; tick++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: tick, moveY: 1, yaw }]]));
      for (let tick = 0; tick < 4 * TICK_RATE; tick++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: 8 * TICK_RATE + tick, yaw }]]));
      const player = world.snapshot().players[0]!;
      const below = Math.max(surfaceYAt(course, player.pos.x, player.pos.z) ?? -Infinity, corridorHeightAt(corridor, player.pos.x, player.pos.z) ?? -Infinity);
      expect(player.pos.y).toBeGreaterThan(course.killPlaneY);
      // A fall that downed them may have put them back beside the vehicle; either way they stand on something.
      expect(player.pos.y - below).toBeGreaterThan(-0.3);
      world.dispose();
    }, 60_000);
  });
});
