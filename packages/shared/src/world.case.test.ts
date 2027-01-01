import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { PLAYER_CONTROLLER_OFFSET, PLAYER_SPRINT_SPEED, PLAYER_WALK_SPEED, TICK_RATE } from './constants';
import { getCourse } from './courses';
import { vec3 } from './math';
import { createPredictor, predictedFrom } from './predictor';
import { NEUTRAL_INPUT, type PlayerInput } from './protocol';
import { CASE_WALK } from './story/constants';
import { VEHICLES } from './vehicles';
import { createWorld, type World } from './world';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const START = vec3(100, PLAYER_CONTROLLER_OFFSET, 20);
const input = (fields: Partial<PlayerInput> = {}): PlayerInput => ({ ...NEUTRAL_INPUT, seq: 0, ...fields });
const me = (world: World) => world.snapshot().players[0]!;
const run = (world: World, fields: Partial<PlayerInput>, ticks: number) => {
  for (let i = 0; i < ticks; i++) world.step(new Map([['p', input(fields)]]));
};
const fresh = (): World => {
  const world = createWorld(RAPIER, { courseId: 'test', vehicleId: 'lodgy' });
  worlds.push(world);
  world.addPlayer('p');
  world.teleportPlayer('p', START);
  run(world, {}, 10);
  return world;
};
const speed = (world: World) => Math.hypot(me(world).walk.x, me(world).walk.z);

describe('a suitcase in the hand', () => {
  test('is carried at 80 % of the walk, with no sprint', () => {
    const world = fresh();
    expect(world.holdCase('p', true)).toBe(true);
    expect(me(world).hands).toBe('case');
    run(world, { moveY: 1, sprint: true }, 2 * TICK_RATE);
    expect(speed(world)).toBeCloseTo(PLAYER_WALK_SPEED * CASE_WALK, 1);
    expect(predictedFrom(me(world))).toMatchObject({ suitcase: true, carrying: true });
    expect(world.holdCase('p', false)).toBe(true);
    run(world, { moveY: 1, sprint: true }, 2 * TICK_RATE);
    expect(speed(world)).toBeCloseTo(PLAYER_SPRINT_SPEED, 1);
  });

  test('is walked the same by the predictor', () => {
    const world = fresh();
    world.holdCase('p', true);
    run(world, {}, 1);
    const predictor = createPredictor(RAPIER, getCourse('test'), VEHICLES.lodgy);
    let state = predictedFrom(me(world));
    const fields = input({ moveY: 1, sprint: true });
    for (let i = 0; i < TICK_RATE; i++) state = predictor.stepPlayer(state, fields, { jump: false, crouch: false });
    expect(Math.hypot(state.walk.x, state.walk.z)).toBeCloseTo(PLAYER_WALK_SPEED * CASE_WALK, 1);
    predictor.dispose();
  });

  test('stops shooting and boarding, and the use key does not throw it away', () => {
    const world = createWorld(RAPIER, { courseId: 'test', vehicleId: 'lodgy' });
    worlds.push(world);
    world.addPlayer('p');
    run(world, {}, 10);
    world.holdCase('p', true);
    const ammo = me(world).ammo;
    run(world, { fire: true }, TICK_RATE);
    expect(me(world).ammo).toBe(ammo);
    run(world, { interact: true }, 1);
    run(world, {}, 2);
    expect(me(world).seat).toBeNull();
    expect(me(world).hands).toBe('case');
  });

  test('a seated friend cannot take one', () => {
    const world = fresh();
    world.debugSeat('p', 'driver');
    expect(world.holdCase('p', true)).toBe(false);
    expect(me(world).hands).toBeNull();
  });
});

describe('a road that is never won', () => {
  test.each([[true, 'running'], [false, 'won']] as const)('openEnded %s: the car in the finish leaves the world %s', (openEnded, state) => {
    const course = getCourse('airport-road');
    const world = createWorld(RAPIER, { courseId: course.id, vehicleId: 'lodgy', ...(openEnded ? { openEnded: true } : {}) });
    worlds.push(world);
    world.addPlayer('p');
    world.parkVehicle({ pos: vec3(course.finish.center.x, 0, course.finish.center.z), rot: course.finish.rot });
    for (let i = 0; i < 5; i++) world.step(new Map());
    expect(world.status().state).toBe(state);
  });
});
