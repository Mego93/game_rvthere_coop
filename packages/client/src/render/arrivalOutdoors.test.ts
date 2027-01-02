import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { EVERY } from './arrivalDetail';
import { LIGHT_FILE, lightPack, type LightPack } from './arrivalLight';
import { pourOutdoors, type Standing } from './arrivalOutdoors';
import type { ModelKey } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';

const at = (x: number, z: number) => new THREE.Matrix4().makeTranslation(x, 0, z);
const models = new Map<string, THREE.Object3D>();
let light: LightPack;

beforeAll(async () => {
  for (const key of ['airport.bollard', 'airport.carSedan', 'airport.hedge'] as const) models.set(key, await loadManifestModel(key, true));
  const bytes = readFileSync(join(import.meta.dirname, '../../public/models', LIGHT_FILE));
  light = lightPack((await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
}, 60_000);

const pour = (things: Standing[], pack: LightPack | null = light) => pourOutdoors(things, { phone: true, light: pack, model: (key) => models.get(key)?.clone() ?? null });
const row = (key: ModelKey, count: number): Standing[] => Array.from({ length: count }, (_, i) => ({ key, matrix: at(i * 10, 0) }));
const triangles = (group: THREE.Object3D) => {
  let sum = 0;
  group.traverseVisible((o) => (sum += (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.drawRange.count / 3 : 0));
  return sum;
};
const steps = { full: 0.3, mid: 0.085, gone: 0.006 };

describe('what stands outdoors', () => {
  it('is poured into a few meshes, however many things there are', () => {
    const made = pour([...row('airport.bollard', 20), ...row('airport.hedge', 5)]);
    expect(made.pieces.list).toHaveLength(25);
    expect(made.meshes.length).toBeLessThanOrEqual(3);
  });

  it('stands where it is put, in the size the game gives it', () => {
    const made = pour([{ key: 'airport.bollard', matrix: at(7, -3) }]);
    const { min, max } = made.pieces.list[0]!.bounds;
    const height = new THREE.Box3().setFromObject(models.get('airport.bollard')!).max.y;
    expect(max.y).toBeCloseTo(height, 1);
    expect(min.y).toBeCloseTo(0, 1);
    expect((min.x + max.x) / 2).toBeCloseTo(7, 1);
    expect((min.z + max.z) / 2).toBeCloseTo(-3, 1);
  });

  it('draws far things in fewer triangles and leaves out the hidden ones', () => {
    const made = pour(row('airport.bollard', 20));
    const show = (z: number, seen: boolean) => {
      made.pieces.choose({ x: 95, y: 1.6, z }, steps, () => seen);
      for (const mesh of made.meshes) mesh.refresh();
      return drawn();
    };
    const drawn = () => made.meshes.reduce((sum, mesh) => sum + triangles(mesh), 0);
    const whole = drawn();
    expect(show(40, true)).toBeLessThan(whole * 0.7);
    expect(show(0, false)).toBe(0);
  });

  it('keeps one version of a thing without the file of the simpler ones', () => {
    const made = pour(row('airport.bollard', 3), null);
    expect(made.parts.every((part) => part.levels === EVERY)).toBe(true);
  });

  it('paints a car\'s body in its own colour and not the rest of it', () => {
    const paint = 0x1f6f6d;
    const made = pour([{ key: 'airport.carSedan', matrix: at(0, 0), paint }, { key: 'airport.carSedan', matrix: at(20, 0) }]);
    const colour = new THREE.Color().setHex(paint, THREE.SRGBColorSpace);
    const xs: number[] = [];
    for (const mesh of made.meshes) {
      const colours = mesh.geometry.getAttribute('color');
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < colours.count; i++) if (Math.abs(colours.getX(i) - colour.r) + Math.abs(colours.getY(i) - colour.g) + Math.abs(colours.getZ(i) - colour.b) < 0.002) xs.push(position.getX(i));
    }
    expect(xs.length).toBeGreaterThan(50);
    expect(Math.max(...xs)).toBeLessThan(10);
  });
});
