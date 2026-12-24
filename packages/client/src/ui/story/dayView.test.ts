import { VILLA_POOL_RECT, vec3 } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { floatStep, gymView, inPool, poolLine, sunsetBlend, wetBy } from './dayView';

const gym = { done: 12, goal: 40, mine: { luiz: 3, huu: 9 } };

describe('gymView', () => {
  it('shows the total and the own reps at a place', () => {
    expect(gymView(gym, 'luiz', true, true)).toEqual({ total: '12 / 40 reps', own: 'Yours: 3 (at least 5)', ring: true });
    expect(gymView(gym, 'huu', true, true)!.own).toBe('Yours: 9');
  });

  it('has no ring away from a place, and nothing once the workout is done', () => {
    expect(gymView(gym, 'luiz', false, true)!.ring).toBe(false);
    expect(gymView(gym, 'luiz', true, false)).toBeNull();
    expect(gymView(undefined, 'luiz', true, true)).toBeNull();
  });
});

const water = vec3((VILLA_POOL_RECT.x0 + VILLA_POOL_RECT.x1) / 2, -0.9, (VILLA_POOL_RECT.z0 + VILLA_POOL_RECT.z1) / 2);

describe('the pool', () => {
  it('is water below -0.3 inside the pool', () => {
    expect(inPool(water)).toBe(true);
    expect(inPool({ ...water, y: -0.2 })).toBe(false);
    expect(inPool({ ...water, x: VILLA_POOL_RECT.x1 + 1 })).toBe(false);
  });

  it('tells the server when floating starts and stops, once each', () => {
    expect(floatStep(false, { feet: water, use: true, moving: false })).toEqual({ on: true, send: true });
    expect(floatStep(true, { feet: water, use: true, moving: false })).toEqual({ on: true, send: false });
    expect(floatStep(true, { feet: water, use: false, moving: false })).toEqual({ on: false, send: true });
    expect(floatStep(true, { feet: water, use: true, moving: true })).toEqual({ on: false, send: true });
    expect(floatStep(false, { feet: null, use: true, moving: false })).toEqual({ on: false, send: false });
  });

  it('wets the screen of friends within 3 m of a splash, not the jumper', () => {
    expect(wetBy('p2', vec3(1, 0, 0), 'p1', vec3(3.5, 0, 0))).toBe(true);
    expect(wetBy('p2', vec3(1, 0, 0), 'p1', vec3(4.5, 0, 0))).toBe(false);
    expect(wetBy('p1', vec3(1, 0, 0), 'p1', vec3(1, 0, 0))).toBe(false);
  });

  it('says who has had their swim', () => {
    expect(poolLine({ stayed: ['luiz'] }, 'luiz', ['luiz', 'huu'], true)).toBe('Pool: 1 of 2 have had their swim');
    expect(poolLine({ stayed: [] }, 'luiz', ['luiz'], false)).toBeNull();
    expect(poolLine(undefined, 'luiz', ['luiz'], true)).toBeNull();
  });
});

describe('sunsetBlend', () => {
  it('goes from the day to the evening over 3 s', () => {
    expect(sunsetBlend(10, 10)).toBe(0);
    expect(sunsetBlend(10, 11.5)).toBeCloseTo(0.5, 9);
    expect(sunsetBlend(10, 20)).toBe(1);
    expect(sunsetBlend(null, 20)).toBe(0);
  });
});
