import { describe, expect, it } from 'vitest';
import { ENDING_SOUNDS, endingSamples } from './ending';

const RATE = 8000;
const rand = () => {
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

describe('the sounds of the ending', () => {
  it('are each audible, within bounds and end in silence', () => {
    for (const name of ENDING_SOUNDS) {
      const samples = endingSamples(name, RATE, rand());
      expect(samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0), name).toBeGreaterThan(0.1);
      expect(samples.every((v) => Math.abs(v) <= 0.8), name).toBe(true);
      expect(Math.abs(samples[samples.length - 1]!), name).toBeLessThan(0.02);
      expect(rms(samples), name).toBeGreaterThan(0.005);
    }
  });

  it('keep the five parts of the carriage music in step, so that one can stop by itself', () => {
    const lengths = [1, 2, 3, 4, 5].map((n) => endingSamples(`metro${n}` as 'metro1', RATE, rand()).length);
    expect(new Set(lengths)).toEqual(new Set([RATE * 8]));
  });
});
