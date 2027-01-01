import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createCuller, cullClass } from './villaCull';

const speck = (x: number, z: number) => {
  const box = new THREE.BoxGeometry(0.2, 0.2, 0.2).translate(x, 1, z);
  box.clearGroups();
  return box;
};

describe('what is left out on Friday', () => {
  test('keeps the sofa\'s own room and the way out of its doors, and drops the gym first', () => {
    expect(cullClass(-8.5, -7, 0.01)).toBe(0);
    expect(cullClass(-8.5, 6, 0.01)).toBe(0);
    // A bedroom: walked in the dark, unseen from the sofa.
    expect(cullClass(3, -15, 0.01)).toBe(1);
    expect(cullClass(26, 16, 0.01)).toBe(2);
    expect(cullClass(60, -40, 0.01)).toBe(2);
    // A wall is kept, wherever it stands.
    expect(cullClass(6, -20, 6)).toBe(0);
  });

  test('draws less when seated than in the dark, all of it otherwise, and hides a mesh with nothing left', () => {
    const merged = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    merged.copy(speck(-8.5, -7) as THREE.BoxGeometry);
    const all = new THREE.BufferGeometry().copy(merged);
    const positions = [merged, speck(3, -15), speck(26, 16)].flatMap((g) => [...g.toNonIndexed().getAttribute('position').array]);
    all.clearGroups();
    all.setIndex(null);
    all.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    for (const name of ['normal', 'uv']) all.deleteAttribute(name);
    const mesh = new THREE.Mesh(all);
    const gym = new THREE.Mesh(speck(26, 16));
    const culler = createCuller([mesh, gym]);
    culler.set('seated');
    expect(mesh.geometry.drawRange.count).toBe(36);
    expect(gym.visible).toBe(false);
    culler.set('dark');
    expect(mesh.geometry.drawRange.count).toBe(72);
    culler.set('none');
    expect(mesh.geometry.drawRange.count).toBe(Infinity);
    expect(gym.visible).toBe(true);
    // The triangles that stay are the sofa's.
    const first = mesh.geometry.index!.getX(0);
    expect(mesh.geometry.getAttribute('position').getX(first)).toBeLessThan(-8);
  });
});
