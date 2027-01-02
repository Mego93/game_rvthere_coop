import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { onOneTile } from './arrivalTiles';

// Two triangles that share an edge, with the uvs given.
const square = (uvs: number[]) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
};
const uvsOf = (geometry: THREE.BufferGeometry) => Array.from(geometry.getAttribute('uv').array as Float32Array);

describe('onOneTile', () => {
  it('brings each triangle back to the first tile of a picture that repeats, whole tiles at a time', () => {
    const out = onOneTile(square([3.25, -1.75, 3.75, -1.75, 3.75, -1.25, 3.25, -1.25]))!;
    expect(uvsOf(out)).toEqual([0.25, 0.25, 0.75, 0.25, 0.75, 0.75, 0.25, 0.75]);
    expect(out.index!.count).toBe(6);
  });

  it('gives a corner that two triangles take from different tiles to each of them', () => {
    const apart = new THREE.BufferGeometry();
    apart.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(15), 3));
    apart.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 2, 0, 2, 1], 2));
    apart.setIndex([0, 1, 2, 1, 3, 4]);
    const split = onOneTile(apart)!;
    expect(split.getAttribute('position').count).toBe(6);
    expect(uvsOf(split)).toEqual([0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1]);
  });

  it('is null where one triangle runs over more than a tile, and leaves what already fits as it is', () => {
    expect(onOneTile(square([0, 0, 2, 0, 2, 2, 0, 2]))).toBeNull();
    const fits = square([0, 0, 1, 0, 1, 1, 0, 1]);
    expect(onOneTile(fits)).toBe(fits);
  });
});
