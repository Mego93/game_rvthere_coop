import { describe, expect, it } from 'vitest';
import { packed } from './terminalSheet';

const SIZES = [[256, 32], [1024, 480], [256, 256], [256, 65], [1024, 128], [256, 32]] as const;

describe('the sheet of the terminal\'s pictures', () => {
  it('gives each picture a place of its own in its own size, with room round it', () => {
    const { places, height } = packed(SIZES, 1040, 3);
    places.forEach(([x, y], i) => {
      const [w, h] = SIZES[i]!;
      expect(x).toBeGreaterThanOrEqual(3);
      expect(y).toBeGreaterThanOrEqual(3);
      expect(x + w + 3).toBeLessThanOrEqual(1040);
      expect(y + h + 3).toBeLessThanOrEqual(height);
      for (let k = 0; k < i; k++) {
        const [ox, oy] = places[k]!;
        const [ow, oh] = SIZES[k]!;
        expect(x + w + 6 <= ox || ox + ow + 6 <= x || y + h + 6 <= oy || oy + oh + 6 <= y, `${i} over ${k}`).toBe(true);
      }
    });
  });

  it('wastes little', () => {
    const area = SIZES.reduce((sum, [w, h]) => sum + w * h, 0);
    expect(packed(SIZES, 1040, 3).height * 1040).toBeLessThan(area * 1.4);
  });
});
