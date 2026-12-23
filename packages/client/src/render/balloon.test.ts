import { getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BALLOON_HEIGHT, createBalloon, createSkyBalloons } from './balloon';

const triangles = (geometry: THREE.BufferGeometry) => (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
const colours = (mesh: THREE.Mesh) => {
  const attribute = mesh.geometry.getAttribute('color');
  return new Set(Array.from({ length: attribute.count }, (_, i) => new THREE.Color(attribute.getX(i), attribute.getY(i), attribute.getZ(i)).getHex()));
};

describe('the hot-air balloon', () => {
  it('has a detailed close-up version and a light far one, standing on its basket', () => {
    for (const variant of ['striped', 'coral'] as const) {
      const near = createBalloon(variant, 'near');
      const far = createBalloon(variant, 'far');
      expect(triangles(near.geometry)).toBeGreaterThan(triangles(far.geometry) * 4);
      expect(triangles(near.geometry)).toBeLessThan(15_000);
      expect(triangles(far.geometry)).toBeLessThan(900);
      for (const mesh of [near, far]) {
        const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute);
        expect(box.min.y).toBeCloseTo(0, 1);
        expect(box.max.y).toBeCloseTo(BALLOON_HEIGHT, 0);
      }
    }
    expect(colours(createBalloon('striped', 'near')).size).toBeGreaterThan(colours(createBalloon('coral', 'near')).size - 2);
  });

  it('puts six to eight far off over the course in two instanced meshes, mostly striped, drifting slowly', () => {
    const sky = createSkyBalloons(getCourse('agafay'));
    const meshes = sky.group.children as THREE.InstancedMesh[];
    expect(meshes).toHaveLength(2);
    const counts = meshes.map((mesh) => mesh.count);
    expect(counts[0]! + counts[1]!).toBeGreaterThanOrEqual(6);
    expect(counts[0]! + counts[1]!).toBeLessThanOrEqual(8);
    expect(counts[1]).toBe(2);
    const places = (seconds: number) => {
      sky.update(seconds, { x: 0, z: -500 });
      return meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        return new THREE.Vector3().setFromMatrixPosition(matrix);
      }));
    };
    const before = places(10);
    for (const at of before) {
      expect(Math.hypot(at.x, at.z + 500)).toBeGreaterThan(140);
      expect(at.y).toBeGreaterThan(30);
    }
    const after = places(11);
    after.forEach((at, i) => expect(at.distanceTo(before[i]!)).toBeGreaterThan(0.01));
    after.forEach((at, i) => expect(at.distanceTo(before[i]!)).toBeLessThan(2));
    sky.dispose();
  });
});

describe('nothing faceted', () => {
  it('shades the far envelope smoothly: one normal for each point of it', () => {
    const geometry = createBalloon('striped', 'far').geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const seen = new Map<string, THREE.Vector3>();
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 6 || position.getY(i) > 21) continue;
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(2)).join(',');
      const at = new THREE.Vector3().fromBufferAttribute(normal, i);
      const first = seen.get(key);
      if (first) expect(at.angleTo(first)).toBeLessThan(0.01);
      else seen.set(key, at);
    }
    expect(seen.size).toBeGreaterThan(100);
  });
});
