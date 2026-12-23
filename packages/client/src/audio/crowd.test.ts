import { expect, test } from 'vitest';
import { crowdSamples } from './crowd';

test('the murmur is quiet, never silent, and loops without a jump', () => {
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const samples = crowdSamples(8000, 2, rand);
  expect(samples).toHaveLength(16000);
  const peak = samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  expect(peak).toBeLessThanOrEqual(0.5);
  expect(peak).toBeGreaterThan(0.1);
  expect(Math.abs(samples[0]! - samples[samples.length - 1]!)).toBeLessThan(0.1);
});
