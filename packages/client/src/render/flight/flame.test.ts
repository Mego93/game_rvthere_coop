import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createFlame } from './flame';

describe('the burner\'s flame', () => {
  it('shows only while it burns, in two soft additive draws', () => {
    const flame = createFlame();
    expect(flame.group.visible).toBe(false);
    flame.set(1);
    expect(flame.group.visible).toBe(true);
    const meshes = flame.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
    expect(meshes).toHaveLength(2);
    for (const mesh of meshes) {
      expect(mesh.material.blending).toBe(THREE.AdditiveBlending);
      expect(mesh.material.depthWrite).toBe(false);
      expect(mesh.material.uniforms.strength!.value).toBe(1);
    }
    flame.set(0);
    expect(flame.group.visible).toBe(false);
  });

  it('frees what it made', () => {
    const flame = createFlame();
    const spies = (flame.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]).flatMap((m) => [vi.spyOn(m.geometry, 'dispose'), vi.spyOn(m.material, 'dispose')]);
    flame.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
  });
});
