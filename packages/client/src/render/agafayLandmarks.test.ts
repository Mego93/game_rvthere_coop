import { getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createAgafayLandmarks } from './agafayLandmarks';

describe('the landmarks mesh', () => {
  const mesh = createAgafayLandmarks(getCourse('agafay'));

  it('is one mesh of a modest size with no broken vertex', () => {
    expect(mesh.children).toHaveLength(0);
    const position = mesh.geometry.getAttribute('position');
    expect(position.count / 3).toBeLessThan(45_000);
    expect(Array.from(position.array as Float32Array).every(Number.isFinite)).toBe(true);
  });

  it('rounds the weathered walls off instead of leaving flat facets', () => {
    expect((mesh.material as THREE.MeshStandardMaterial).flatShading).toBe(false);
  });
});
