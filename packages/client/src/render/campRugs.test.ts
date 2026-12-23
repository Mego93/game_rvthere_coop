import { describe, expect, it } from 'vitest';
import { FLOOR_PIECES } from './campLayout';
import { rugGeometry } from './campRugs';

describe('the terrace rugs', () => {
  const geometry = rugGeometry(FLOOR_PIECES);
  const at = geometry.getAttribute('position');

  it('lays each a flat quad facing up, above the one before and under a wheel\'s tread', () => {
    expect(at.count).toBe(4 * FLOOR_PIECES.length);
    for (let i = 0; i < at.count; i++) {
      expect(at.getY(i)).toBeGreaterThan(0.012);
      expect(at.getY(i)).toBeLessThan(0.15);
      expect(geometry.getAttribute('normal').getY(i)).toBeCloseTo(1);
    }
    for (let i = 1; i < FLOOR_PIECES.length; i++) expect(at.getY(i * 4)).toBeGreaterThan(at.getY((i - 1) * 4));
  });
});
