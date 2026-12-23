import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { TICK_DT, TICK_RATE } from './constants';
import type { Box, BuiltCourse } from './course';
import { buildCourse } from './courses/build';
import { getCourse } from './courses/index';
import { DEEP_PIT, SHALLOW_PIT } from './courses/terrain';
import { IDENTITY, rotate, vec3, type Pose } from './math';
import type { SegmentDef } from './segments';
import { createRig, type Rig } from './testRig';
import type { VehicleControls } from './vehicle';
import type { VehicleId } from './vehicles';

beforeAll(async () => {
  await RAPIER.init();
});

const ORIGIN: Pose = { pos: vec3(0, 0, 0), rot: IDENTITY };

const flat = (walls: Box[] = []): BuiltCourse => ({
  ...getCourse('test'),
  walls,
  props: [],
  ground: [{ center: vec3(0, -0.5, 0), halfExtents: vec3(2000, 0.5, 2000), rot: IDENTITY, surface: 'road' }],
});

function settled(id: VehicleId, course = flat()): Rig {
  const rig = createRig(RAPIER, id, ORIGIN, course);
  rig.run(2);
  return rig;
}

function launched(id: VehicleId, kmh: number, course = flat()): Rig {
  const rig = settled(id, course);
  rig.vehicle.body.setLinvel({ x: 0, y: 0, z: -kmh / 3.6 }, true);
  rig.run(0.5, { throttle: 0.3 });
  return rig;
}

// The largest roll and pitch (degrees) and the smallest up.y over a run.
function lean(rig: Rig, seconds: number, controls: (t: number, speed: number) => Partial<VehicleControls>) {
  let roll = 0;
  let pitch = 0;
  let up = 1;
  const degrees = (y: number) => (Math.abs(Math.asin(Math.max(-1, Math.min(1, y)))) * 180) / Math.PI;
  for (let i = 0; i < seconds * TICK_RATE; i++) {
    rig.run(TICK_DT, controls(i * TICK_DT, rig.vehicle.forwardSpeed()));
    const rot = rig.vehicle.body.rotation();
    roll = Math.max(roll, degrees(rotate(rot, vec3(1, 0, 0)).y));
    pitch = Math.max(pitch, degrees(rotate(rot, vec3(0, 0, -1)).y));
    up = Math.min(up, rotate(rot, vec3(0, 1, 0)).y);
  }
  return { roll, pitch, up };
}

const hold = (kmh: number, speed: number) => Math.max(0, Math.min(1, (kmh / 3.6 - speed) * 0.8 + 0.15));
const slalom = (kmh: number) => (t: number, speed: number) => ({ throttle: hold(kmh, speed), steer: Math.sin((2 * Math.PI * t) / 3) });

// Top speed in km/h and seconds to 100 km/h (Infinity if never) at full throttle on flat road.
function sprint(id: VehicleId): { top: number; to100: number } {
  const rig = settled(id);
  let top = 0;
  let to100 = Infinity;
  for (let i = 0; i < 40 * TICK_RATE; i++) {
    rig.vehicle.addFuel(1);
    rig.run(TICK_DT, { throttle: 1 });
    const kmh = rig.vehicle.forwardSpeed() * 3.6;
    top = Math.max(top, kmh);
    if (to100 === Infinity && kmh >= 100) to100 = (i + 1) * TICK_DT;
  }
  return { top, to100 };
}

describe('speed targets', () => {
  test('1: the Lodgy tops out about 150 km/h and reaches 100 km/h in about 6 s', () => {
    const { top, to100 } = sprint('lodgy');
    expect(top).toBeGreaterThan(145);
    expect(top).toBeLessThan(155);
    expect(to100).toBeGreaterThan(5.5);
    expect(to100).toBeLessThan(6.5);
  });

  test('2: the RV tops out about 80 km/h', () => {
    const { top } = sprint('rv');
    expect(top).toBeGreaterThan(77);
    expect(top).toBeLessThan(83);
  });

  test('3: the buggy tops out about 140 km/h', () => {
    const { top } = sprint('buggy');
    expect(top).toBeGreaterThan(135);
    expect(top).toBeLessThan(145);
  });
});

describe('steadiness', () => {
  // Limits are a little over half of the values measured before step 45 (1.86, 1.29, 3.44 degrees).
  test.each([
    ['lodgy', 60, 1],
    ['rv', 50, 0.75],
    ['buggy', 60, 2],
  ] as const)('4: the %s braking from %i km/h pitches under %f degrees', (id, kmh, limit) => {
    expect(lean(launched(id, kmh), 4, () => ({ brake: true })).pitch).toBeLessThan(limit);
  });

  // Before: 0.96, 1.30, 1.57 degrees.
  test.each([
    ['lodgy', 60, 0.6],
    ['rv', 50, 0.8],
    ['buggy', 60, 1],
  ] as const)('5: the %s in a full-lock slalom at %i km/h rolls under %f degrees', (id, kmh, limit) => {
    expect(lean(launched(id, kmh), 9, slalom(kmh)).roll).toBeLessThan(limit);
  });

  test.each([
    ['lodgy', 100],
    ['lodgy', 150],
    ['rv', 80],
    ['buggy', 100],
    ['buggy', 140],
  ] as const)('6: the %s stays upright in a full-lock slalom at %i km/h', (id, kmh) => {
    expect(lean(launched(id, kmh), 9, slalom(kmh)).up).toBeGreaterThan(0.99);
  });
});

describe('thin walls at speed', () => {
  // A 0.2 m wall across the road, and one along it met at 30 degrees.
  const across: Box = { center: vec3(0, 2, -40), halfExtents: vec3(30, 2, 0.1), rot: IDENTITY };
  const beside: Box = { center: vec3(8, 2, -40), halfExtents: vec3(0.1, 2, 60), rot: IDENTITY };

  test.each(['lodgy', 'rv', 'buggy'] as const)('7: the %s at 162 km/h does not pass through', (id) => {
    const head = settled(id, flat([across]));
    head.vehicle.body.setLinvel({ x: 0, y: 0, z: -45 }, true);
    head.run(2, { throttle: 1 });
    expect(head.vehicle.state().pos.z).toBeGreaterThan(across.center.z);

    const glance = settled(id, flat([beside]));
    glance.vehicle.body.setLinvel({ x: 22, y: 0, z: -39 }, true);
    glance.run(2, { throttle: 1 });
    expect(glance.vehicle.state().pos.x).toBeLessThan(beside.center.x);
  });
});

describe('the RV low gear', () => {
  const road = (length: number): SegmentDef => ({ type: 'road', length });
  const through = (middle: SegmentDef) => buildCourse({ id: 'low-gear', segments: [road(80), middle, road(80)], targetTime: 100 });

  // Full throttle from 22 m/s at the first checkpoint: the slowest speed and lowest up.y over 150 m, and the health left.
  function pass(middle: SegmentDef, seconds: number) {
    const course = through(middle);
    const spawn = course.checkpoints[0]!.spawn;
    const rig = createRig(RAPIER, 'rv', spawn, course);
    rig.run(1);
    const forward = rotate(spawn.rot, vec3(0, 0, -1));
    rig.vehicle.body.setLinvel({ x: forward.x * 22, y: 0, z: forward.z * 22 }, true);
    // Setting the velocity counts as a jolt: its damage lands on the next ticks and is undone.
    rig.run(2 * TICK_DT, { throttle: 1 });
    rig.vehicle.repair(1);
    let slowest = Infinity;
    let up = 1;
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      rig.run(TICK_DT, { throttle: 1 });
      slowest = Math.min(slowest, rig.vehicle.forwardSpeed());
      up = Math.min(up, rotate(rig.vehicle.body.rotation(), vec3(0, 1, 0)).y);
    }
    return { course, slowest, up, health: rig.vehicle.health() };
  }

  test('8: a shallow pit has no low gear, and the RV keeps its speed through it without damage', () => {
    const run = pass(SHALLOW_PIT, 6);
    expect(run.course.lowGear ?? []).toEqual([]);
    expect(run.slowest).toBeGreaterThan(19);
    expect(run.up).toBeGreaterThan(0.95);
    expect(run.health).toBe(1);
  });

  test.each([
    ['a deep pit', DEEP_PIT],
    ['a broken bridge', { type: 'bridge', length: 80, broken: true }],
  ] as const)('9: the RV crawls at %s', (_name, middle) => {
    const run = pass(middle, 6);
    expect(run.course.lowGear).toHaveLength(1);
    expect(run.slowest).toBeLessThan(14);
  });
});
