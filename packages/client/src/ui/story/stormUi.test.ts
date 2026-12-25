import type { WindscreenView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import type { TouchView } from '../touchView';
import { splashed, stormModel, stormTouch, wayHome } from './stormUi';

const glass = (over: Partial<WindscreenView> = {}): WindscreenView => ({ steam: 40, wiping: [], tired: [], ...over });
const base = { view: glass(), me: 'huu' as const, seat: 'seat1' as const, passengers: 2, touch: false };

describe('the storm’s panel', () => {
  it('shows a passenger the steam, who wipes, whose arm is tired and what to press', () => {
    expect(stormModel({ ...base, view: glass({ wiping: ['luiz'], tired: ['rafael'] }) })).toEqual({ steam: 'Steam 40 %', share: 0.4, lines: ['Luiz is wiping', 'Rafael: arm tired'], hint: 'Hold F to wipe' });
    expect(stormModel({ ...base, touch: true })!.hint).toBe('Hold Use to wipe');
  });

  it('tells him when the arm is his own, or already at work', () => {
    expect(stormModel({ ...base, view: glass({ tired: ['huu'] }) })).toMatchObject({ lines: ['Huu: arm tired'], hint: 'Rest your arm' });
    expect(stormModel({ ...base, view: glass({ wiping: ['huu'] }) })!.hint).toBeNull();
  });

  it('leaves the driver his glass and nothing else, unless he is alone and must wipe himself', () => {
    expect(stormModel({ ...base, seat: 'driver' })).toBeNull();
    expect(stormModel({ ...base, seat: 'driver', passengers: 0 })).toEqual({ steam: null, share: null, lines: [], hint: 'Hold F to wipe' });
    expect(stormModel({ ...base, seat: null })).toBeNull();
  });
});

it('a sheet of water is a jump of the steam, not its slow rise', () => {
  expect([splashed(30, 82), splashed(30, 34), splashed(null, 90), splashed(95, 100)]).toEqual([true, false, false, false]);
});

it('nobody gets out: no Act for anyone, the Brake only at the wheel, Use for whoever wipes', () => {
  const touch: TouchView = { seated: true, useVisible: false, reelVisible: false, resetVisible: true, sprintVisible: false, fireVisible: false, slots: ['jerrycan', null, null], selected: 0 };
  expect(stormTouch(touch, 'seat1', false)).toEqual({ ...touch, useVisible: true, slots: [null, null, null], noAct: true, noBrake: true });
  expect(stormTouch(touch, 'driver', false)).toMatchObject({ useVisible: false, noAct: true, noBrake: false, resetVisible: true });
  expect(stormTouch(touch, 'driver', true)).toMatchObject({ useVisible: true, noBrake: false });
  expect(stormTouch(touch, null, false)).toMatchObject({ useVisible: false, noAct: true, noBrake: true });
});

it('the way left to the villa is measured along the road', () => {
  // 1500 m south, then 1500 m east.
  const route = [[0, 0], [0, 1500], [1500, 1500]] as const;
  expect(wayHome(route, { x: 0, z: 600 })).toBe('2.4 km');
  expect(wayHome(route, { x: 1158, z: 1503 })).toBe('340 m');
  expect(wayHome(route, { x: 1600, z: 1500 })).toBe('0 m');
});
