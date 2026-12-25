import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { hashSeed } from '../ambient';
import { ROAD_WIDTH, TICK_RATE } from '../constants';
import { routeFrame } from '../corridor';
import { insideBox } from '../checkpoints';
import { segmentAlongLength, type SegmentDef } from '../segments';
import { getVehicleConfig } from '../vehicles';
import { createWorld, type WorldEvent } from '../world';
import { driveWorld } from './driveRig';
import { footOfBox, overlap } from './footprint';
import { courseIds, getCourse, getCourseDef } from './index';
import { airportHomeDef } from './reverse';
import { PUDDLE_ALONGS, PUDDLE_LENGTH } from './storm';

declare const console: { info(...args: unknown[]): void };

beforeAll(async () => {
  await RAPIER.init();
});

const pin = (value: unknown): number => hashSeed(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));
const length = (s: SegmentDef) => segmentAlongLength(s);

describe('the road home through the storm', () => {
  const course = getCourse('storm-home');
  const def = getCourseDef('storm-home')!;
  const old = airportHomeDef();
  const frame = routeFrame(course);

  test('leaves the road home from the airport as it was', () => {
    expect(pin(old)).toBe(1238982155);
    expect(pin(getCourse('airport-home'))).toBe(1032695092);
  });

  test('is that road, with the same lengths and bends, the mud, and nothing to get out for', () => {
    expect(courseIds()).not.toContain('storm-home');
    expect(def.segments.map((s) => [length(s), 'curve' in s ? s.curve : undefined])).toEqual(old.segments.map((s) => [length(s), 'curve' in s ? s.curve : undefined]));
    expect(def.segments.every((s) => s.type === 'road')).toBe(true);
    const hazards = def.segments.flatMap((s) => (s.type === 'road' ? (s.hazards ?? []) : []));
    expect(new Set(hazards.map((h) => h.kind))).toEqual(new Set(['mud']));
    expect([course.props, course.stops, course.coins, course.pickups, course.anchors]).toEqual([[], [], [], [], []]);
    expect(course.ambient).toBeUndefined();
  });

  test('has checkpoints along it, the first at the start', () => {
    expect(course.checkpoints.length).toBeGreaterThan(5);
    expect(frame.nearest(course.checkpoints[0]!.spawn.pos.x, course.checkpoints[0]!.spawn.pos.z).along).toBeLessThan(10);
  });

  test('has eight puddles of 6 m, 150 m apart, clear of the ends and of tight bends', () => {
    expect(course.puddles).toHaveLength(8);
    PUDDLE_ALONGS.forEach((along, i) => {
      const half = PUDDLE_LENGTH / 2;
      expect(along - half).toBeGreaterThanOrEqual(80);
      expect(along + half).toBeLessThanOrEqual(frame.total - 80);
      if (i > 0) expect(along - PUDDLE_ALONGS[i - 1]!).toBeGreaterThanOrEqual(150);
      expect(course.puddles![i]!.halfExtents.z * 2).toBe(PUDDLE_LENGTH);
      let from = 0;
      for (const s of def.segments) {
        const to = from + length(s);
        if (s.type === 'road' && s.curve && to > along - half && from < along + half) expect(s.length / Math.abs(s.curve), `puddle ${i}`).toBeGreaterThanOrEqual(60);
        from = to;
      }
    });
  });

  test("keeps the driver's road free of anything solid", () => {
    const walls = course.walls.map((w, i) => footOfBox(`wall-${i}`, w));
    const blocked: string[] = [];
    for (let along = 0; along <= frame.total; along += 2) {
      const at = frame.pointAt(along);
      const lane = { id: 'road', x: at.x, z: at.z, hx: ROAD_WIDTH / 2, hz: 1, yaw: Math.atan2(-at.tx, -at.tz) };
      for (const wall of walls) if (Math.hypot(wall.x - at.x, wall.z - at.z) < wall.hz + wall.hx + 8 && overlap(lane, wall)) blocked.push(`${wall.id} at ${along}`);
    }
    expect(blocked.slice(0, 10)).toEqual([]);
  });

  test('a scripted Lodgy drives it all at 70 km/h in the rain without leaving it, in 160 to 200 s', () => {
    const world = createWorld(RAPIER, { courseId: 'storm-home', vehicleId: 'lodgy', story: true, lockedSeats: true, harmless: true, weather: 'rain' });
    world.addPlayer('p1');
    world.debugSeat('p1', 'driver');
    const events: WorldEvent[] = [];
    // The car's side may not cross the road's edge.
    const edge = ROAD_WIDTH / 2 - getVehicleConfig('lodgy').halfExtents.x;
    let ticks = 0;
    let widest = 0;
    let puddles = 0;
    let wet = false;
    let fastest = 0;
    while (ticks < 260 * TICK_RATE && !insideBox(world.snapshot().vehicle.pos, course.finish)) {
      driveWorld(world, 'p1', Infinity, { timeoutTicks: 1, cruise: 70 / 3.6, events });
      ticks += 1;
      const { pos, linvel } = world.snapshot().vehicle;
      widest = Math.max(widest, frame.nearest(pos.x, pos.z).d);
      fastest = Math.max(fastest, Math.hypot(linvel.x, linvel.z));
      const inPuddle = course.puddles!.some((p) => insideBox(pos, p));
      if (inPuddle && !wet) puddles += 1;
      wet = inPuddle;
    }
    console.info(`storm road: ${(ticks / TICK_RATE).toFixed(1)} s, at most ${widest.toFixed(2)} m off the middle, top ${(fastest * 3.6).toFixed(0)} km/h`);
    expect(insideBox(world.snapshot().vehicle.pos, course.finish)).toBe(true);
    expect(widest).toBeLessThanOrEqual(edge);
    expect(puddles).toBe(8);
    expect(ticks / TICK_RATE).toBeGreaterThanOrEqual(160);
    expect(ticks / TICK_RATE).toBeLessThanOrEqual(200);
    expect(events.filter((e) => e.kind === 'impact' || e.kind === 'vehicleLost' || e.kind === 'outOfBounds')).toEqual([]);
    expect(world.snapshot().vehicle.health).toBe(1);
    world.dispose();
  }, 600_000);
});
