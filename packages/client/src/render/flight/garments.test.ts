import { CHARACTER_IDS } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { garmentColour, garmentGeometry } from './garments';
import { GARMENTS } from './shared';

describe('the garments', () => {
  it('are nine soft shapes, small and light enough to hang on a name tag', () => {
    for (const garment of GARMENTS) {
      const geometry = garmentGeometry(garment);
      const size = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y), garment).toBeGreaterThan(0.3);
      expect(Math.max(size.x, size.y, size.z), garment).toBeLessThan(0.8);
      expect(geometry.index!.count / 3, garment).toBeLessThanOrEqual(2000);
      expect(geometry.getAttribute('color'), garment).toBeDefined();
    }
  });

  it('tells a left shoe from a right one', () => {
    const centre = (garment: 'leftShoe' | 'rightShoe') => {
      const g = garmentGeometry(garment);
      g.computeBoundingSphere();
      return g.boundingSphere!.center.x;
    };
    expect(Math.sign(centre('leftShoe'))).not.toBe(Math.sign(centre('rightShoe')));
  });

  it('gives every friend their own colour for the small things', () => {
    for (const garment of ['scarf', 'glove', 'sock'] as const) expect(new Set(CHARACTER_IDS.map((id) => garmentColour(id, garment))).size).toBe(6);
  });
});
