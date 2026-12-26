import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { PLAYER_CONTROLLER_OFFSET } from './constants';
import { carryRider, createBalloonSky, roundSky, skyHeight, type SkyState } from './balloonSky';
import { basketY, burn, newFlight, skyOf, stepFlight, takeBurner, type FlightFriend } from './story/flight';
import { vec3 } from './math';

beforeAll(async () => {
  await RAPIER.init();
});

const rest: SkyState = { stop: 0, from: 0, to: 0, t: 0, wait: 0, move: 1 };

describe('the sky a step is taken in', () => {
  test('the basket’s height is the flight’s through burns, rides and the sunrise', () => {
    const f = newFlight({ missing: [], rand: () => 0 });
    const friends: FlightFriend[] = [{ id: 'huu', pos: vec3(0, 0, 0), grounded: true, health: 100 }];
    const dt = 1 / 60;
    let burns = 0;
    for (let i = 0; i < 60 * 600 && !f.over; i++) {
      friends[0]!.pos = vec3(0, basketY(f), 0);
      if (i % 300 === 0) {
        takeBurner(f, 'huu');
        if (burn(f, 'huu', burns % 2 === 0 ? 1 : -1) || burn(f, 'huu', burns % 2 === 0 ? -1 : 1)) burns += 1;
      }
      stepFlight(f, dt, friends);
      expect(skyHeight(skyOf(f))).toBeCloseTo(basketY(f), 6);
    }
    expect(burns).toBeGreaterThan(3);
    expect(f.over).toBe(true);
  });
  test('looking ahead moves along the same motion and stops at its end', () => {
    const up: SkyState = { ...rest, from: 0, to: 2.5, t: 1, wait: 1, move: 3 };
    expect(skyHeight(up)).toBe(0);
    expect(skyHeight(up, 1.5)).toBeCloseTo(1.25);
    expect(skyHeight(up, 100)).toBe(2.5);
    expect(skyHeight(rest, 100)).toBe(0);
  });
  test('who stands on the floor goes with it, one in the air only when it catches him', () => {
    const rider = (y: number, grounded: boolean, x = 0) => ({ pos: vec3(x, y, 0), grounded, vy: -1 });
    const standing = rider(PLAYER_CONTROLLER_OFFSET, true);
    carryRider(standing, 0, 0.02);
    expect(standing.pos.y).toBeCloseTo(0.02 + PLAYER_CONTROLLER_OFFSET + 0.002, 6);
    carryRider(standing, 0.02, 0);
    expect(standing.pos.y).toBeCloseTo(PLAYER_CONTROLLER_OFFSET + 0.002, 6);
    const jumping = rider(0.8, false);
    carryRider(jumping, 0, 0.02);
    expect(jumping.pos.y).toBe(0.8);
    const landing = rider(0.01, false);
    carryRider(landing, 0, 0.02);
    expect(landing).toMatchObject({ grounded: true, vy: 0 });
    expect(landing.pos.y).toBeGreaterThan(0.02);
    for (const outside of [rider(PLAYER_CONTROLLER_OFFSET, true, 3), rider(-2, false), rider(2.5, true)]) {
      const y = outside.pos.y;
      carryRider(outside, 0, 0.02);
      expect(outside.pos.y).toBe(y);
    }
  });
  test('the balloons are built from the sky alone', () => {
    const physics = new RAPIER.World({ x: 0, y: -20, z: 0 });
    const sky = createBalloonSky(RAPIER, physics);
    sky.apply(rest, 0);
    const solid = sky.bodies.handles().size;
    sky.apply({ ...rest, lift: true }, 0);
    expect(sky.bodies.handles().size).toBe(solid - 1);
    sky.apply({ ...rest, stop: undefined, shut: true }, 0);
    expect(sky.bodies.handles().size).toBeLessThan(solid);
    expect(sky.apply({ ...rest, stop: undefined, from: 0, to: 2.5, t: 0.5, move: 1 }, 0)).toEqual({ from: 0, to: 1.25 });
    physics.free();
  });
  test('the sky crosses the wire short', () => {
    const sky = roundSky({ ...rest, from: 2.5000001, to: 0.1234567, t: 1.23456789 });
    expect(sky).toEqual({ ...rest, from: 2.5, to: 0.123, t: 1.2346 });
    expect(JSON.stringify(roundSky({ ...rest, lift: true, shut: true })).length).toBeLessThan(90);
  });
});
