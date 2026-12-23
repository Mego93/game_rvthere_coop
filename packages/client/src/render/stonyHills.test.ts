import { describe, expect, it } from 'vitest';
import { HILL_FROM, stonyFarHills, stonyRise } from './stonyHills';

const samples = Array.from({ length: 400 }, (_, i) => [(i % 20) * 17.3 - 160, Math.floor(i / 20) * 23.1 - 900] as const);

describe('the eroded hills of the stony desert', () => {
  it('leaves everything within reach exactly as the course has it', () => {
    for (const [x, z] of samples) for (const d of [0, 34, 60, 100, HILL_FROM]) expect(stonyRise(x, z, d)).toBe(0);
  });

  it('rises irregularly beyond, with folds cut below the old ground too', () => {
    const rises = samples.map(([x, z]) => stonyRise(x, z, 125));
    expect(Math.max(...rises)).toBeGreaterThan(8);
    expect(Math.min(...rises)).toBeLessThan(-1);
    expect(Math.min(...rises)).toBeGreaterThan(-6.5);
    expect(Math.max(...rises)).toBeLessThan(20);
  });

  it('is the same every time and has no step where it begins', () => {
    expect(stonyRise(12, -300, 118)).toBe(stonyRise(12, -300, 118));
    for (const [x, z] of samples) expect(Math.abs(stonyRise(x, z, HILL_FROM + 0.5))).toBeLessThan(0.1);
  });

  it('gives the far land hills only away from the tiles', () => {
    for (const [x, z] of samples) expect(stonyFarHills(x, z, 0)).toBe(0);
    expect(Math.max(...samples.map(([x, z]) => stonyFarHills(x * 7, z * 7, 100)))).toBeGreaterThan(12);
  });
});
