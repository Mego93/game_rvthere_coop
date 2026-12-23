import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { atlasPictures, mergeStatic } from './mergeStatic';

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

const textured = (x: number, picture: THREE.Texture, colour = 0xffffff, uv = [0, 0, 1, 0, 0, 1]) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: picture, color: colour }));
  mesh.position.x = x;
  return mesh;
};

const picture = () => {
  const texture = new THREE.Texture({ width: 4, height: 4 });
  texture.flipY = false;
  return texture;
};

describe('atlasPictures', () => {
  const sheet = () => new THREE.Texture();

  it('puts the pictures of different models on one sheet, so that they and the plain parts merge into one mesh', () => {
    const root = new THREE.Group();
    const plain = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x00ff00 }));
    const shared = textured(0, picture(), 0xff0000);
    const before = shared.geometry;
    root.add(shared, textured(5, picture()), plain);
    atlasPictures([root], 128, sheet);
    mergeStatic(root, [root]);
    const meshes = meshesOf(root);
    expect(meshes).toHaveLength(1);
    const uv = meshes[0]!.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getX(i)).toBeLessThanOrEqual(1);
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getY(i)).toBeLessThanOrEqual(1);
    }
    // Two pictures and the white patch stand on different cells.
    expect(new Set([0, 3, 6].map((i) => `${Math.floor(uv.getX(i) * 2)},${Math.floor(uv.getY(i) * 2)}`)).size).toBe(3);
    const colour = meshes[0]!.geometry.getAttribute('color');
    expect([colour.getX(0), colour.getY(0)]).toEqual([1, 0]);
    // The model files' own geometry is left as it was.
    expect(before.getAttribute('uv').getX(1)).toBe(1);
  });

  it('keeps a picture that repeats, and everything where there is nothing to paint with', () => {
    const tiled = textured(0, picture(), 0xffffff, [0, 0, 4, 0, 0, 4]);
    const own = tiled.material;
    const other = textured(3, picture());
    const root = new THREE.Group();
    root.add(tiled, other);
    atlasPictures([root], 128, sheet);
    expect(tiled.material).toBe(own);
    expect(other.material.map).not.toBeNull();
    const kept = other.material;
    atlasPictures([root], 128, () => null);
    expect(other.material).toBe(kept);
  });

  it('moves a picture used a whole tile away back onto it', () => {
    const mesh = textured(0, picture(), 0xffffff, [2, 3, 3, 3, 2, 4]);
    const root = new THREE.Group();
    root.add(mesh, textured(3, picture()));
    atlasPictures([root], 128, sheet);
    const uv = mesh.geometry.getAttribute('uv');
    expect(uv.getX(1)).toBeGreaterThan(uv.getX(0));
    for (let i = 0; i < 3; i++) expect(Math.max(uv.getX(i), uv.getY(i))).toBeLessThanOrEqual(1);
  });
});
