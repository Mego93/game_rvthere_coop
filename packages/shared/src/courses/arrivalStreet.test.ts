import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { enemyNavOf } from '../enemyNav';
import type { Box, BuiltCourse } from '../course';
import { groundHeightAt } from '../groundProbe';
import { vec3, type Vec3 } from '../math';
import { terrainHeightAt } from '../terrain';
import { ARRIVAL_ROUTES, arrival } from './arrival';
import { ARRIVAL_STREET } from './arrivalStreet';
import { EXITS, TERMINAL } from './terminalLayout';

beforeAll(async () => {
  await RAPIER.init();
});

const street = arrival.walls.slice(-ARRIVAL_STREET.length);
const before = arrival.walls.slice(0, -ARRIVAL_STREET.length);
const outdoors = (p: Vec3): boolean => p.z < TERMINAL.z1 || p.x > TERMINAL.x1;

// Metres on the ground plane from a point to a box turned about y.
function away(box: Box, x: number, z: number): number {
  const yaw = 2 * Math.atan2(box.rot.y, box.rot.w);
  const dx = x - box.center.x;
  const dz = z - box.center.z;
  const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  return Math.hypot(Math.max(Math.abs(lx) - box.halfExtents.x, 0), Math.max(Math.abs(lz) - box.halfExtents.z, 0));
}

// The points of a box's footprint, every quarter metre.
function footprint(box: Box): [number, number][] {
  const yaw = 2 * Math.atan2(box.rot.y, box.rot.w);
  const { x: hx, z: hz } = box.halfExtents;
  const out: [number, number][] = [];
  const nx = Math.ceil((2 * hx) / 0.25);
  const nz = Math.ceil((2 * hz) / 0.25);
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const lx = -hx + (2 * hx * i) / nx;
      const lz = -hz + (2 * hz * j) / nz;
      out.push([box.center.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), box.center.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)]);
    }
  }
  return out;
}

const overlapHeight = (a: Box, b: Box) => Math.abs(a.center.y - b.center.y) < a.halfExtents.y + b.halfExtents.y - 0.05;
const label = (i: number) => `${ARRIVAL_STREET[i]!.kind} ${ARRIVAL_STREET[i]!.x},${ARRIVAL_STREET[i]!.z}`;

// Points every half metre along the outdoor stretches of a route, with how far along it they are.
function walk(points: readonly Vec3[]): { p: Vec3; at: number }[] {
  const out: { p: Vec3; at: number }[] = [];
  let gone = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d < length; d += 0.5) {
      const t = d / length;
      out.push({ p: vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t), at: gone + d });
    }
    gone += length;
  }
  return out;
}

describe('the street outside the terminal', () => {
  test('is the last of the wall boxes, one for each item, standing on its floor', () => {
    expect(street).toHaveLength(ARRIVAL_STREET.length);
    street.forEach((box, i) => {
      const item = ARRIVAL_STREET[i]!;
      const floor = box.center.y - box.halfExtents.y;
      const under = item.y ?? Math.max(groundHeightAt(arrival.ground, item.x, item.z) ?? -Infinity, terrainHeightAt(arrival, item.x, item.z) ?? -Infinity);
      expect(box.halfExtents.x * 2, label(i)).toBeCloseTo(item.w);
      expect(floor, label(i)).toBeCloseTo(under);
      for (const [x, z] of footprint(box)) {
        const ground = Math.max(groundHeightAt(arrival.ground, x, z) ?? -Infinity, terrainHeightAt(arrival, x, z) ?? -Infinity);
        expect(Math.abs(ground - floor), label(i)).toBeLessThan(0.45);
      }
    });
  });

  test('keeps a metre clear of every route', () => {
    const near: string[] = [];
    for (const route of ARRIVAL_ROUTES) {
      for (const { p } of walk(route.points)) {
        street.forEach((box, i) => {
          if (Math.abs(box.center.y - box.halfExtents.y - p.y) < 1.5 && away(box, p.x, p.z) < 1) near.push(`${route.id}: ${label(i)}`);
        });
      }
    }
    expect([...new Set(near)]).toEqual([]);
  });

  test('stands into nothing that was there, and no item into another', () => {
    const clash: string[] = [];
    street.forEach((box, i) => {
      const points = footprint(box);
      before.forEach((other) => {
        if (overlapHeight(box, other) && points.some(([x, z]) => away(other, x, z) < 0.02)) clash.push(`${label(i)} in ${other.center.x},${other.center.z}`);
      });
      street.forEach((other, j) => {
        // A door hangs on its taxi, and a flag stands in its foot.
        const joined = (kind: string) => kind === 'taxi-door' || kind === 'flag-base';
        if (j <= i || joined(ARRIVAL_STREET[i]!.kind) || joined(ARRIVAL_STREET[j]!.kind)) return;
        if (overlapHeight(box, other) && points.some(([x, z]) => away(other, x, z) < 0.02)) clash.push(`${label(i)} in ${label(j)}`);
      });
    });
    expect(clash).toEqual([]);
  });

  test('keeps a metre clear of every pickup, prop, spot, the vehicle and the finish', () => {
    const places = [
      ...[...arrival.pickups, ...arrival.props].map((p) => p.pose.pos),
      ...(arrival.spots ?? []).map((p) => p.pos),
      arrival.playerStart!.pos,
      arrival.finish.center,
    ];
    const near: string[] = [];
    street.forEach((box, i) => {
      for (const p of places) if (Math.abs(box.center.y - box.halfExtents.y - p.y) < 1.5 && away(box, p.x, p.z) < 1) near.push(`${label(i)} by ${p.x},${p.z}`);
    });
    expect(near).toEqual([]);
  });

  test('leaves the three exits open onto the forecourt', () => {
    for (const [from, to] of EXITS) {
      for (let x = from + 0.5; x <= to - 0.5; x += 0.5) {
        for (let z = TERMINAL.z1 - 0.5; z >= TERMINAL.z1 - 4; z -= 0.5) expect(street.every((box) => away(box, x, z) > 0.4), `${x},${z}`).toBe(true);
      }
    }
  });

  test('gives cover every 12 m at most along the routes out of doors', () => {
    const covers = arrival.walls.filter((box) => box.halfExtents.y >= 0.45 && box.halfExtents.y < 2.6 && Math.max(box.halfExtents.x, box.halfExtents.z) >= 0.55);
    for (const route of ARRIVAL_ROUTES) {
      let last: number | null = null;
      for (const { p, at } of walk(route.points)) {
        // The apron behind the building is furnished with the terminal, and the finish is open ground for the car.
        const counted = outdoors(p) && !(p.z > 26) && !(p.z < -96);
        if (!counted) last = null;
        else {
          last ??= at;
          if (covers.some((box) => Math.abs(box.center.y - box.halfExtents.y - p.y) < 1.5 && away(box, p.x, p.z) <= 6)) last = at;
          expect(at - last, `${route.id} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  test('takes nowhere away from the enemies: what they could walk to before, they can still', () => {
    const bare: BuiltCourse = { ...arrival, walls: before };
    const start = arrival.playerStart!.pos;
    const was = enemyNavOf(bare);
    const is = enemyNavOf(arrival);
    const wasField = was.field(start, Infinity);
    const isField = is.field(start, Infinity);
    const lost: string[] = [];
    for (let x = -108; x <= 108; x += 2) {
      for (let z = -128; z <= 24; z += 2) {
        const p = vec3(x, Math.max(groundHeightAt(arrival.ground, x, z) ?? 0, terrainHeightAt(arrival, x, z) ?? 0), z);
        if (street.some((box) => away(box, x, z) < 1.2)) continue;
        if (was.distance(wasField!, p) !== null && is.distance(isField!, p) === null) lost.push(`${x},${z}`);
      }
    }
    expect(lost).toEqual([]);
  }, 60_000);
});
