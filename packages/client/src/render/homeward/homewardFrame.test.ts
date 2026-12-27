import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHARACTER_IDS } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import type { HumanSources } from '../models';
import { loadHumanSources, loadManifestModel } from '../modelTestHelper';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { createCabinScene } from './cabinScene';
import type { HomeFlightView as FlightView } from '@lodgy/shared';
import { buildSet, WEEK_SET_MODELS } from './weekPictures';
import { SETS } from './weekSets';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const models = new Map<ModelKey, THREE.Group>();
let assets: TerminalAssets;

beforeAll(async () => {
  human.sources = await loadHumanSources();
  await Promise.all(WEEK_SET_MODELS.map(async (key) => models.set(key, await loadManifestModel(key, true))));
  const loader = new GLTFLoader();
  const airport = new Map<string, THREE.Object3D>();
  for (const name of ['plane-seats', 'galley']) {
    const bytes = readFileSync(join(import.meta.dirname, '../../../public/models/terminal', `${name}.glb`));
    airport.set(name, (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
  }
  assets = { model: (name) => airport.get(name) ?? null, textures: {} };
  setLiteHumans(true);
}, 60_000);
afterAll(() => setLiteHumans(false));

// Everything visible, whether or not a camera would cull it: the most a frame could draw.
function cost(root: THREE.Object3D) {
  let draws = 0;
  let triangles = 0;
  root.traverseVisible((o) => {
    if ((o as THREE.Sprite).isSprite) {
      draws += 1;
      triangles += 2;
      return;
    }
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    if (count === 0) return;
    draws += 1;
    triangles += ((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * count;
  });
  return { draws, triangles };
}

describe('the worst whole frame on a phone', () => {
  it('is within 110 draw calls and 450,000 triangles: the cabin with six friends and 12 things flying, and a week set drawn too', () => {
    const scene = createCabinScene({ lite: true, me: 'huu', present: CHARACTER_IDS, model: assets });
    const view: FlightView = {
      part: 'turbulence', t: 30, left: 15, done: false, flying: 12, held: { water: false, blanket: false, bag: false }, beat: { index: 20, thing: 'bag', in: 0.3 },
      pictures: [], picture: null, through: 0, luiz: 'ill', landed: false,
    };
    for (let i = 0; i < 200; i++) scene.update(view, 0.05, 19.5 / 9);
    const cabin = cost(scene.root);
    const most = { draws: 0, triangles: 0 };
    for (const id of Object.keys(SETS) as (keyof typeof SETS)[]) {
      for (let count = 1; count <= CHARACTER_IDS.length; count++) {
        const set = buildSet({ id, picture: id, day: null, friends: CHARACTER_IDS.slice(0, count), caption: '', general: false }, { lite: true, model: (key) => models.get(key)?.clone() ?? null });
        const found = cost(set.scene);
        most.draws = Math.max(most.draws, found.draws);
        most.triangles = Math.max(most.triangles, found.triangles);
        set.dispose();
      }
    }
    console.info('cabin', JSON.stringify(cabin), 'heaviest set', JSON.stringify(most));
    expect(cabin.draws + most.draws).toBeLessThanOrEqual(110);
    expect(cabin.triangles + most.triangles).toBeLessThanOrEqual(450_000);
    scene.dispose();
  }, 60_000);
});
