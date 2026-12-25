import { describe, expect, test } from 'vitest';
import { TICK_DT } from '../constants';
import { newWindscreen, stepWindscreen, windscreenView, type Windscreen, type WindscreenInput } from './windscreen';

const run = (w: Windscreen, seconds: number, input: Partial<WindscreenInput>) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i += 1) stepWindscreen(w, { passengers: 1, driverWiping: null, wiping: [], puddle: false, ...input }, TICK_DT);
};

describe('rule 15: the steam', () => {
  test.each([[1, 40], [5, 100 / 6.5]])('with %i passengers the glass is full after %f s', (passengers, seconds) => {
    const w = newWindscreen();
    run(w, seconds - 0.5, { passengers });
    expect(w.steam).toBeLessThan(100);
    run(w, 1, { passengers });
    expect(w.steam).toBe(100);
  });

  test('an arm takes 12 a second off for 4 s, then rests 8 s', () => {
    const w = newWindscreen();
    w.steam = 100;
    run(w, 4, { passengers: 1, wiping: ['huu'] });
    expect(w.steam).toBeCloseTo(100 - 48 + 10, 0);
    expect(windscreenView(w)).toMatchObject({ tired: ['huu'], wiping: [] });
    run(w, 7.8, { wiping: ['huu'] });
    expect(w.steam).toBeCloseTo(62 + 19.5, 0);
    run(w, 0.4, { wiping: ['huu'] });
    expect(windscreenView(w)).toMatchObject({ tired: [], wiping: ['huu'] });
  });

  test('short wipes add up, and rest gives the arm back twice as slowly', () => {
    const w = newWindscreen();
    w.steam = 100;
    for (let i = 0; i < 4; i += 1) {
      run(w, 1.5, { wiping: ['huu'] });
      run(w, 0.5, {});
    }
    expect(windscreenView(w).tired).toEqual(['huu']);
  });

  test('two arms take twice as much, and it never goes under 0', () => {
    const w = newWindscreen();
    w.steam = 30;
    run(w, 1, { passengers: 2, wiping: ['huu', 'luiz'] });
    expect(w.steam).toBeCloseTo(30 - 24 + 3.5, 0);
    run(w, 1, { passengers: 2, wiping: ['huu', 'luiz'] });
    expect(w.steam).toBe(0);
  });

  test('a puddle adds 50 at once, never past 100', () => {
    const w = newWindscreen();
    run(w, TICK_DT, { puddle: true });
    expect(w.steam).toBeCloseTo(50, 0);
    run(w, TICK_DT, { puddle: true });
    expect(w.steam).toBe(100);
  });
});

describe('rule 16: a driver alone', () => {
  test('steams at 0.5 a second, never above 40 from steam, and wipes for himself', () => {
    const w = newWindscreen();
    run(w, 10, { passengers: 0 });
    expect(w.steam).toBeCloseTo(5, 1);
    run(w, 200, { passengers: 0 });
    expect(w.steam).toBe(40);
    run(w, TICK_DT, { passengers: 0, puddle: true });
    expect(w.steam).toBeCloseTo(90, 0);
    run(w, 4, { passengers: 0, driverWiping: 'huu' });
    expect(w.steam).toBeCloseTo(90 - 48, 0);
    expect(windscreenView(w).tired).toEqual(['huu']);
  });

  test('with a passenger the driver does not wipe', () => {
    const w = newWindscreen();
    w.steam = 50;
    run(w, 1, { passengers: 1, driverWiping: 'huu' });
    expect(w.steam).toBeCloseTo(52.5, 1);
  });

  test('the view gives the steam as a whole number', () => {
    const w = newWindscreen();
    run(w, 1.1, {});
    expect(windscreenView(w)).toEqual({ steam: 3, wiping: [], tired: [] });
  });
});
