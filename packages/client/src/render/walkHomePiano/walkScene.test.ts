import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import type { HumanSources } from '../models';
import { loadHumanSources, loadManifestModel } from '../modelTestHelper';
import type { WalkView } from '@lodgy/shared';
import { creditsFor } from './walkCredits';
import type { WalkAssets } from './walkAssets';
import { createWalkScene, homecoming, originFor, type WalkScene } from './walkScene';
import { STRETCH } from './walkSet';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const PHONE = 19.5 / 9;
const GAME: ModelKey[] = ['airport.suitcaseRolling', 'airport.bollard', 'airport.planterUrn', 'airport.bench', 'airport.bin'];
const models = new Map<string, THREE.Object3D>();
let assets: WalkAssets;
const view = (x: number, extra: Partial<WalkView> = {}): WalkView => ({ x, facing: 1, speed: 1.4, auto: false, seated: false, canSit: false, canPlay: false, left: null, doorX: null, stage: 'street', into: 0, length: 0, pianist: 'game', ...extra });
const make = (me: CharacterId): WalkScene => createWalkScene({ lite: true, me, assets, creditAt: creditsFor(me, null), game: (key) => models.get(key)?.clone() ?? null, pictures: { want: () => {}, at: () => null } });

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null, addEventListener: () => {} }) });
  human.sources = await loadHumanSources();
  for (const key of GAME) models.set(key, await loadManifestModel(key, true));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const bytes = readFileSync(join(import.meta.dirname, '../../../public/models/walkHomePiano/upright-piano.glb'));
  const piano = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  assets = { piano, textures: {} } as unknown as WalkAssets;
  setLiteHumans(true);
}, 60_000);
afterAll(() => {
  setLiteHumans(false);
  vi.unstubAllGlobals();
});

function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  root.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh.frustumCulled && !frustum.intersectsObject(mesh))) return;
    const many = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    if (many === 0) return;
    draws += 1;
    triangles += (Math.min(mesh.geometry.drawRange.count, mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * many;
  });
  return { draws, triangles };
}

describe('the street\'s origin (rule 23)', () => {
  it('keeps what is drawn inside the camera\'s lane for any walk, in whole stretches, without going back and forth', () => {
    let origin = originFor(0, -8 * STRETCH);
    let moves = 0;
    for (let x = 0; x < 3000; x += 0.02) {
      const next = originFor(x, origin);
      if (next !== origin) moves += 1;
      origin = next;
      expect(Math.abs(origin / STRETCH - Math.round(origin / STRETCH))).toBeLessThan(1e-9);
      expect(x - origin).toBeGreaterThan(50);
      expect(x - origin).toBeLessThan(250);
    }
    expect(moves).toBeLessThan(30);
  });
  it('does not show in the picture: the friend stays where he was on the screen', () => {
    const scene = make('luiz');
    let last: number | null = null;
    for (let x = 100; x < 260; x += 1.4 / 60) {
      scene.update(view(x), 1 / 60, PHONE);
      const friend = scene.root.getObjectByName('friend')!;
      friend.updateWorldMatrix(true, false);
      const on = new THREE.Vector3().setFromMatrixPosition(friend.matrixWorld).project(scene.camera.camera).x;
      if (last !== null && x > 101) expect(Math.abs(on - last)).toBeLessThan(0.002);
      last = on;
    }
    scene.dispose();
  });
});

describe('coming home', () => {
  it('opens the door before he goes in, shuts it behind him, then lights the window', () => {
    expect(homecoming({ stage: 'photo', into: 3 })).toEqual({ door: 0, inside: 0, window: 0 });
    expect(homecoming({ stage: 'inside', into: 1.5 }).door).toBe(1);
    expect(homecoming({ stage: 'inside', into: 3 })).toEqual({ door: 0, inside: 1, window: 0 });
    expect(homecoming({ stage: 'light', into: 2 }).window).toBe(1);
  });
  it('shows nobody once he is in', () => {
    const scene = make('luiz');
    scene.update(view(80, { stage: 'light', into: 1, length: 3, doorX: 80, left: 0, speed: 0 }), 1 / 60, PHONE);
    expect(scene.root.getObjectByName('friend')!.visible).toBe(false);
    scene.dispose();
  });
});

describe('the phone\'s limits (rule 27)', () => {
  it('stays within 110 draw calls and 450,000 triangles everywhere, the arcade and the home included', () => {
    const scene = make('huu');
    let most = { draws: 0, triangles: 0 };
    const look = (v: WalkView) => {
      scene.snap();
      scene.update(v, 1 / 60, PHONE);
      const now = cost(scene.root, scene.camera.camera);
      most = { draws: Math.max(most.draws, now.draws), triangles: Math.max(most.triangles, now.triangles) };
    };
    for (let x = 0; x < 160; x += 1.4) look(view(x));
    look(view(14, { seated: true, speed: 0 }));
    for (let x = 0; x < 80; x += 2.8) look(view(x, { doorX: x + 16.5, left: 12 }));
    for (let x = 14; x < 94; x += 2.8) look(view(x, { doorX: x, left: 0, stage: 'inside', into: 1.5, length: 3 }));
    console.info('walk home, most in one picture', most);
    expect(most.draws).toBeLessThanOrEqual(110);
    expect(most.triangles).toBeLessThanOrEqual(450_000);
    scene.dispose();
  }, 30_000);
});

describe('the suitcase on the street', () => {
  it("has the colour it had in the train: Huu's is pink", () => {
    const model = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 0.3), new THREE.MeshStandardMaterial({ color: 0x404040 })));
    const scene = createWalkScene({ lite: true, me: 'huu', assets, creditAt: creditsFor('huu', null), game: (key) => (key === 'airport.suitcaseRolling' ? model() : null), pictures: { want: () => {}, at: () => null } });
    let colour: THREE.Color | null = null;
    scene.root.getObjectByName('suitcase')!.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) colour = (mesh.material as THREE.MeshStandardMaterial).color;
    });
    const train = new THREE.Color(0x404040).lerp(new THREE.Color(0xffffff), 0.6).multiply(new THREE.Color(0xffbfd8));
    expect(colour!.getHex()).toBe(train.getHex());
    scene.dispose();
  });
});
