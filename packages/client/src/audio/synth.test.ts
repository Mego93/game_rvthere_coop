import { describe, expect, it } from 'vitest';
import { SYNTHESISED, synthSamples } from './synth';

const rand = () => {
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const peak = (samples: Float32Array) => samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);

describe('synthSamples', () => {
  it('makes each sound short, audible, within bounds and ending in silence', () => {
    for (const name of SYNTHESISED) {
      const samples = synthSamples(name, 8000, rand());
      expect(samples.length, name).toBeGreaterThan(400);
      expect(samples.length, name).toBeLessThanOrEqual(8000 * 2);
      expect(peak(samples), name).toBeGreaterThan(0.1);
      expect(peak(samples), name).toBeLessThanOrEqual(0.8);
      expect(Math.abs(samples[samples.length - 1]!), name).toBeLessThan(0.02);
    }
  });

  it('covers the beat, the horn, the splash and the car alarm', () => {
    expect([...SYNTHESISED].sort()).toEqual(['alarm', 'beat', 'honk', 'splash']);
  });
});
