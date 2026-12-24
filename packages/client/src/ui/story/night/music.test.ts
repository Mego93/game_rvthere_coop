import { describe, expect, test } from 'vitest';
import { musicPlan, roomTagScale, wheelPlan } from './music';

describe('the music', () => {
  test('is the dinner’s, then the finale’s, and another at the casino', () => {
    expect(musicPlan('meal', null, 10)).toMatchObject({ name: 'dinnerMusic' });
    expect(musicPlan('finale', null, 10)).toMatchObject({ name: 'finaleMusic' });
    expect(musicPlan('casino', null, 10)).toMatchObject({ name: 'casinoMusic' });
    expect(musicPlan('casino', null, 10)!.volume).toBeLessThan(musicPlan('meal', null, 10)!.volume);
    expect(musicPlan(null, null, 10)).toBeNull();
  });
  test('starts where the game’s beats are', () => {
    expect(musicPlan('dances1', 100, 103.25)!.offset).toBeCloseTo(3.25);
    expect(musicPlan('dances1', 100, 98.5)!.offset).toBeCloseTo(6.5);
  });
});

describe('name tags in a small room', () => {
  test('stay small when the camera is close, and are as elsewhere far off', () => {
    expect(roomTagScale(0.7)).toBeCloseTo(0.1);
    expect(roomTagScale(3)).toBeCloseTo(0.375);
    expect(roomTagScale(20)).toBe(1);
  });
});

describe('the wheel’s sound', () => {
  test('runs with the wheel, from as far in as the spin is', () => {
    expect(wheelPlan('wheel', 6, true)).toEqual({ offset: 0 });
    expect(wheelPlan('wheel', 2.5, true)!.offset).toBeCloseTo(3.5);
    expect(wheelPlan('wheel', 7, true)).toEqual({ offset: 0 });
  });
  test('stops while nothing is played, when the wheel has stopped and before it would start over', () => {
    expect(wheelPlan('wheel', 3, false)).toBeNull();
    expect(wheelPlan('result', 4, true)).toBeNull();
    expect(wheelPlan('bets', 10, true)).toBeNull();
    expect(wheelPlan('wheel', 0.05, true)).toBeNull();
    expect(wheelPlan(null, 0, true)).toBeNull();
  });
});
