import { describe, expect, it } from 'vitest';
import { inWater, newPool, poolDone, stayedIn, stepSwimmer } from './pool';

const lawn = { x: 11, y: 0, z: 3 };
const air = { x: 13, y: 0.4, z: 3 };
const water = { x: 14, y: -1, z: 3 };
const still = { pos: water, vy: 0, moving: false, floating: false };

describe('the pool', () => {
  it('is feet below -0.3 inside the pool', () => {
    expect(inWater(water)).toBe(true);
    expect(inWater({ x: 14, y: -0.3, z: 3 })).toBe(false);
    expect(inWater({ x: 30, y: -1, z: 3 })).toBe(false);
  });

  it('counts the time in the water', () => {
    const pool = newPool();
    for (let i = 0; i < 49; i++) stepSwimmer(pool, 'luiz', 0.1, still);
    expect(stayedIn(pool, 'luiz')).toBe(false);
    stepSwimmer(pool, 'luiz', 0.1, { ...still, pos: lawn });
    stepSwimmer(pool, 'luiz', 0.1, still);
    expect(stayedIn(pool, 'luiz')).toBe(true);
    expect(poolDone(pool, ['luiz'])).toBe(true);
    expect(poolDone(pool, ['luiz', 'huu'])).toBe(false);
    expect(poolDone(pool, [])).toBe(false);
  });

  it('floats only in the water, asked for and without moving, up to the day limits', () => {
    const pool = newPool();
    const float = { ...still, floating: true };
    expect(stepSwimmer(pool, 'luiz', 1, { ...float, moving: true }).tiredness).toBe(0);
    expect(stepSwimmer(pool, 'luiz', 1, { ...float, pos: lawn }).tiredness).toBe(0);
    expect(stepSwimmer(pool, 'luiz', 1, still).tiredness).toBe(0);
    expect(stepSwimmer(pool, 'luiz', 1, float)).toMatchObject({ tiredness: -1, happiness: 0.5, floating: true });
    let tiredness = -1;
    let happiness = 0.5;
    for (let i = 0; i < 100; i++) {
      // Started and stopped again and again: the day's limits still hold.
      stepSwimmer(pool, 'luiz', 1, still);
      const got = stepSwimmer(pool, 'luiz', 1, float);
      tiredness += got.tiredness;
      happiness += got.happiness;
    }
    expect(tiredness).toBeCloseTo(-30);
    expect(happiness).toBeCloseTo(10);
  });

  it('tells a jump from above the lawn at 2 m/s or more from walking in', () => {
    const pool = newPool();
    const step = (pos: typeof lawn, vy: number) => stepSwimmer(pool, 'luiz', 1 / 60, { pos, vy, moving: true, floating: false });
    step(lawn, 0);
    step({ x: 12.5, y: -0.25, z: 3 }, -2.5);
    expect(step(water, -3).splash).toBe(false);
    step(lawn, 0);
    step(air, -1);
    expect(step(water, -1.9).splash).toBe(false);
    step(lawn, 0);
    step(air, -3);
    const got = step(water, -4);
    expect(got).toMatchObject({ splash: true, happiness: 2 });
    expect(step(water, -4).splash).toBe(false);
  });

  it('gives happiness for five cannonballs, and splashes for more', () => {
    const pool = newPool();
    const jump = () => {
      stepSwimmer(pool, 'luiz', 1 / 60, { pos: air, vy: -3, moving: false, floating: false });
      return stepSwimmer(pool, 'luiz', 1 / 60, { ...still, vy: -4 });
    };
    for (let i = 0; i < 5; i++) expect(jump().happiness).toBe(2);
    expect(jump()).toMatchObject({ splash: true, happiness: 0 });
  });
});
