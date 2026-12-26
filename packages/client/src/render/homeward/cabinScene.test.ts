import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import type { HumanSources } from '../models';
import { loadHumanSources } from '../modelTestHelper';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { createCabinScene, type CabinOptions, type CabinScene } from './cabinScene';
import { CABIN, WINDOW_X } from './cabinSet';
import type { FlightView } from './shared';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const ALL: CharacterId[] = ['huu', 'sounile', 'rafael', 'luiz', 'nandan', 'alexander'];
const WIDE = 16 / 9;
const PHONE = 19.5 / 9;
// A canvas that draws nothing, so that the textures the scene makes exist in Node.
const context: unknown = new Proxy(function () {}, { get: (_t, key) => (key === 'width' ? 10 : context), apply: () => context, set: () => true });
const canvas = (drawing: boolean) => ({ createElement: () => ({ width: 0, height: 0, getContext: () => (drawing ? context : null) }) });

let assets: TerminalAssets;

beforeAll(async () => {
  vi.stubGlobal('document', canvas(false));
  human.sources = await loadHumanSources();
  const loader = new GLTFLoader();
  const models = new Map<string, THREE.Object3D>();
  for (const name of ['plane-seats', 'galley']) {
    const bytes = readFileSync(join(import.meta.dirname, '../../../public/models/terminal', `${name}.glb`));
    models.set(name, (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
  }
  assets = { model: (name) => models.get(name) ?? null, textures: {} };
  setLiteHumans(true);
}, 60_000);
afterAll(() => {
  setLiteHumans(false);
  vi.unstubAllGlobals();
});

const made = (options: Partial<CabinOptions> = {}): CabinScene => createCabinScene({ lite: true, me: 'huu', present: ALL, model: assets, ...options });

const view = (extra: Partial<FlightView> = {}): FlightView => ({
  part: 'turbulence', t: 10, left: 35, done: false, flying: 0, held: { water: true, blanket: true, bag: true }, beat: { index: 3, thing: 'water', in: 0.4 },
  pictures: [], picture: null, through: 0, luiz: 'ill', landed: false, ...extra,
});

const PARTS: Record<string, FlightView> = {
  calm: view(),
  'all flying': view({ flying: 12, held: { water: false, blanket: false, bag: false } }),
  'look back': view({ part: 'lookback', luiz: 'asleep', pictures: Array(8).fill({}), picture: 2, through: 0.5, beat: null }),
  landing: view({ part: 'landing', t: 22, luiz: 'cured', landed: true, beat: null }),
};

const run = (scene: CabinScene, what: FlightView, aspect = PHONE, frames = 60) => {
  for (let i = 0; i < frames; i++) scene.update(what, 0.05, aspect);
  scene.root.updateMatrixWorld(true);
};

function cost(scene: CabinScene): { draws: number; triangles: number } {
  const camera = scene.camera;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  scene.root.traverseVisible((o) => {
    if ((o as THREE.Sprite).isSprite) {
      draws += 1;
      triangles += 2;
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.frustumCulled && !frustum.intersectsObject(mesh))) return;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    if (count === 0) return;
    draws += 1;
    triangles += ((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * count;
  });
  return { draws, triangles };
}

const shown = (o: THREE.Object3D | undefined): boolean => {
  for (let at: THREE.Object3D | null = o ?? null; at; at = at.parent) if (!at.visible) return false;
  return o !== undefined;
};
const all = (scene: CabinScene, name: string) => {
  const found: THREE.Object3D[] = [];
  scene.root.traverse((o) => void (o.name === name && found.push(o)));
  return found;
};
const flyingCount = (scene: CabinScene) => scene.root.getObjectByName('flyers')!.children.reduce((sum, m) => sum + (m as THREE.InstancedMesh).count, 0);

describe('the cabin', () => {
  it('stays within a phone\'s draw calls and triangles in every part', () => {
    const scene = made();
    const table: Record<string, unknown> = {};
    for (const [name, what] of Object.entries(PARTS)) {
      run(scene, what);
      const found = cost(scene);
      table[name] = found;
      expect(found.draws, name).toBeLessThanOrEqual(80);
      expect(found.triangles, name).toBeLessThanOrEqual(300_000);
    }
    console.info(JSON.stringify(table));
    scene.dispose();
  });

  it.each([['16:9', WIDE], ['19.5:9', PHONE], ['4:3', 4 / 3]])('has every window and every friend in the picture at %s', (_name, aspect) => {
    const scene = made();
    for (const what of Object.values(PARTS)) {
      run(scene, what, aspect as number, 20);
      const seen = (x: number, y: number, z: number) => {
        const at = new THREE.Vector3(x, y, z).project(scene.camera);
        expect(Math.abs(at.x), `x of ${x}`).toBeLessThan(0.98);
        expect(Math.abs(at.y), `y of ${y}`).toBeLessThan(0.98);
      };
      for (const x of WINDOW_X) for (const dx of [-1, 1]) for (const dy of [-1, 1]) seen(x + (dx * CABIN.windowW) / 2, CABIN.windowY + (dy * CABIN.windowH) / 2, CABIN.wall);
      for (const id of ALL) {
        const friend = all(scene, `friend-${id}`).find(shown)!;
        const at = friend.getWorldPosition(new THREE.Vector3());
        seen(at.x, at.y, at.z);
        seen(at.x, at.y + 1.6, at.z);
      }
    }
    scene.dispose();
  });

  it('shows as many things in the air as are flying, and lets them fall', () => {
    const scene = made();
    run(scene, view({ flying: 5 }));
    expect(flyingCount(scene)).toBe(5);
    run(scene, view({ flying: 12 }), PHONE, 200);
    expect(flyingCount(scene)).toBe(12);
    run(scene, PARTS['look back']!);
    expect(flyingCount(scene)).toBe(0);
    scene.dispose();
  });

  it('lifts what is not held off Luiz', () => {
    const scene = made();
    const height = () => scene.root.getObjectByName('glass')!.position.y;
    run(scene, view());
    const held = height();
    run(scene, view({ held: { water: false, blanket: true, bag: true } }));
    expect(height()).toBeGreaterThan(held + 0.5);
    scene.dispose();
  });

  it('always has one Luiz, played or not, and no one else who is absent', () => {
    const scene = made({ present: ['huu', 'nandan'] });
    for (const what of Object.values(PARTS)) {
      run(scene, what, PHONE, 5);
      expect(all(scene, 'friend-luiz').filter(shown)).toHaveLength(1);
      expect(all(scene, 'friend-rafael')).toHaveLength(0);
      expect(all(scene, 'friend-nandan').filter(shown)).toHaveLength(1);
    }
    scene.dispose();
  });

  it('never moves the camera for those who asked for less motion', () => {
    const still = made({ reducedMotion: true });
    const moving = made();
    const travel = (scene: CabinScene) => {
      const seen = new Set<string>();
      for (const what of Object.values(PARTS)) {
        scene.react([{ kind: 'slipped', thing: 'bag' }, { kind: 'touchdown' }, { kind: 'missed', beat: 1, thing: 'water', share: 1 }]);
        for (let i = 0; i < 10; i++) {
          scene.update(what, 0.05, PHONE);
          seen.add(scene.camera.position.toArray().join());
        }
      }
      return seen.size;
    };
    expect(travel(still)).toBe(1);
    expect(travel(moving)).toBeGreaterThan(5);
    still.dispose();
    moving.dispose();
  });

  it('is drawn without its files, the seats and the galley plain ones', () => {
    const bare = createCabinScene({ lite: true, me: 'huu', present: ALL });
    run(bare, view());
    expect(cost(bare).triangles).toBeGreaterThan(5_000);
    const plain = cost(bare).triangles;
    bare.build(assets);
    run(bare, view());
    expect(cost(bare).triangles).not.toBe(plain);
    bare.dispose();
  });

  it('frees every geometry, material and texture it made, and no picture it was given', () => {
    vi.stubGlobal('document', canvas(true));
    const scene = made();
    const picture = new THREE.Texture();
    const theirs = vi.fn();
    picture.addEventListener('dispose', theirs);
    scene.setPictures(() => picture);
    run(scene, PARTS['look back']!);
    const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
    scene.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
      // A sprite's quad is three's own.
      if (mesh.isMesh && !mesh.geometry.userData.shared) owned.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material.userData.shared) continue;
        owned.add(material);
        const map = (material as THREE.MeshBasicMaterial).map;
        if (map) owned.add(map);
        for (const { value } of Object.values((material as THREE.ShaderMaterial).uniforms ?? {})) if (value instanceof THREE.Texture && value !== picture) owned.add(value);
      }
    });
    const left = new Set(owned);
    for (const item of owned) (item as THREE.Material).addEventListener('dispose', () => left.delete(item));
    scene.dispose();
    expect(owned.size).toBeGreaterThan(20);
    expect([...left].map((item) => item.constructor.name)).toEqual([]);
    expect(theirs).not.toHaveBeenCalled();
    vi.stubGlobal('document', canvas(false));
  });
});
