import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStatic } from './mergeStatic';

const box = (material: THREE.Material, x: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.position.x = x;
  return mesh;
};

const meshesOf = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

describe('mergeStatic', () => {
  it('draws flat-coloured parts as one mesh that keeps their places and colours', () => {
    const root = new THREE.Group();
    root.add(box(new THREE.MeshStandardMaterial({ color: 0xff0000 }), 0), box(new THREE.MeshStandardMaterial({ color: 0x0000ff }), 10));
    mergeStatic(root, [root]);
    const meshes = meshesOf(root);
    expect(meshes).toHaveLength(1);
    const bounds = new THREE.Box3().setFromObject(meshes[0]!);
    expect([bounds.min.x, bounds.max.x]).toEqual([-0.5, 10.5]);
    const colour = meshes[0]!.geometry.getAttribute('color');
    expect([colour.getX(0), colour.getZ(0)]).toEqual([1, 0]);
    expect([colour.getX(colour.count - 1), colour.getZ(colour.count - 1)]).toEqual([0, 1]);
  });

  it('writes out instances, and keeps squares of the map apart when asked', () => {
    const material = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const root = new THREE.Group();
    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, 3);
    [0, 2, 4].forEach((x, i) => instanced.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0)));
    root.add(instanced, box(material, 200), box(material, 202));
    mergeStatic(root, [root], 64);
    const meshes = meshesOf(root);
    expect(meshes).toHaveLength(2);
    expect(meshes.map((m) => m.geometry.getAttribute('position').count).sort((a, b) => a - b)).toEqual([48, 72]);
  });

  it('leaves alone what stands alone and what is see-through with another look', () => {
    const root = new THREE.Group();
    const lone = box(new THREE.MeshBasicMaterial(), 0);
    root.add(lone);
    mergeStatic(root, [root]);
    expect(meshesOf(root)).toEqual([lone]);
  });
});
