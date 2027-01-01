import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

const FILE = join(import.meta.dirname, '../../../public/models/terminal/airliner.glb');
const OUTSIDE = ['hull', 'hull-top', 'wings', 'engines'];

async function load(): Promise<THREE.Group> {
  const bytes = readFileSync(FILE);
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
}

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => void ((o as THREE.Mesh).isMesh && found.push(o as THREE.Mesh)));
  return found;
}

// Linear vertex colours.
const near = (c: THREE.Color, r: number, g: number, b: number) => Math.hypot(c.r - r, c.g - g, c.b - b) < 0.02;

describe('the Transavia airliner', () => {
  it('keeps the nodes the game routes by, its size and its budget', async () => {
    const root = await load();
    for (const name of ['hull', 'hull-top', 'wings', 'engines', 'gear', 'cabin-ceiling', 'cabin-floor', 'cabin-liner', 'bins']) expect(root.getObjectByName(name), name).toBeDefined();
    const box = new THREE.Box3().setFromObject(root);
    const low = [-25.6, 0, -18];
    const high = [22.3, 10.75, 18];
    low.forEach((value, i) => {
      const size = high[i]! - value;
      expect(Math.abs(box.min.getComponent(i) - value)).toBeLessThanOrEqual(size * 0.05);
      expect(Math.abs(box.max.getComponent(i) - high[i]!)).toBeLessThanOrEqual(size * 0.05);
    });
    const triangles = meshes(root).reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0);
    expect(triangles).toBeLessThanOrEqual(6500);
    expect(statSync(FILE).size).toBeLessThanOrEqual(630_000);
  });

  it('is painted green outside, with no teal or orange left', async () => {
    const root = await load();
    for (const name of OUTSIDE) {
      let green = 0;
      let old = 0;
      for (const mesh of meshes(root.getObjectByName(name)!)) {
        const colours = mesh.geometry.getAttribute('color');
        const c = new THREE.Color();
        for (let i = 0; i < colours.count; i++) {
          c.fromBufferAttribute(colours, i);
          if (near(c, 0, 0.672, 0.15)) green++;
          if (near(c, 0.014, 0.159, 0.175) || near(c, 0.462, 0.117, 0.045)) old++;
        }
      }
      expect(green, name).toBeGreaterThan(0);
      expect(old, name).toBe(0);
    }
  });
});
