import { describe, expect, test } from 'vitest';
import { mulberry32 } from '../../ambient';
import { TICK_DT } from '../../constants';
import { LANE_BUMPS, slopeAt } from './lane';
import { addNausea, botLean, newBalance, stepBalance, type Balance } from './luiz';

// A trolley pushed over the whole lane; the number of times it tipped.
function ride(seed: number, speed: number, lean: (b: Balance) => number): number {
  const rand = mulberry32(seed);
  const b = newBalance();
  let tips = 0;
  let last = 8;
  for (let x = 8; x < 294; x += speed * TICK_DT) {
    const bump = LANE_BUMPS.some((at) => at > last && at <= x);
    last = x;
    if (stepBalance(b, TICK_DT, { lean: lean(b), speed, slope: slopeAt(x), belt: x > 126 && x < 165, bump, rand })) tips += 1;
  }
  return tips;
}

describe('the balance', () => {
  test('a trolley that stands still rights itself', () => {
    const b = { tilt: 0.4, rate: 0 };
    for (let i = 0; i < 600; i++) stepBalance(b, TICK_DT, { lean: 0, speed: 0, slope: 0, belt: false, bump: false, rand: mulberry32(1) });
    expect(Math.abs(b.tilt)).toBeLessThan(0.05);
  });

  test('leaning moves the tilt his way', () => {
    const b = newBalance();
    for (let i = 0; i < 20; i++) stepBalance(b, TICK_DT, { lean: 1, speed: 0, slope: 0, belt: false, bump: false, rand: mulberry32(1) });
    expect(b.tilt).toBeGreaterThan(0.05);
  });

  test('a tilt of 1 tips it over, once, and it stands straight again', () => {
    const b = { tilt: 0.99, rate: 2 };
    expect(stepBalance(b, TICK_DT, { lean: 1, speed: 2, slope: 0, belt: false, bump: false, rand: mulberry32(1) })).toBe(true);
    expect(b).toEqual({ tilt: 0, rate: 0 });
  });

  test('his figure never tips the trolley, whoever pushes', () => {
    for (let seed = 1; seed <= 150; seed++) for (const speed of [2.5, 3.2, 5.2]) expect(ride(seed, speed, botLean), `${seed} at ${speed}`).toBe(0);
  });

  test('a player who does nothing tips it now and then, not all the time', () => {
    let tips = 0;
    for (let seed = 1; seed <= 60; seed++) tips += ride(seed, 3.2, () => 0);
    expect(tips / 60).toBeGreaterThan(0.4);
    expect(tips / 60).toBeLessThan(4);
  });
});

describe('the stomach', () => {
  test('stays between 0 and 100', () => {
    expect(addNausea(30, 10)).toBe(40);
    expect(addNausea(95, 30)).toBe(100);
    expect(addNausea(10, -25)).toBe(0);
  });
});
