import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { GOLF_SOLIDS, getCourse, type GolfSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { courseModelKeys } from './courseModels';
import { GOLF_DRAW, GOLF_MODELS } from './golfFurniture';
import { createKit } from './golfKit';
import { createGolfScene } from './golfScene';
import { createGolfRange, townPlacements } from './golfRange';
import { MODEL_MANIFEST, modelFile, type ModelEntry, type ModelKey } from './modelManifest';

const PUBLIC = join(import.meta.dirname, '../../public/models');
const models = GOLF_MODELS as Partial<Record<GolfSolid['kind'], ModelKey>>;
const drawnSize = (solid: GolfSolid): THREE.Box3 => {
  const kit = createKit();
  GOLF_DRAW[solid.kind]!(kit, solid);
  const geometry = kit.build()!;
  geometry.computeBoundingBox();
  return geometry.boundingBox!;
};

describe('the PrimeGolf range (step 43d)', () => {
  it('draws something for every solid, by a model or by code, never both', () => {
    for (const solid of GOLF_SOLIDS) expect(Number(solid.kind in GOLF_DRAW) + Number(solid.kind in GOLF_MODELS), solid.kind).toBe(1);
  });

  it('covers each box within 10 cm', () => {
    for (const solid of GOLF_SOLIDS) {
      const key = models[solid.kind];
      // Planters carry plants above the box, which are soft.
      const soft = solid.kind === 'planter' ? 0.8 : 0.1;
      if (key) {
        const size = (MODEL_MANIFEST[key] as ModelEntry).targetSize as { x: number; y: number; z: number };
        const turned = Math.abs(Math.sin(solid.yaw)) > 0.5;
        expect(Math.abs((turned ? size.z : size.x) - solid.w), solid.kind).toBeLessThanOrEqual(0.1);
        expect(Math.abs((turned ? size.x : size.z) - solid.d), solid.kind).toBeLessThanOrEqual(0.1);
        expect(Math.abs(size.y - solid.h), solid.kind).toBeLessThanOrEqual(0.1);
        continue;
      }
      const found = drawnSize(solid);
      const name = `${solid.kind} at ${solid.x},${solid.z}`;
      expect(Math.abs(found.min.x - (solid.x - solid.w / 2)), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(found.max.x - (solid.x + solid.w / 2)), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(found.min.z - (solid.z - solid.d / 2)), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(found.max.z - (solid.z + solid.d / 2)), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(found.min.y - solid.y), name).toBeLessThanOrEqual(0.1);
      expect(found.max.y - (solid.y + solid.h), name).toBeLessThanOrEqual(soft);
      expect(found.max.y - (solid.y + solid.h), name).toBeGreaterThanOrEqual(-0.1);
    }
  });

  it('is a handful of meshes, day and night, and disposes them', () => {
    for (const night of [false, true]) {
      const range = createGolfRange(getCourse('primegolf'), { night });
      const meshes = range.group.children.filter((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh[];
      expect(meshes.length).toBeLessThanOrEqual(16);
      const disposed = meshes.map((mesh) => vi.spyOn(mesh.geometry, 'dispose'));
      range.furnish();
      range.furnish();
      range.dispose();
      for (const spy of disposed) expect(spy).toHaveBeenCalled();
      expect(range.group.children).toEqual([]);
    }
  });

  it('fetches at most 4 MB of its own on desktop and 2 MB on phones', () => {
    const keys = courseModelKeys('primegolf', []);
    for (const [light, limit] of [[false, 4e6], [true, 2e6]] as const) {
      const files = new Set(keys.flatMap((key) => {
        const entry: ModelEntry = MODEL_MANIFEST[key];
        return [modelFile(entry, light), ...(entry.far ? [entry.far] : [])];
      }));
      expect([...files].reduce((sum, file) => sum + statSync(join(PUBLIC, file)).size, 0)).toBeLessThanOrEqual(limit);
    }
  });

  it('loads every model its town and its furniture stand on', () => {
    const loaded = new Set<string>(courseModelKeys('primegolf', []));
    for (const key of [...Object.values(GOLF_MODELS), ...Object.keys(townPlacements(false))]) {
      // Keys without the decor prefix come with the page.
      if (key.startsWith('decor.')) expect(loaded.has(key), key).toBe(true);
      expect(key in MODEL_MANIFEST, key).toBe(true);
    }
  });

  it('keeps the town outside the walls', () => {
    for (const places of Object.values(townPlacements(false))) {
      for (const { x, z } of places) expect(Math.abs(x) > 21 || z > 30.5 || z < -241, `${x},${z}`).toBe(true);
    }
  });

  it('credits every golf file in all three places', () => {
    const texts = ['../../../../CREDITS.md', '../../public/CREDITS.md', '../../public/models/golf/License.txt'].map((path) => readFileSync(join(import.meta.dirname, path), 'utf8'));
    const files = Object.values(MODEL_MANIFEST as Record<string, ModelEntry>).flatMap((entry) => (entry.pack === 'golf' ? [entry.file, entry.phone!] : []));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(statSync(join(PUBLIC, file)).size).toBeGreaterThan(0);
      for (const text of texts) expect(text, file).toContain(file.split('/').pop()!);
    }
  });
});

describe('the aim arrow', () => {
  it('lies from the tee down the field, away from the player', () => {
    const scene = createGolfScene(getCourse('primegolf'));
    scene.update({ aim: 0, ball: null, golf: null });
    const arrow = scene.group.getObjectByName('aim')!;
    arrow.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(arrow);
    expect(box.max.z).toBeLessThanOrEqual(0);
    expect(box.min.z).toBeLessThan(-8);
    scene.dispose();
  });
});
