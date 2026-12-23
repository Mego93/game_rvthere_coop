import { statSync } from 'node:fs';
import { join } from 'node:path';
import { CAMP_SOLIDS, getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAMP_BUILDERS, CAMP_MODELS, CAMP_PARTS, teapot } from './campFurniture';
import { fitted } from './models';
import { CAMP, TENT_POLES } from './campLayout';
import { createCampScene } from './campScene';
import { courseModelKeys } from './courseModels';
import { roofY } from './campTent';
import { MODEL_MANIFEST, modelFile, type ModelKey } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';

describe('the camp drawn', () => {
  it('draws every solid thing, by a shape of its own or a model of the manifest', () => {
    for (const s of CAMP_SOLIDS) expect(CAMP_BUILDERS[s.kind] ?? CAMP_MODELS[s.kind] ?? CAMP_PARTS[s.kind], s.kind).toBeDefined();
    for (const model of Object.values(CAMP_MODELS)) expect(model!.key in MODEL_MANIFEST, model!.key).toBe(true);
  });

  it('fills each box with its shape to within 10 cm', () => {
    for (const s of CAMP_SOLIDS) {
      const build = CAMP_BUILDERS[s.kind];
      if (!build) continue;
      const bounds = new THREE.Box3();
      for (const { geometry } of build(s)) {
        geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox!);
      }
      const got = [bounds.min.x, bounds.max.x, bounds.min.y, bounds.max.y, bounds.min.z, bounds.max.z];
      const want = [-s.w / 2, s.w / 2, 0, s.h, -s.d / 2, s.d / 2];
      got.forEach((v, k) => expect(Math.abs(v - want[k]!), `${s.kind} side ${k}: ${v.toFixed(2)} for ${want[k]!.toFixed(2)}`).toBeLessThanOrEqual(0.1));
    }
  });

  it('has boxes of its models\' own shape: stretched to fit, none is pulled out of true by more than a third', async () => {
    for (const s of CAMP_SOLIDS) {
      const drawn = CAMP_MODELS[s.kind];
      if (!drawn) continue;
      const size = new THREE.Box3().setFromObject(await loadManifestModel(drawn.key as ModelKey)).getSize(new THREE.Vector3());
      const [w, h, d] = drawn.size ?? [s.w, s.h, s.d];
      const ratios = [w / (drawn.copies ?? 1) / size.x, h / size.y, d / size.z];
      expect(Math.max(...ratios) / Math.min(...ratios), `${s.kind} ${ratios.map((r) => r.toFixed(2)).join(' ')}`).toBeLessThanOrEqual(1.35);
    }
  }, 60_000);

  it('makes no air solid: what each model\'s box holds reaches every side of it', async () => {
    for (const item of CAMP_SOLIDS) {
      const owner = CAMP_PARTS[item.kind];
      const kind = owner && owner !== 'tent' ? owner : item.kind;
      const drawn = CAMP_MODELS[kind];
      // Sacks are three, side by side: their rounded corners are the air.
      if (!drawn || (drawn.copies ?? 1) > 1) continue;
      // The model this box belongs to stands at the nearest item of its kind.
      const body = CAMP_SOLIDS.filter((s) => s.kind === kind).sort((a, b) => Math.hypot(a.x - item.x, a.z - item.z) - Math.hypot(b.x - item.x, b.z - item.z))[0]!;
      const [w, h, d] = drawn.size ?? [body.w, body.h, body.d];
      const [ox, oz] = drawn.off ?? [0, 0];
      const root = fitted(await loadManifestModel(drawn.key as ModelKey), { x: w, y: h, z: d });
      const c = Math.cos(body.yaw);
      const s = Math.sin(body.yaw);
      const dx = item.x - body.x;
      const dz = item.z - body.z;
      // The box's middle in the model's frame.
      const cx = dx * c - dz * s - ox;
      const cz = dx * s + dz * c - oz;
      const lift = item.lift ?? 0;
      root.updateMatrixWorld(true);
      const held = new THREE.Box3();
      const v = new THREE.Vector3();
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const at = mesh.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(v.x - cx) <= item.w / 2 + 0.1 && Math.abs(v.z - cz) <= item.d / 2 + 0.1 && v.y >= lift - 0.1) held.expandByPoint(v);
        }
      });
      const gaps = [held.min.x - (cx - item.w / 2), cx + item.w / 2 - held.max.x, held.min.z - (cz - item.d / 2), cz + item.d / 2 - held.max.z, lift + item.h - held.max.y];
      expect(Math.max(...gaps), `${item.kind} ${gaps.map((g) => g.toFixed(2)).join(' ')}`).toBeLessThanOrEqual(0.15);
    }
  }, 60_000);

  it('stands its poles where the tent has them', () => {
    expect(CAMP_SOLIDS.filter((s) => s.kind === 'tent-pole').map((s) => [s.x, s.z])).toEqual(TENT_POLES.map((p) => [p.x, p.z]));
  });

  it('hangs the roof over the walls, up on its poles and sagging between them', () => {
    for (const pole of TENT_POLES) expect(roofY(pole.x, pole.z)).toBeCloseTo(pole.height, 0);
    expect(roofY(0, -8)).toBeLessThan(roofY(TENT_POLES[0]!.x, -8));
    for (let x = CAMP.tent.x0; x <= CAMP.tent.x1; x += 0.5) for (let z = CAMP.tent.z0; z <= CAMP.tent.z1; z += 0.5) expect(roofY(x, z), `${x},${z}`).toBeGreaterThan(2.75);
  });

  it('pours from a teapot with a spout out to one side and a lid taller than it is wide', () => {
    const bounds = new THREE.Box3();
    for (const { geometry } of teapot()) {
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox!);
    }
    expect(bounds.max.x).toBeGreaterThan(0.18);
    expect(bounds.max.y).toBeGreaterThan(0.29);
  });

  it('fetches at most 4 MB of models on a desktop and 2 MB on a phone, its own and the repository\'s', () => {
    for (const [light, limit] of [[false, 4e6], [true, 2e6]] as const) {
      const keys: ModelKey[] = [...courseModelKeys('camp', []), 'camp.table', 'camp.cushion', 'item.tajine'];
      const files = new Set(keys.map((key) => modelFile(MODEL_MANIFEST[key], light)));
      const bytes = [...files].reduce((sum, file) => sum + statSync(join(import.meta.dirname, '../../public/models', file)).size, 0);
      expect(bytes, `${light ? 'phone' : 'desktop'} ${bytes}`).toBeLessThanOrEqual(limit);
    }
  });

  it('is a few meshes, with lantern light on a desktop only', () => {
    const count = (lite: boolean) => {
      let meshes = 0;
      let lights = 0;
      createCampScene({ ...getCourse('camp'), spots: [] }, { lite, flat: lite }).group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes++;
        if ((o as THREE.Light).isLight) lights++;
      });
      return { meshes, lights };
    };
    expect(count(true).meshes).toBeLessThanOrEqual(10);
    expect(count(true).lights).toBe(0);
    expect(count(false).lights).toBeGreaterThan(0);
  });
});
