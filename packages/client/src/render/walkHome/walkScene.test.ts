import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HumanSources } from '../models';
import { setLiteHumans } from '../humanRig';
import { loadHumanSources } from '../modelTestHelper';
import { readWalkAssets, stubDocument, walkView } from './walkFixture';
import { createWalkScene, type WalkScene } from './walkScene';
import { BAY, ENTER_SECONDS, bayX, type WalkView } from '@lodgy/shared';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const PHONE = 19.5 / 9;
const PUBLIC = join(import.meta.dirname, '../../../public');
const credits = readFileSync(join(PUBLIC, 'CREDITS.md'), 'utf8');
let files: Awaited<ReturnType<typeof readWalkAssets>>;
let scene: WalkScene;

const make = (game = files.game) => createWalkScene({ lite: true, me: 'luiz', seed: 1, credits, game });
// The pictures arrive a moment after they are asked for.
const hung = () => new Promise((done) => setTimeout(done, 0));

beforeAll(async () => {
  vi.stubGlobal('document', stubDocument());
  human.sources = await loadHumanSources();
  files = await readWalkAssets();
  setLiteHumans(true);
  scene = make();
  scene.build(files.assets);
}, 60_000);
afterAll(() => {
  setLiteHumans(false);
  scene.dispose();
  vi.unstubAllGlobals();
});

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};
// What the renderer would draw from here: draw calls and triangles.
function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  camera.updateWorldMatrix(true, false);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  for (const mesh of meshesOf(root)) {
    if (mesh.frustumCulled && !frustum.intersectsObject(mesh)) continue;
    draws += 1;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
  }
  return { draws, triangles };
}

const show = async (view: WalkView, of = scene) => {
  of.snap();
  of.update(view, 0.05, PHONE);
  await hung();
  of.update(view, 0.05, PHONE);
};

describe('the street as a whole', () => {
  it('takes at most 110 draw calls and 450,000 triangles on a phone, along 300 m and at the door', { timeout: 120_000 }, async () => {
    const over: string[] = [];
    let most = { draws: 0, triangles: 0 };
    const measure = (name: string) => {
      const c = cost(scene.root, scene.camera);
      most = { draws: Math.max(most.draws, c.draws), triangles: Math.max(most.triangles, c.triangles) };
      if (c.draws > 110 || c.triangles > 450_000) over.push(`${name}: ${c.draws} draws, ${Math.round(c.triangles)} triangles`);
    };
    for (let x = 0; x <= 300; x += 2) {
      await show(walkView(x));
      measure(`${x} m`);
    }
    for (const door of [9, 14]) {
      for (const phase of ['street', 'buzz', 'group', 'enter', 'light', 'dark', 'words', 'done'] as const) {
        for (const phaseSeconds of [0.2, 1.5]) {
          await show(walkView(bayX(door), { door, phase, phaseSeconds, speed: 0 }));
          measure(`${phase} at bay ${door}`);
        }
      }
    }
    console.log(`most: ${most.draws} draws, ${Math.round(most.triangles)} triangles`);
    expect(over).toEqual([]);
    expect(most.draws).toBeGreaterThan(15);
  });

  it('keeps only the bays about him, and builds one a frame as he goes', async () => {
    await show(walkView(100));
    const names = () => scene.root.getObjectByName('walk-street')!.children.map((c) => Number(c.name.slice(4)));
    expect(names().length).toBeGreaterThanOrEqual(5);
    expect(names().length).toBeLessThanOrEqual(9);
    for (const i of names()) expect(Math.abs(bayX(i) - 101)).toBeLessThan(20);
    let before = new Set(names());
    for (let k = 0; k < 400; k++) {
      scene.update(walkView(100 + k * 0.065), 0.05, PHONE);
      const after = names();
      expect(after.filter((i) => !before.has(i)).length).toBeLessThanOrEqual(1);
      before = new Set(after);
    }
    expect(Math.max(...before)).toBeGreaterThan(125 / BAY + 1);
  });

  it('has nothing taller than 0.5 m in front of the lane unless it is at most 0.4 m wide', async () => {
    // Every 10 cm of the street that some triangle covers above that height.
    const covered = new Set<number>();
    const scan = () => {
      for (const mesh of meshesOf(scene.root.getObjectByName('walk-street')!)) {
        const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        const index = mesh.geometry.index!;
        for (let i = 0; i < index.count; i += 3) {
          const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i + k)).applyMatrix4(mesh.matrixWorld));
          if (!t.some((v) => v.z > 0.5) || !t.some((v) => v.y > 0.5)) continue;
          for (let x = Math.ceil(Math.min(...t.map((v) => v.x)) * 10); x <= Math.max(...t.map((v) => v.x)) * 10; x++) covered.add(x);
        }
      }
    };
    for (let x = 0; x <= 140; x += 12) {
      await show(walkView(x));
      scan();
    }
    await show(walkView(bayX(9), { door: 9, phase: 'light', phaseSeconds: 2 }));
    scan();
    expect([...covered].filter((x) => [1, 2, 3, 4, 5].every((d) => covered.has(x + d))).map((x) => x / 10)).toEqual([]);
  });

  it('never hides him behind what stands still', async () => {
    const ray = new THREE.Raycaster();
    for (let x = 0; x <= 80; x += 3.7) {
      await show(walkView(x));
      const eye = scene.camera.getWorldPosition(new THREE.Vector3());
      const street = meshesOf(scene.root.getObjectByName('walk-street')!).filter((m) => m.name.endsWith(':solid'));
      for (const y of [0.5, 1.0, 1.4]) {
        const head = new THREE.Vector3(x, y, 0);
        ray.set(eye, head.clone().sub(eye).normalize());
        ray.far = eye.distanceTo(head) - 0.2;
        expect(ray.intersectObjects(street, false), `at ${x}, ${y} m up`).toHaveLength(0);
      }
    }
  });

  const walker = () => scene.root.getObjectByName('walker')!;
  const suitcase = () => scene.root.getObjectByName('suitcase')!;

  it('trails the suitcase behind him with its wheels on the ground, and stands it up when he stops', async () => {
    for (const facing of [1, -1] as const) {
      await show(walkView(40, { facing }));
      expect((suitcase().position.x - 40) * facing).toBeLessThan(-0.35);
      expect(suitcase().position.y).toBeCloseTo(0, 2);
      const tilt = new THREE.Vector3(0, 1, 0).applyQuaternion(suitcase().quaternion);
      expect(tilt.x * facing).toBeGreaterThan(0.3);
    }
    for (let k = 0; k < 60; k++) scene.update(walkView(40, { speed: 0 }), 0.05, PHONE);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(suitcase().quaternion).y).toBeGreaterThan(0.98);
    expect(Math.abs(suitcase().position.x - 40)).toBeLessThan(0.6);
  });

  it('takes out the phone, goes in, and leaves a lit window', async () => {
    const at = (phase: WalkView['phase'], phaseSeconds: number) => walkView(bayX(9), { door: 9, phase, phaseSeconds, speed: 0 });
    const phone = () => scene.root.getObjectByName('phone')!;
    const lit = () => scene.root.getObjectByName('bay-9:window')!.visible;
    const leaf = () => scene.root.getObjectByName('bay-9:leaf')!;
    await show(at('street', 40));
    expect(phone().visible).toBe(false);
    await show(at('buzz', 2));
    expect(phone().visible).toBe(true);
    await show(at('enter', 1.4));
    expect(Math.abs(leaf().rotation.y)).toBeGreaterThan(1.2);
    expect(walker().position.z).toBeLessThan(-1);
    await show(at('enter', ENTER_SECONDS - 0.01));
    expect(walker().position.z).toBeLessThan(-3);
    expect(Math.abs(leaf().rotation.y)).toBeLessThan(0.05);
    await show(at('light', 0.5));
    expect(lit()).toBe(false);
    expect(scene.root.getObjectByName('walk-people')!.visible).toBe(false);
    await show(at('light', 2));
    expect(lit()).toBe(true);
    await show(at('done', 4));
    expect(lit()).toBe(true);
  });

  it('hangs a picture in the photo bays and a card in the credit bays', async () => {
    await show(walkView(bayX(4)));
    for (const i of [2, 4, 6]) expect(scene.root.getObjectByName(`bay-${i}:print`), `bay ${i}`).toBeDefined();
    for (const i of [3, 5]) expect(scene.root.getObjectByName(`bay-${i}:card`), `bay ${i}`).toBeDefined();
  });

  it('is there without its files', async () => {
    const bare = make(() => null);
    await show(walkView(30), bare);
    expect(meshesOf(bare.root).length).toBeGreaterThan(8);
    expect(bare.root.getObjectByName('suitcase')!.children.length).toBeGreaterThan(0);
    bare.dispose();
    human.sources = null;
    const nobody = make(() => null);
    await show(walkView(30), nobody);
    expect(nobody.root.getObjectByName('walker')!.children.length).toBeGreaterThan(0);
    nobody.dispose();
    human.sources = await loadHumanSources();
  });

  it('frees what it made', async () => {
    const one = make();
    one.build(files.assets);
    const made = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
    const freed = new Set<unknown>();
    const take = () => {
      for (const mesh of meshesOf(one.root)) {
        const materials = [mesh.material].flat();
        const maps = materials.map((m) => (m as THREE.MeshBasicMaterial).map).filter((m): m is THREE.Texture => !!m);
        for (const thing of [mesh.geometry, ...materials, ...maps]) {
          if (thing.userData.shared || made.has(thing)) continue;
          made.add(thing);
          thing.addEventListener('dispose' as never, () => freed.add(thing));
        }
      }
    };
    for (const view of [walkView(20), walkView(bayX(9), { door: 9, phase: 'light', phaseSeconds: 2 })]) {
      await show(view, one);
      take();
    }
    expect(made.size).toBeGreaterThan(30);
    one.dispose();
    expect([...made].filter((thing) => !freed.has(thing)).map((thing) => `${thing.constructor.name} ${thing.name}`)).toEqual([]);
    expect(one.root.children).toHaveLength(0);
  });
});
