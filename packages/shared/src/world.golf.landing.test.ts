import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { getCourse } from './courses/index';
import { createWorld, type WorldEvent } from './world';

beforeAll(async () => {
  await RAPIER.init();
});

const fire = (yaw: number, power: number, curve: number): WorldEvent => {
  const world = createWorld(RAPIER, { courseId: 'primegolf', vehicleId: 'lodgy', story: true }, getCourse('primegolf'));
  world.addPlayer('p1');
  world.step(new Map());
  world.golfStart(new Map([['p1', 'sounile']]));
  world.step(new Map());
  world.golfShot('p1', { yaw, power, curve });
  for (let i = 0; i < 700; i++) {
    const landed = world.step(new Map()).find((event) => event.kind === 'golfLand');
    if (landed) {
      world.dispose();
      return landed;
    }
  }
  throw new Error('the ball never landed');
};

// Recorded on the flat ground of step 43c, all between the grass banks: [name, yaw, power, curve, ring, x, y, z]. No shot reaches white or jackpot, so their two stop short.
const SHOTS: [string, number, number, number, string | null, number, number, number][] = [
  ['red', -0.54, 0.327, 0, 'red', 11.9635, 0.01708, -19.9581],
  ['yellow', 0.236, 0.508, 0, 'yellow', -12.0373, 0.01688, -50.0555],
  ['green', -0.149, 0.646, 0, 'green', 12.0183, 0.0167, -80.063],
  ['blue', 0.109, 0.76, 0, 'blue', -12.0271, 0.01655, -109.9032],
  ['purple', -0.086, 0.86, 0, 'purple', 12.0585, 0.02118, -139.8687],
  ['orange', 0.07, 0.95, 0, 'orange', -11.9242, 0.01629, -170.0681],
  ['toward white', -0.06, 1, 0, null, 11.3007, 0.01622, -188.1197],
  ['toward jackpot', 0, 1, 0, null, 0, 0.01622, -188.4565],
  ['curved right', 0.05, 0.6, 0.7, null, 4.5231, 0.01676, -70.6797],
  ['curved left, long', -0.1, 0.9, -1, null, -8.798, 0.01636, -155.0918],
  ['wide left', 0.5, 0.5, 0, null, -23.9657, 0.01691, -43.8689],
  ['wide right', -0.47, 0.55, 0.3, null, 29.6848, 0.01683, -51.9041],
];

describe('where the balls of PrimeGolf land (step 43d)', () => {
  test.each(SHOTS)('%s lands within 1 mm of where it did', (_name, yaw, power, curve, ring, x, y, z) => {
    const landed = fire(yaw, power, curve);
    expect(landed.ring).toBe(ring);
    expect(Math.hypot(landed.pos!.x - x, landed.pos!.y - y, landed.pos!.z - z)).toBeLessThanOrEqual(0.001);
  });
});
