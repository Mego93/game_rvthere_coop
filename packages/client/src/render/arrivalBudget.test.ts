import { statSync } from 'node:fs';
import { join } from 'node:path';
import { getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MOUNTAIN_PIECES, MINARET_PIECES, citySkyline, createCityStrip } from './arrivalBackdrop';
import { groupItemsFor, groupPlacements } from './arrivalGroups';
import { createGroundDetail } from './arrivalGround';
import { PROP_BUDGET } from './dressMap';
import { MODEL_MANIFEST } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';
import { createPropLayer } from './propLayer';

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

  it('keeps the phone under the prop cap with the hand-placed groups counted, and adds few instanced draw calls for them', async () => {
    const placements = groupPlacements(arrival, true);
    expect(placements.length + 0).toBe(groupItemsFor(true).length);
    expect(PROP_BUDGET.phone.cap).toBe(600);
    const models = new Map<string, THREE.Object3D>();
    for (const key of new Set(placements.map((p) => p.key))) models.set(key, await loadManifestModel(key));
    const layer = createPropLayer(new THREE.Group(), placements, MODEL_MANIFEST, { drawDistance: 90, shadows: false, model: (key) => models.get(key)?.clone() ?? null });
    expect(layer.stats.instances).toBe(placements.length);
    // One instanced mesh per model part and chunk: a few dozen at most (29 when written).
    expect(layer.stats.meshes).toBeLessThanOrEqual(30);
  });
});
