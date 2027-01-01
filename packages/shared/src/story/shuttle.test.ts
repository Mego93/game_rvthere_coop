import { describe, expect, test } from 'vitest';
import { TICK_DT } from '../constants';
import { vec3 } from '../math';
const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
import { newSearch, searchDone, searchView, stepSearch, useVehicle, type Search } from './shuttle';

const run = (s: Search, seconds: number) => {
  let late = 0;
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) if (stepSearch(s, TICK_DT)) late += 1;
  return late;
};
const right = (s: Search) => s.vehicles.indexOf('shuttle');
const wrong = (s: Search, kind: Search['vehicles'][number]) => s.vehicles.indexOf(kind);

describe('where the vehicles stand', () => {
  test('one of each, two tourist shuttles, and the right one never nearest', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const s = newSearch(3, 2, mulberry(seed));
      expect([...s.vehicles].sort()).toEqual(['bakery', 'chickens', 'shuttle', 'taxi', 'tourists', 'tourists']);
      expect(right(s)).not.toBe(2);
      seen.add(right(s));
    }
    expect([...seen].sort()).toEqual([0, 1, 3, 4, 5]);
  });
});

describe('using a vehicle', () => {
  test('bread once a friend, the others answer every time', () => {
    const s = newSearch(3, 0, mulberry(1));
    expect(useVehicle(s, 'huu', wrong(s, 'bakery'))).toBe('bread');
    expect(useVehicle(s, 'huu', wrong(s, 'bakery'))).toBeNull();
    expect(useVehicle(s, 'luiz', wrong(s, 'bakery'))).toBe('bread');
    for (const kind of ['chickens', 'tourists', 'taxi'] as const) {
      expect(useVehicle(s, 'huu', wrong(s, kind))).toBe(kind);
      expect(useVehicle(s, 'huu', wrong(s, kind))).toBe(kind);
    }
    expect(searchView(s)).toMatchObject({ called: false, bread: ['huu', 'luiz'] });
  });
  test('the right one calls, once', () => {
    const s = newSearch(3, 0, mulberry(1));
    expect(useVehicle(s, 'huu', right(s))).toBe('call');
    expect(useVehicle(s, 'luiz', right(s))).toBeNull();
    expect(searchView(s).called).toBe(true);
    expect(useVehicle(s, 'huu', 9)).toBeNull();
  });
});

describe('arriving', () => {
  const car = { x: 10, z: 20 };
  const near = (id: 'huu' | 'luiz', dx: number) => ({ id, pos: vec3(car.x + dx, 3, car.z) });
  test('needs the call and everyone within 6 m on the ground', () => {
    const s = newSearch(2, 0, mulberry(1));
    expect(searchDone(s, car, [near('huu', 1), near('luiz', 2)])).toBe(false);
    useVehicle(s, 'huu', right(s));
    expect(searchDone(s, car, [near('huu', 1), near('luiz', 6.1)])).toBe(false);
    expect(searchDone(s, car, [near('huu', 1), near('luiz', 5.9)])).toBe(true);
    expect(searchDone(s, car, [])).toBe(false);
  });
});

describe('the sky is the clock', () => {
  test.each([[1, 240], [2, 240], [3, 180], [6, 180]])('%i friends have %i s, warned in the last 30', (count, seconds) => {
    const s = newSearch(count, 0, mulberry(1));
    run(s, seconds / 2);
    expect(searchView(s)).toMatchObject({ dawn: 50 });
    expect(searchView(s).left).toBeUndefined();
    run(s, seconds / 2 - 29);
    expect(searchView(s).left).toBe(29);
    expect(run(s, 40)).toBe(1);
    expect(searchView(s)).toMatchObject({ dawn: 100, left: 0, late: true });
  });
});
