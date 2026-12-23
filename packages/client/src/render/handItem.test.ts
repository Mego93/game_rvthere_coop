import * as THREE from 'three';
import { expect, test } from 'vitest';
import { GRIPS, type GripKind } from './handItem';
import type { ModelKey } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';

const HELD: [GripKind, ModelKey][] = [['gun', 'prop.gun'], ['knife', 'enemy.knife'], ['karambit', 'enemy.karambit']];

const vertices = (model: THREE.Object3D) => {
  const found: THREE.Vector3[] = [];
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) found.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
  });
  return found;
};

test('each grip is on its model, behind the middle: the muzzle and the blades point away from the hand', async () => {
  for (const [kind, key] of HELD) {
    const points = vertices(await loadManifestModel(key));
    const box = new THREE.Box3().setFromPoints(points);
    const size = box.getSize(new THREE.Vector3());
    const at = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + size.y * GRIPS[kind].y, box.min.z + size.z * GRIPS[kind].z);
    expect(Math.min(...points.map((p) => p.distanceTo(at))), kind).toBeLessThan(0.04);
    expect(at.z, kind).toBeLessThan((box.min.z + box.max.z) / 2);
    // Long from grip to tip along +z.
    expect(size.z, kind).toBeGreaterThan(size.x * 3);
    expect(size.z, kind).toBeGreaterThan(size.y);
  }
});

test('the files are turned the right way: the gun hangs its grip at the back, the karambit hooks down at the front', async () => {
  const low = async (key: ModelKey) => {
    const points = vertices(await loadManifestModel(key));
    const floor = Math.min(...points.map((p) => p.y));
    return points.reduce((best, p) => (p.y - floor < 1e-3 ? p : best), points[0]!);
  };
  expect((await low('prop.gun')).z).toBeLessThan(-0.05);
  expect((await low('enemy.karambit')).z).toBeGreaterThan(0.05);
});
