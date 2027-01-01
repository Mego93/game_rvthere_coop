import { describe, expect, test } from 'vitest';
import { pictureAt } from './pictures';

describe('the pictures', () => {
  test('21: in order first, then new rounds, each once, never twice running', () => {
    for (const count of [1, 2, 3, 4, 17]) {
      for (const seed of [0, 1, 99, -5]) {
        const seen = Array.from({ length: count * 12 }, (_, s) => pictureAt(s, count, seed));
        expect(seen.slice(0, count)).toEqual(Array.from({ length: count }, (_, i) => i));
        for (let r = 0; r < 12; r++) expect(new Set(seen.slice(r * count, (r + 1) * count)).size).toBe(count);
        if (count > 1) for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
        if (count === 17) expect(seen.slice(17, 34)).not.toEqual(seen.slice(34, 51));
      }
    }
    expect(pictureAt(5, 0, 1)).toBe(-1);
  });
});
