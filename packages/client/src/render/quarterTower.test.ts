import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { SHAFT_CUT, stackTower } from './quarterTower';

// A square shaft 18 wide and 62 tall, in forty rings, standing on the origin.
const model = () => new THREE.BoxGeometry(18, 62, 18, 1, 40, 1).translate(0, 31, 0);
const bounds = (parts: THREE.BufferGeometry[]) => parts.reduce((box, g) => (g.computeBoundingBox(), box.union(g.boundingBox!)), new THREE.Box3());

describe('the tower', () => {
  test('fills its box without stretching the model: the plain shaft is repeated under it', () => {
    const parts = stackTower(model(), 12, 88);
    expect(parts.length).toBeGreaterThan(1);
    const box = bounds(parts);
    for (const [got, want] of [[box.min.x, -6], [box.max.x, 6], [box.min.z, -6], [box.max.z, 6], [box.min.y, 0], [box.max.y, 88]]) expect(got).toBeCloseTo(want!, 1);
    // The top piece is the model to scale.
    const top = bounds([parts[parts.length - 1]!]);
    expect(top.max.y - top.min.y).toBeCloseTo(62 * (12 / 18), 1);
    // The pieces under it stand one on another with no gap.
    let height = 0;
    for (const part of parts.slice(0, -1)) {
      const piece = bounds([part]);
      expect(piece.min.y).toBeLessThanOrEqual(height + 0.1);
      height = piece.max.y;
      expect((piece.max.y - piece.min.y) / (62 * (12 / 18) * SHAFT_CUT)).toBeLessThan(1.3);
    }
    expect(height).toBeGreaterThanOrEqual(bounds([parts[parts.length - 1]!]).min.y - 0.1);
  });

  test('a box no taller than the model takes it alone, pressed to the height', () => {
    const parts = stackTower(model(), 12, 36);
    expect(parts).toHaveLength(1);
    expect(bounds(parts).max.y).toBeCloseTo(36, 1);
  });
});
