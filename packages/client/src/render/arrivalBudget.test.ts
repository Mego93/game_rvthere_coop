import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ARRIVAL_ROUTES, getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { MOUNTAIN_PIECES, MINARET_PIECES, citySkyline, createCityStrip } from './arrivalBackdrop';
import { LIGHT_FILE, lightPack } from './arrivalLight';
import { pourOutdoors } from './arrivalOutdoors';
import { OUTDOOR_STEPS, placementsOf, standingOf } from './arrivalScene';
import { createGroundDetail } from './arrivalGround';
import { PROP_BUDGET } from './dressMap';
import { loadManifestModel } from './modelTestHelper';

// Every standing model of the street and its groups, drawn all at once.
const PHONE_PROP_TRIANGLES = 500_000;
// What a phone draws of them, all round the player, from the worst point of the routes.
const PHONE_OUTDOOR_TRIANGLES = 120_000;
const PUBLIC = join(import.meta.dirname, '../../public');
const arrival = getCourse('arrival');

// Every file step 43a2 adds: the thirteen models and the five texture sets (diffuse and normal).
export const NEW_MODELS = ['cafe-terrace', 'hedge', 'wall-low', 'mountains-peaks', 'mountain-massif', 'mosque-minaret', 'minaret-slim', 'booth-guard', 'drain-grate', 'manhole', 'taxi-yellow', 'suitcase-brown', 'suitcase-trunk'];
export const NEW_TEXTURES = ['paving-pavers', 'paving-large', 'concrete', 'kerb', 'grass'];

describe('step 43a2 budget (test 3)', () => {
  it('the new files total at most 4 MB', () => {
    let total = 0;
    for (const name of NEW_MODELS) total += statSync(join(PUBLIC, 'models/sketchfab', `${name}.glb`)).size;
    for (const name of NEW_TEXTURES) for (const kind of ['diffuse', 'normal']) total += statSync(join(PUBLIC, 'textures', name, `${kind}.jpg`)).size;
    expect(total).toBeLessThanOrEqual(4 * 1024 * 1024);
  });

  it('the painting and paving add at most 6 draw calls on a phone: the kerbs, two decal meshes and the plaza\'s two', () => {
    for (const options of [{ phone: true }, { phone: true, flat: true }]) {
      const detail = createGroundDetail(arrival, { ...options, seed: 4301 });
      expect(detail.drawCalls).toBe(detail.group.children.length);
      expect(detail.drawCalls).toBeLessThanOrEqual(6);
      expect(detail.group.children.map((c) => c.name).sort()).toEqual(['ground-dirt', 'ground-grass', 'ground-kerbs', 'ground-paint', 'ground-pavers']);
    }
    expect(createGroundDetail(arrival, { phone: false, seed: 4301 }).drawCalls).toBe(7);
  });

  it('the skyline is one draw call, with vertex colours, and the whole backdrop is a few meshes with no collider', () => {
    const city = createCityStrip(citySkyline(4301))!;
    expect(city.isMesh).toBe(true);
    expect(city.geometry.getAttribute('color')).toBeDefined();
    expect(MOUNTAIN_PIECES.length + MINARET_PIECES.length).toBeLessThanOrEqual(12);
  });

  it('draws what stands outside in few triangles from anywhere on the three routes', async () => {
    const placements = placementsOf(arrival);
    expect(placements.length).toBeLessThanOrEqual(PROP_BUDGET.phone.cap);
    const models = new Map<string, THREE.Object3D>();
    for (const key of new Set(placements.map((p) => p.key))) models.set(key, await loadManifestModel(key, true));
    const bytes = readFileSync(join(PUBLIC, 'models', LIGHT_FILE));
    const light = lightPack((await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
    const outdoors = pourOutdoors(standingOf(placements), { phone: true, light, model: (key) => models.get(key)?.clone() ?? null });
    expect(outdoors.pieces.list).toHaveLength(placements.length);
    const triangles = () => outdoors.meshes.reduce((sum, mesh) => sum + (mesh.visible ? mesh.geometry.drawRange.count / 3 : 0), 0);
    let most = 0;
    for (const route of ARRIVAL_ROUTES) {
      for (const { x, y, z } of route.points) {
        outdoors.pieces.choose({ x, y: y + 1.6, z }, OUTDOOR_STEPS.phone, () => true);
        for (const mesh of outdoors.meshes) mesh.refresh();
        most = Math.max(most, triangles());
      }
    }
    expect(most).toBeLessThanOrEqual(PHONE_OUTDOOR_TRIANGLES);
  }, 60_000);

  it('gives a phone one-mesh cars, and caps the street\'s meshes and triangles there', async () => {
    const placements = placementsOf(arrival);
    const sizes = new Map<string, { meshes: number; triangles: number }>();
    for (const key of new Set(placements.map((p) => p.key))) {
      const model = await loadManifestModel(key, true);
      let meshes = 0;
      let triangles = 0;
      model.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        meshes++;
        triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
      });
      sizes.set(key, { meshes, triangles });
    }
    for (const key of ['airport.carSedan', 'airport.carHatch']) {
      expect(sizes.get(key)!.meshes, key).toBe(1);
      expect(sizes.get(key)!.triangles, key).toBeLessThanOrEqual(1200);
    }
    for (const [key, size] of sizes) expect(size.meshes, key).toBeLessThanOrEqual(24);
    expect(placements.reduce((sum, p) => sum + sizes.get(p.key)!.triangles, 0)).toBeLessThanOrEqual(PHONE_PROP_TRIANGLES);
  }, 60_000);
});
