import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';

const MODELS = join(import.meta.dirname, '../../public/models');
const PACK = join(MODELS, 'arrival/light.glb');
const SKETCHFAB = [
  'palm-tall', 'suitcase-trunk', 'bollard-post', 'suitcase-brown', 'hedge', 'flag-pole', 'suitcase-rolling', 'baggage-cart', 'lamp-post',
  'traffic-cone', 'luggage-trolley', 'drain-grate', 'bench-modern', 'taxi-yellow', 'booth-guard', 'bin', 'wayfinding-totem', 'fountain',
  'planter-urn', 'guard-booth', 'taxi', 'minibus', 'seats-row', 'car-sedan', 'car-hatch', 'car-sedan-phone', 'car-hatch-phone',
  'bus-stop-glass', 'cafe-terrace',
];
const SOURCES: [string, string][] = [
  ...SKETCHFAB.map((name): [string, string] => [name, `sketchfab/${name}.glb`]),
  ...readdirSync(join(MODELS, 'terminal'))
    .filter((f) => f.endsWith('.glb') && f !== 'airliner.glb')
    .map((f): [string, string] => [f.slice(0, -4), `terminal/${f}`])
    .filter(([, file]) => sourceTriangles(file) > 250),
];

// Largest share of the source's triangles, where simplifying further showed: [mid, far].
const LIMITS: Record<string, [number, number]> = {
  // Hollow or thin frames, rails, steps and grilles: fewer triangles open holes or lose bars.
  'aircraft-stair': [0.75, 0.35], 'baggage-belt': [0.65, 0.35], 'baggage-cart': [0.6, 0.16], 'bus-stop-glass': [0.9, 0.16],
  'cafe-terrace': [0.95, 0.36], 'escalator': [0.95, 0.47], 'floodlight': [0.6, 0.27], 'guard-booth': [0.8, 0.16], 'stairs': [0.6, 0.28],
  'scanner-arch': [0.55, 0.2], 'bollard-post': [0.45, 0.2], 'bench-modern': [0.6, 0.16], 'luggage-trolley': [0.5, 0.2],
  // Low-poly or flat-shaded already: every face is part of the shape.
  'car-sedan': [0.6, 0.16], 'car-hatch': [0.6, 0.16], 'car-sedan-phone': [0.9, 0.3], 'car-hatch-phone': [0.9, 0.3], 'taxi-yellow': [0.8, 0.16],
  'taxi': [0.65, 0.35], 'minibus': [0.65, 0.25], 'fuel-truck': [0.7, 0.3], 'jetbridge': [1, 1], 'info-desk': [0.85, 0.85], 'lantern': [0.65, 0.25],
  'traffic-cone': [0.7, 0.27], 'fountain': [0.75, 0.25], 'bin': [0.5, 0.3], 'suitcase-brown': [0.55, 0.18], 'baggage-tug': [0.5, 0.17],
  // Many small separate objects, none of which may vanish.
  'shelf-goods': [0.75, 0.3], 'shelf-bottles': [0.55, 0.18], 'book-rack': [0.6, 0.23], 'sweets-stand': [0.55, 0.23], 'cafe-counter': [0.5, 0.19],
  // Leaves: thinned further, the crown shows through.
  'palm-tall': [0.55, 0.16], 'potted-palm': [0.65, 0.19], 'hedge': [0.6, 0.16],
};

function sourceTriangles(file: string): number {
  const bytes = readFileSync(join(MODELS, file));
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  let total = 0;
  for (const mesh of json.meshes) for (const p of mesh.primitives) total += json.accessors[p.indices ?? p.attributes.POSITION].count / 3;
  return total;
}

async function load(file: string): Promise<GLTF> {
  const bytes = readFileSync(join(MODELS, file));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o); });
  return found;
}

const triangles = (list: THREE.Mesh[]) => list.reduce((sum, m) => sum + (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3, 0);

function bounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root, true);
}

let pack: Promise<GLTF> | undefined;

describe('arrival light pack', () => {
  it('is at most 2.5 MB and holds no image or texture', () => {
    expect(statSync(PACK).size).toBeLessThanOrEqual(2.5 * 1024 * 1024);
    const bytes = readFileSync(PACK);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    expect(json.images ?? []).toEqual([]);
    expect(json.textures ?? []).toEqual([]);
    expect(json.extensionsUsed ?? []).not.toContain('KHR_draco_mesh_compression');
    expect(json.extensionsUsed ?? []).not.toContain('EXT_meshopt_compression');
  });

  it.each(SOURCES)('%s has a mid and a far version that pair with it', async (name, file) => {
    const light = await (pack ??= load('arrival/light.glb'));
    const source = (await load(file)).scene;
    const original = meshes(source);
    const size = bounds(source).getSize(new THREE.Vector3());
    const box = bounds(source);
    const [midLimit, farLimit] = LIMITS[name] ?? [0.45, 0.16];
    for (const [level, limit] of [['mid', midLimit], ['far', farLimit]] as const) {
      const holder = light.scene.children.find((c) => c.name === `${name}__${level}`);
      expect(holder, `${name}__${level}`).toBeDefined();
      const simple = meshes(holder!);
      expect(simple.length).toBe(original.length);
      simple.forEach((mesh, i) => {
        const attributes = (m: THREE.Mesh) => Object.keys(m.geometry.attributes).filter((a) => ['position', 'normal', 'uv', 'color'].includes(a)).sort();
        const source = original[i]!;
        const material = source.material as THREE.MeshStandardMaterial;
        // A uv that no texture reads is not worth its bytes.
        const textured = Boolean(material.map ?? material.normalMap);
        const read = (list: string[]) => list.filter((a) => a !== 'uv' || textured);
        expect(read(attributes(mesh)), `${level} mesh ${i}`).toEqual(read(attributes(source)));
        expect(triangles([mesh])).toBeGreaterThanOrEqual(1);
      });
      expect(triangles(simple) / triangles(original), level).toBeLessThanOrEqual(limit);
      const own = bounds(holder!);
      // A side thinner than a tenth of the model is measured against that tenth.
      const floor = Math.max(size.x, size.y, size.z) * 0.1;
      for (const axis of ['x', 'y', 'z'] as const) {
        const slack = 0.04 * Math.max(size[axis], floor);
        expect(Math.abs(own.min[axis] - box.min[axis]), `${level} min ${axis}`).toBeLessThanOrEqual(slack);
        expect(Math.abs(own.max[axis] - box.max[axis]), `${level} max ${axis}`).toBeLessThanOrEqual(slack);
      }
    }
  });
});
