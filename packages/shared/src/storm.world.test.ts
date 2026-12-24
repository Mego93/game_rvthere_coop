import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { getCourse } from './courses/index';
import type { BuiltCourse } from './course';
import { NEUTRAL_INPUT, type InputFields } from './protocol';
import { IDENTITY, vec3 } from './math';
import { PUDDLE_GRIP } from './story/constants';
import { createWorld, type World, type WorldOptions } from './world';

beforeAll(async () => {
  await RAPIER.init();
});

const spawnOf = (course: BuiltCourse) => course.checkpoints[0]!.spawn.pos;
const worldOf = (options: Partial<WorldOptions> = {}, course = getCourse('test')) => createWorld(RAPIER, { courseId: 'test', vehicleId: 'lodgy', weather: 'rain', story: true, ...options }, course);
const step = (world: World, fields: Partial<InputFields> = {}, ticks = 1) => {
  for (let i = 0; i < ticks; i += 1) world.step(new Map([['a', { ...NEUTRAL_INPUT, ...fields }]]));
};
const seated = (options: Partial<WorldOptions> = {}, course = getCourse('test')) => {
  const world = worldOf(options, course);
  world.addPlayer('a');
  world.debugSeat('a', 'driver');
  step(world, {}, 60);
  return world;
};
const seat = (world: World) => world.snapshot().players[0]!.seat;

describe('lockedSeats', () => {
  test.each([[false, null], [true, 'driver']] as const)('%s: interact from the wheel leaves the seat %s', (lockedSeats, after) => {
    const world = seated({ lockedSeats });
    step(world, { interact: true }, 2);
    expect(seat(world)).toBe(after);
    world.dispose();
  });
});

test('stopVehicle leaves the car standing where it is', () => {
  const world = seated();
  step(world, { moveY: 1 }, 120);
  const before = world.snapshot().vehicle;
  expect(Math.hypot(before.linvel.x, before.linvel.z)).toBeGreaterThan(3);
  world.stopVehicle();
  const after = world.snapshot().vehicle;
  expect(Math.hypot(after.linvel.x, after.linvel.y, after.linvel.z)).toBe(0);
  expect(after.pos).toEqual(before.pos);
  world.dispose();
});

test("the tyres hold less in a puddle, by the puddle's share of the rain's grip", () => {
  const flat = getCourse('test');
  const at = spawnOf(flat);
  const wet: BuiltCourse = { ...flat, puddles: [{ center: vec3(at.x, at.y, at.z), halfExtents: vec3(5, 2, 3), rot: IDENTITY }] };
  const dry = seated({}, flat);
  const inside = seated({}, wet);
  const grip = (world: World) => world.debug().wheelFrictionSlips[0]!;
  expect(grip(inside)).toBeCloseTo(grip(dry) * PUDDLE_GRIP, 5);
  inside.teleportPlayer('a', at);
  inside.parkVehicle({ pos: vec3(at.x + 20, at.y, at.z), rot: IDENTITY });
  step(inside, {}, 60);
  expect(grip(inside)).toBeCloseTo(grip(dry), 5);
  dry.dispose();
  inside.dispose();
});
