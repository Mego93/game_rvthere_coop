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
import { createCabinScene, PICTURE_TINTS, type CabinOptions, type CabinScene } from './cabinScene';
import { CABIN, WINDOW_X } from './cabinSet';
import type { HomeFlightView as FlightView, PictureId } from '@lodgy/shared';
import { WEEK_PICTURE_ASPECT } from './weekPictures';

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
      run(scene, what, aspect as number, 160);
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

  it('never shakes or jumps for those who asked for less motion', () => {
    const still = made({ reducedMotion: true });
    const moving = made();
    const travel = (scene: CabinScene) => {
      const seen = new Set<string>();
      let longest = 0;
      const before = scene.camera.position.clone();
      run(scene, PARTS['calm']!, PHONE, 1);
      for (const what of Object.values(PARTS)) {
        scene.react([{ kind: 'slipped', thing: 'bag' }, { kind: 'touchdown' }, { kind: 'missed', beat: 1, thing: 'water', share: 1 }]);
        for (let i = 0; i < 200; i++) {
          before.copy(scene.camera.position);
          scene.update(what, 0.05, PHONE);
          longest = Math.max(longest, before.distanceTo(scene.camera.position));
          if (what.part === 'turbulence') seen.add(scene.camera.position.toArray().join());
        }
      }
      return { seen: seen.size, longest };
    };
    const calm = travel(still);
    expect(calm.seen).toBeLessThan(3);
    expect(calm.longest).toBeLessThan(0.02);
    expect(travel(moving).seen).toBeGreaterThan(5);
    still.dispose();
    moving.dispose();
  });

  it('comes in on the windows within 3 s of the look back, and goes out again for the landing', () => {
    const scene = made();
    // Metres of the row's wall across the picture.
    const across = () => 2 * (scene.camera.position.z * Math.tan((scene.camera.fov * Math.PI) / 360)) * scene.camera.aspect;
    run(scene, PARTS['calm']!, WIDE);
    expect(across()).toBeCloseTo(9.8, 1);
    run(scene, PARTS['look back']!, WIDE, 60);
    expect(across()).toBeCloseTo(9, 1);
    run(scene, PARTS['landing']!, WIDE, 60);
    expect(across()).toBeCloseTo(9.8, 1);
    scene.dispose();
  });

  it.each([['16:9', WIDE], ['19.5:9', PHONE]])('keeps every head and body, and every window, inside the closer view at %s', (_name, aspect) => {
    const scene = made();
    run(scene, PARTS['look back']!, aspect as number, 160);
    const across = (x: number, y: number, z: number) => Math.abs(new THREE.Vector3(x, y, z).project(scene.camera).x);
    for (const id of ALL) {
      const bones: THREE.Vector3[] = [];
      all(scene, `friend-${id}`).find(shown)!.traverse((o) => void (['Head', 'neck_01', 'spine_01', 'pelvis'].includes(o.name) && bones.push(o.getWorldPosition(new THREE.Vector3()))));
      expect(bones).toHaveLength(4);
      // 0.3 m round each bone is wider than a head or a chest.
      for (const bone of bones) for (const side of [-0.3, 0.3]) expect(across(bone.x + side, bone.y, bone.z), id).toBeLessThan(0.99);
    }
    for (const x of WINDOW_X) for (const side of [-1, 1]) expect(across(x + (side * CABIN.windowW) / 2, CABIN.windowY, CABIN.wall)).toBeLessThan(0.99);
    scene.dispose();
  });

  it('never lights a face greener than red over the week', () => {
    const scene = made();
    const lights = scene.root.children.filter((o): o is THREE.Light => (o as THREE.Light).isLight);
    for (const set of Object.keys(PICTURE_TINTS) as PictureId[]) {
      run(scene, view({ part: 'lookback', luiz: 'asleep', pictures: [{ id: set, picture: set, day: null, friends: [], caption: '', general: false }], picture: 0, through: 0.5, beat: null }), PHONE, 60);
      for (const light of lights) expect(light.color.g, set).toBeLessThanOrEqual(light.color.r + 1e-6);
    }
    scene.dispose();
  });

  it('lays the picture exactly under the six windows, each with its own sixth', () => {
    const scene = made();
    for (const what of Object.values(PARTS)) {
      run(scene, what, PHONE, 80);
      const outside = scene.root.getObjectByName('outside') as THREE.Mesh;
      const { width, height } = (outside.geometry as THREE.PlaneGeometry).parameters;
      expect(width / height).toBeCloseTo(WEEK_PICTURE_ASPECT, 6);
      const screen = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(scene.camera);
      const left = WINDOW_X[0]! - CABIN.pitch / 2;
      WINDOW_X.forEach((cx, i) => {
        const slice = screen(outside.position.x + ((i + 0.5) / 6 - 0.5) * width * outside.scale.x, outside.position.y + (height / 2) * outside.scale.y, outside.position.z);
        const window = screen(cx, CABIN.windowY + CABIN.windowH / 2, CABIN.wall);
        expect(slice.x).toBeCloseTo(window.x, 4);
        expect(slice.y).toBeCloseTo(window.y, 4);
        expect(cx).toBeCloseTo(left + (i + 0.5) * CABIN.pitch, 6);
      });
    }
    scene.dispose();
  });

  it('keeps every head off the middle of every window', () => {
    const scene = made();
    for (const what of [PARTS['calm']!, PARTS['look back']!, PARTS['landing']!]) {
      run(scene, what, PHONE, 80);
      const heads: THREE.Vector3[] = [];
      for (const id of ALL) all(scene, `friend-${id}`).find(shown)!.traverse((o) => void (o.name === 'Head' && heads.push(o.getWorldPosition(new THREE.Vector3()))));
      expect(heads).toHaveLength(6);
      for (const x of WINDOW_X) {
        const sight = new THREE.Ray(scene.camera.position, new THREE.Vector3(x, CABIN.windowY, CABIN.wall).sub(scene.camera.position).normalize());
        heads.forEach((head, i) => expect(sight.distanceToPoint(head), `${what.part} ${ALL[i]} ${x.toFixed(2)} ${head.x.toFixed(2)},${head.y.toFixed(2)}`).toBeGreaterThan(0.25));
      }
    }
    scene.dispose();
  });

  it('has no names over the week, and takes the colour of the set on show', () => {
    const scene = made();
    const names = () => ALL.flatMap((id) => all(scene, `name-${id}`)).filter(shown).length;
    run(scene, PARTS['calm']!);
    expect(names()).toBe(5);
    const picture = (set: 'golf' | 'casino') => view({ part: 'lookback', luiz: 'asleep', pictures: [{ id: set, picture: set, day: null, friends: [], caption: '', general: false }], picture: 0, through: 0.5, beat: null });
    const hemisphere = scene.root.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight;
    run(scene, picture('golf'), PHONE, 80);
    expect(names()).toBe(0);
    const golf = hemisphere.color.getHex();
    run(scene, picture('casino'), PHONE, 80);
    expect(hemisphere.color.getHex()).not.toBe(golf);
    scene.dispose();
  });

  it('seats whoever joins and empties the seat of whoever leaves', () => {
    const scene = made({ present: ['huu', 'nandan'] });
    const blankets = () => (scene.root.getObjectByName('folded') as THREE.InstancedMesh).count;
    const here = (id: CharacterId) => all(scene, `friend-${id}`).filter(shown).length;
    run(scene, view(), PHONE, 5);
    expect(blankets()).toBe(3);
    scene.setPresent(['huu', 'rafael']);
    for (const what of Object.values(PARTS)) {
      run(scene, what, PHONE, 5);
      expect([here('huu'), here('rafael'), here('nandan'), here('luiz')]).toEqual([1, 1, 0, 1]);
      expect(blankets()).toBe(3);
      expect(all(scene, 'name-nandan').filter(shown)).toHaveLength(0);
    }
    scene.setPresent(ALL);
    run(scene, view({ flying: 12 }), PHONE, 5);
    expect(ALL.map(here)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(blankets()).toBe(0);
    for (const id of ALL) expect(all(scene, `friend-${id}`).filter(shown)).toHaveLength(1);
    expect(cost(scene).draws).toBeLessThanOrEqual(80);
    scene.setPresent([]);
    run(scene, view(), PHONE, 5);
    expect(ALL.map(here)).toEqual([0, 0, 0, 1, 0, 0]);
    expect(blankets()).toBe(5);
    scene.dispose();
  });

  it('frees the first building when built again, and does nothing once disposed', () => {
    const scene = made();
    const first: (THREE.BufferGeometry | THREE.Material)[] = [];
    scene.root.getObjectByName('cabin')!.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) first.push(mesh.geometry, mesh.material as THREE.Material);
    });
    const left = new Set(first);
    for (const item of first) (item as THREE.Material).addEventListener('dispose', () => left.delete(item));
    scene.build(assets);
    expect(first.length).toBeGreaterThan(3);
    expect(left.size).toBe(0);
    expect(all(scene, 'cabin')).toHaveLength(1);
    scene.dispose();
    scene.build(assets);
    scene.setPresent(ALL);
    scene.emote('huu', 'wave');
    scene.react([{ kind: 'touchdown' }]);
    scene.update(view(), 0.05, PHONE);
    expect(scene.root.children).toHaveLength(0);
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
