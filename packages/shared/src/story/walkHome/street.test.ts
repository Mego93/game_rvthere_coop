import { describe, expect, it } from 'vitest';
import { BAY } from './constants';
import { bayAt, bayX, photoAt } from './street';

const round = (r: number, count: number, seed: number) => Array.from({ length: count }, (_, i) => photoAt(r * count + i, count, seed));

describe('bays', () => {
  it('are the metro at 0 and below, then credits and photos in turn', () => {
    for (const i of [-3, -1, 0]) expect(bayAt(i)).toEqual({ kind: 'metro' });
    expect([1, 2, 3, 4, 9, 10].map(bayAt)).toEqual([
      { kind: 'credit', n: 0 }, { kind: 'photo', n: 0 }, { kind: 'credit', n: 1 }, { kind: 'photo', n: 1 }, { kind: 'credit', n: 4 }, { kind: 'photo', n: 4 },
    ]);
  });

  it('have their middle every BAY metres', () => {
    expect([0, 1, 7].map(bayX)).toEqual([0, BAY, 7 * BAY]);
  });
});

describe('photoAt', () => {
  it('gives -1 without photos and 0 with one', () => {
    expect(photoAt(0, 0, 1)).toBe(-1);
    expect(photoAt(12, 0, 1)).toBe(-1);
    expect([0, 1, 99].map((n) => photoAt(n, 1, 1))).toEqual([0, 0, 0]);
  });

  it('keeps the order of the files the first time through', () => {
    expect(round(0, 8, 7)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('shows every photo once a round, each round in another order, never one twice running', () => {
    for (const count of [2, 3, 4, 8, 23]) {
      for (let seed = 0; seed < 20; seed++) {
        const all = Array.from({ length: count * 12 }, (_, n) => photoAt(n, count, seed));
        for (let n = 1; n < all.length; n++) expect(all[n]).not.toBe(all[n - 1]);
        for (let r = 0; r < 12; r++) expect([...round(r, count, seed)].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
        if (count > 2) for (let r = 1; r < 12; r++) expect(round(r, count, seed)).not.toEqual(round(r - 1, count, seed));
      }
    }
  });

  it('is the same for the same seed, differs between seeds, and is cheap far down the street', () => {
    expect(round(3, 8, 5)).toEqual(round(3, 8, 5));
    expect(round(3, 8, 5)).not.toEqual(round(3, 8, 6));
    const far = photoAt(8_000_000_003, 8, 5);
    expect(far).toBeGreaterThanOrEqual(0);
    expect(far).toBeLessThan(8);
  });
});
