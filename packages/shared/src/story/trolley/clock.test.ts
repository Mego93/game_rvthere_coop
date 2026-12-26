import { describe, expect, test } from 'vitest';
import { CALL_LINES, callLine, callsBetween, flightSeconds } from './clock';

describe("the plane's clock", () => {
  test('waits 4 minutes, 5 with one or two friends', () => {
    expect([1, 2, 3, 6].map(flightSeconds)).toEqual([300, 300, 240, 240]);
  });

  test('calls with 2 min, 1 min and 30 s left, then every 30 s', () => {
    const calls: number[] = [];
    for (let t = 0; t < 400; t += 0.5) calls.push(...callsBetween(t, t + 0.5, 240));
    expect(calls).toEqual([120, 60, 30, 0, -30, -60, -90, -120, -150]);
  });

  test('says each call once, whatever the step', () => {
    expect(callsBetween(0, 1000, 300).slice(0, 5)).toEqual([120, 60, 30, 0, -30]);
    expect(callsBetween(180, 181, 300)).toEqual([]);
    expect(callsBetween(179, 180, 300)).toEqual([120]);
  });

  test('gets a line for each call, the last one for whatever comes later', () => {
    const lines = [120, 60, 30, 0, -30, -60, -90, -120, -150].map(callLine);
    expect(new Set(lines).size).toBe(9);
    expect(callLine(-600)).toBe(CALL_LINES.at(-1));
    expect(lines.join(' ')).toContain('We know you are in the duty-free');
  });
});
