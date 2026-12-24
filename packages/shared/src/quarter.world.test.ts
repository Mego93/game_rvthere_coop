import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { PLAYER_MAX_HEALTH, TICK_RATE } from './constants';
import type { BuiltCourse } from './course';
import { quarter } from './courses/quarter';
import { QUARTER_BAY, quarterHeight } from './courses/quarterLayout';
import { quatFromAxisAngle, vec3, type Pose } from './math';
import { NEUTRAL_INPUT, parseServerMessage, type InputFields } from './protocol';
import { KNOCK_GAP_SECONDS } from './story/constants';
import { createWorld, type World, type WorldEvent } from './world';

declare const console: { info(...args: unknown[]): void };
declare const performance: { now(): number };

const worlds: World[] = [];
beforeAll(async () => {
  await RAPIER.init();
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

// The quarter with one car lane: north up the start boulevard, or none.
const withLane = (): BuiltCourse => ({
  ...quarter,
  quarter: { ...quarter.quarter!, lanes: [{ id: 'test-car', kind: 'car', speed: 10, closed: true, yields: [], points: [[43, 280], [43, 80], [34, 80], [34, 280]] }] },
});

function make(course: BuiltCourse = quarter, friends = 1): World {
  const world = createWorld(RAPIER, { courseId: 'quarter', vehicleId: 'lodgy', story: true }, course);
  worlds.push(world);
  for (let i = 1; i <= friends; i++) world.addPlayer(`p${i}`);
  return world;
}

const run = (world: World, seconds: number, inputs: () => Map<string, InputFields> = () => new Map()): WorldEvent[] => {
  const events: WorldEvent[] = [];
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) events.push(...world.step(inputs()));
  return events;
};

const heading = (yaw: number) => quatFromAxisAngle(vec3(0, 1, 0), yaw);
const park = (x: number, z: number, yaw: number): Pose => ({ pos: vec3(x, quarterHeight(z), z), rot: heading(yaw) });

describe('the world of the quarter', () => {
  test('has its 24 vehicles in the snapshot whatever the number of players, and other courses none', () => {
    expect(make(quarter, 1).snapshot().traffic).toHaveLength(24);
    expect(make(quarter, 6).snapshot().traffic).toHaveLength(24);
    const villa = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(villa);
    expect(villa.snapshot().traffic).toBeUndefined();
  });

  test('its snapshot, vehicles and all, is one the page accepts', () => {
    const snapshot = make(quarter, 6).snapshot();
    const read = parseServerMessage(JSON.stringify({ type: 'snapshot', ackSeq: 0, full: true, ...snapshot }));
    expect(read).not.toBeNull();
    expect((read as { traffic?: unknown[] }).traffic).toHaveLength(24);
  });

  test('parkVehicle sets the car down at rest where it is put', () => {
    const world = make();
    run(world, 1);
    world.parkVehicle(park(QUARTER_BAY.x, QUARTER_BAY.z, QUARTER_BAY.yaw));
    run(world, 1);
    const { pos, linvel, health } = world.snapshot().vehicle;
    expect(pos.x).toBeCloseTo(QUARTER_BAY.x, 1);
    expect(pos.z).toBeCloseTo(QUARTER_BAY.z, 1);
    expect(Math.hypot(linvel.x, linvel.z)).toBeLessThan(0.05);
    expect(health).toBe(1);
  });

  test('giveItem puts the thing in a free slot, and says when it cannot', () => {
    const world = make();
    expect(world.giveItem('p1', 'healthKit')).toBe(true);
    expect(world.snapshot().players[0]!.inventory).toEqual(['healthKit', null, null]);
    expect(world.giveItem('p1', 'healthKit')).toBe(true);
    expect(world.giveItem('p1', 'healthKit')).toBe(true);
    expect(world.giveItem('p1', 'healthKit')).toBe(false);
    expect(world.giveItem('nobody', 'healthKit')).toBe(false);
  });

  test('touching a parked neighbour is one knock, however long it lasts, and another only after a gap', () => {
    const world = make(quarter, 1);
    world.debugSeat('p1', 'driver');
    const west = () => world.parkVehicle(park(QUARTER_BAY.x - 0.5, QUARTER_BAY.z, QUARTER_BAY.yaw));
    west();
    expect(run(world, 1).filter((e) => e.kind === 'knock')).toEqual([]);
    // Forward, heading west, into the neighbour ahead, and held against it.
    const forward = () => new Map([['p1', { ...NEUTRAL_INPUT, moveY: 0.6 }]]);
    const first = run(world, 6, forward).filter((e) => e.kind === 'knock');
    expect(first).toHaveLength(1);
    expect(first[0]!.pos).toBeDefined();
    west();
    run(world, KNOCK_GAP_SECONDS + 0.5);
    expect(run(world, 6, forward).filter((e) => e.kind === 'knock')).toHaveLength(1);
  });
});

describe('hits (rule 11)', () => {
  // Both friends and the car well away from the test lane.
  const meet = () => {
    const world = make(withLane(), 2);
    world.parkVehicle(park(10, -33, Math.PI / 2));
    world.teleportPlayer('p1', vec3(30, quarterHeight(-30) + 0.2, -30));
    world.teleportPlayer('p2', vec3(32, quarterHeight(-30) + 0.2, -30));
    return world;
  };

  test('the Lodgy into the back of a car is damaged, nobody in it is, and the car stops with its horn', () => {
    const world = make(withLane(), 1);
    world.debugSeat('p1', 'driver');
    // Stand across its way until it has stopped, then back off and ram it.
    world.parkVehicle(park(43, 150, 0));
    run(world, 40, () => new Map([['p1', { ...NEUTRAL_INPUT, jump: true }]]));
    const stopped = world.snapshot().traffic!.filter((v) => v.speed === 0 && Math.abs(v.x - 43) < 1 && v.z > 150);
    expect(stopped.length).toBeGreaterThan(0);
    const target = Math.min(...stopped.map((v) => v.z));
    world.parkVehicle(park(43, target - 20, Math.PI));
    const events = run(world, 3, () => new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1 }]]));
    const snapshot = world.snapshot();
    expect(snapshot.vehicle.health).toBeLessThan(1);
    expect(snapshot.players[0]!.health).toBe(PLAYER_MAX_HEALTH);
    expect(events.some((e) => e.kind === 'impact')).toBe(true);
    expect(events.some((e) => e.kind === 'honk')).toBe(true);
  });

  test('a friend on foot hit at speed is pushed and hurt', () => {
    const world = meet();
    // Wait for a car coming north up the boulevard, then drop him just ahead of it.
    let car = world.snapshot().traffic![0]!;
    for (let i = 0; i < 60 * TICK_RATE; i++) {
      world.step(new Map());
      const found = world.snapshot().traffic!.find((v) => Math.abs(v.x - 43) < 0.5 && v.speed > 9 && v.z > 120 && v.z < 250);
      if (found) {
        car = found;
        break;
      }
    }
    expect(car.speed).toBeGreaterThan(9);
    world.teleportPlayer('p1', vec3(43, quarterHeight(car.z - 3.2) + 0.1, car.z - 3.2));
    run(world, 0.6);
    const me = world.snapshot().players[0]!;
    expect(me.health).toBeLessThan(PLAYER_MAX_HEALTH);
    expect(me.health).toBeGreaterThan(30);
    expect(me.pos.z).toBeLessThan(car.z - 4);
  });
});

describe('cost (rule 12)', () => {
  test('traffic takes at most 1 ms a tick with six players', () => {
    const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
    const bare: BuiltCourse = { ...quarter, quarter: { ...quarter.quarter!, lanes: [] } };
    const measure = (course: BuiltCourse) => {
      const world = createWorld(RAPIER, { courseId: 'quarter', vehicleId: 'lodgy', story: true }, course);
      for (let i = 1; i <= 6; i++) world.addPlayer(`p${i}`);
      run(world, 5);
      expect(world.snapshot().traffic?.length ?? 0).toBe(course === bare ? 0 : 24);
      const ticks = 1200;
      const from = performance.now();
      for (let t = 0; t < ticks; t++) world.step(new Map());
      const mean = (performance.now() - from) / ticks;
      world.dispose();
      return mean;
    };
    const costs = Array.from({ length: 5 }, () => measure(quarter) - measure(bare));
    console.info(`quarter traffic: ${median(costs).toFixed(3)} ms a tick (runs ${costs.map((c) => c.toFixed(3)).join(', ')})`);
    // The lowest run is the one least slowed by whatever else the machine is doing; the median is for reading.
    expect(Math.min(...costs)).toBeLessThanOrEqual(1);
  }, 120_000);
});
