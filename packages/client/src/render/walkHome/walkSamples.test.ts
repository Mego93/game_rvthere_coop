import { describe, expect, it } from 'vitest';
import { buzzSamples, doorSamples, pianoSamples, roomSamples, wheelSamples } from './walkSamples';

const RATE = 22050;
const rand = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const peak = (s: Float32Array) => s.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
const sound = (s: Float32Array) => {
  expect(s.every(Number.isFinite)).toBe(true);
  expect(peak(s)).toBeGreaterThan(0.2);
  expect(peak(s)).toBeLessThanOrEqual(1);
};
// The strongest repeat near the expected period.
const pitch = (s: Float32Array, hz: number) => {
  const from = Math.round(RATE * 0.3);
  const size = 4096;
  const match = (lag: number) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += s[from + i]! * s[from + i + lag]!;
    return sum;
  };
  let best = 0;
  for (let lag = Math.floor(RATE / hz / 1.4); lag <= Math.ceil((RATE / hz) * 1.4); lag++) if (!best || match(lag) > match(best)) best = lag;
  const [a, b, c] = [match(best - 1), match(best), match(best + 1)];
  return RATE / (best + (a - c) / (2 * (a - 2 * b + c)));
};

describe('pianoSamples', () => {
  it.each([48, 60, 69, 84])('sounds note %i at its pitch, from silence to silence', (note) => {
    const s = pianoSamples(note, RATE);
    sound(s);
    expect(Math.abs(s[0]!)).toBeLessThan(0.02);
    expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.02);
    expect(s.length / RATE).toBeGreaterThanOrEqual(3);
    expect(s.length / RATE).toBeLessThanOrEqual(7);
    const hz = 440 * 2 ** ((note - 69) / 12);
    expect(Math.abs(1200 * Math.log2(pitch(s, hz) / hz))).toBeLessThan(25);
  });

  it('rings longer for low notes and dies away', () => {
    const low = pianoSamples(48, RATE);
    expect(low.length).toBeGreaterThan(pianoSamples(84, RATE).length);
    expect(peak(low.subarray(low.length - RATE))).toBeLessThan(peak(low.subarray(0, RATE)) * 0.3);
  });
});

describe('the street’s noises', () => {
  it('loops the wheels without a seam', () => {
    const s = wheelSamples(RATE, rand());
    sound(s);
    expect(s.length / RATE).toBeCloseTo(2, 1);
    let step = 0;
    for (let i = 1; i < s.length; i++) step = Math.max(step, Math.abs(s[i]! - s[i - 1]!));
    expect(Math.abs(s[0]! - s[s.length - 1]!)).toBeLessThanOrEqual(step);
  });

  it('makes the buzz, the door and the empty street’s echo', () => {
    for (const s of [buzzSamples(RATE), doorSamples(RATE, rand()), roomSamples(RATE, 1.8, rand())]) {
      sound(s);
      expect(Math.abs(s[0]!)).toBeLessThan(0.02);
      expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.02);
    }
    expect(roomSamples(RATE, 1.8, rand()).length).toBe(Math.round(RATE * 1.8));
  });

  it('buzzes twice', () => {
    const s = buzzSamples(RATE);
    let bursts = 0;
    let on = false;
    for (let at = 0; at + 441 <= s.length; at += 441) {
      const loud = peak(s.subarray(at, at + 441)) > 0.1;
      if (loud && !on) bursts++;
      on = loud;
    }
    expect(bursts).toBe(2);
  });
});
