import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { BOTH, FAR, NEAR, SOUK_CHUNK, SOUK_DETAIL, batched, farOf, showDetail, type LodPart } from './soukLod';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('far versions', () => {
  test('keep the size of a shape with fewer triangles', () => {
    for (const near of [new THREE.CylinderGeometry(0.2, 0.3, 1, 12), new THREE.SphereGeometry(0.3, 16, 12), new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.3, 0.2), new THREE.Vector2(0.32, 0.4), new THREE.Vector2(0.2, 0.5), new THREE.Vector2(0.01, 0.6)], 12), new THREE.TorusGeometry(0.4, 0.05, 6, 16)]) {
      near.computeBoundingBox();
      const far = farOf(near)!;
      far.computeBoundingBox();
      expect(tris(far), near.type).toBeLessThan(tris(near) * 0.6);
      const [a, b] = [near.boundingBox!.getSize(new THREE.Vector3()), far.boundingBox!.getSize(new THREE.Vector3())];
      for (const axis of ['x', 'y', 'z'] as const) expect(Math.abs(a[axis] - b[axis]), `${near.type} ${axis}`).toBeLessThan(a[axis] * 0.3 + 0.02);
    }
  });

  test('leave out what is too small to see from afar, and keep walls and boards as they are', () => {
    expect(farOf(new THREE.SphereGeometry(0.02))).toBeNull();
    expect(farOf(new THREE.CylinderGeometry(0.008, 0.008, 1, 4))).toBeNull();
    expect(farOf(new THREE.BoxGeometry(0.018, 0.9, 0.018))).toBeNull();
    expect(tris(farOf(new THREE.BoxGeometry(1, 0.8, 0.5))!)).toBe(12);
  });
});

describe('the level of detail', () => {
  const part = (level: number, x: number): LodPart => ({ level, chunk: [Math.floor(x / SOUK_CHUNK), 0], geometry: new THREE.BoxGeometry(1, 1, 1).translate(x, 0, 1) });

  test('shows each square near or far, never both, and one mesh for them all', () => {
    const mesh = batched([part(NEAR, 1), part(FAR, 1), part(NEAR, 41), part(FAR, 41), part(BOTH, 41), part(NEAR, 201), part(FAR, 201)], new THREE.MeshBasicMaterial());
    const group = new THREE.Group().add(mesh);
    const shown = () => mesh.userData.items.map((item: { id: number }) => mesh.getVisibleAt(item.id));
    showDetail(group, 1, 1, false);
    expect(shown()).toEqual([true, false, false, true, true, false, false]);
    showDetail(group, 41 + SOUK_DETAIL.full.near - 2, 1, false);
    expect(shown()).toEqual([false, true, true, false, true, false, false]);
  });
});
