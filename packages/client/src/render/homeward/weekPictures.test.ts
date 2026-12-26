import { CHARACTER_IDS, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PictureId, WeekPicture } from '../../../../shared/src/story/homeward/types';
import type { HumanSources } from '../models';
import { MODEL_MANIFEST, type ModelKey } from '../modelManifest';
import { loadHumanSources, loadManifestModel } from '../modelTestHelper';
import { buildSet, createWeekPictures, WEEK_PICTURE_ASPECT, WEEK_SET_MODELS } from './weekPictures';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const PICTURES: PictureId[] = ['golf', 'coffee', 'buggy', 'tailor', 'souk', 'dinner', 'casino', 'massage', 'yell', 'faint', 'carReturn', 'lounge', 'boarding', 'road', 'villa', 'medina', 'palms', 'mountains', 'sunset'];
const models = new Map<ModelKey, THREE.Group>();
const model = (key: ModelKey) => models.get(key)?.clone() ?? null;

const picture = (id: PictureId, friends: CharacterId[]): WeekPicture => ({ id, picture: id, day: null, friends, caption: '', general: false });

beforeAll(async () => {
  human.sources = await loadHumanSources();
  await Promise.all(WEEK_SET_MODELS.map(async (key) => models.set(key, await loadManifestModel(key, true))));
}, 60_000);

function cost(scene: THREE.Scene) {
  let draws = 0;
  let triangles = 0;
  scene.traverseVisible((node) => {
    const mesh = node as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    draws += 1;
    const g = mesh.geometry;
    triangles += ((g.index?.count ?? g.attributes.position!.count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return { draws, triangles };
}

// Each head in the middle of a window of its own, with air over it.
function headsInWindows(scene: THREE.Scene, camera: THREE.PerspectiveCamera, friends: readonly CharacterId[]) {
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const windows: number[] = [];
  for (const id of friends) {
    const found = scene.getObjectsByProperty('name', `friend-${id}`);
    expect(found, `${id} once`).toHaveLength(1);
    const bone = found[0]!.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
    const head = bone.clone().project(camera);
    const along = ((head.x + 1) / 2) * 6;
    windows.push(Math.floor(along));
    expect(Math.abs(along - Math.floor(along) - 0.5), `${id} off the middle of window ${Math.floor(along)}`).toBeLessThan(0.3);
    // The crown is about 0.2 m over the bone.
    const crown = bone.add(new THREE.Vector3(0, 0.2, 0)).project(camera);
    expect(crown.y, `${id} crown`).toBeLessThan(0.93);
    expect(head.y, `${id} chin`).toBeGreaterThan(-0.75);
    expect(head.z).toBeLessThan(1);
  }
  expect(new Set(windows).size, `windows ${windows.join()}`).toBe(friends.length);
  return windows;
}

function fakeRenderer() {
  const state = { target: null as unknown, clear: new THREE.Color(0x123456), alpha: 0.5, renders: 0 };
  const renderer = {
    toneMapping: THREE.ACESFilmicToneMapping,
    autoClear: false,
    info: { autoReset: false, render: { calls: 7, triangles: 8, points: 0, lines: 0, frame: 3 } },
    getRenderTarget: () => state.target,
    setRenderTarget: (t: unknown) => void (state.target = t),
    getClearColor: (c: THREE.Color) => c.copy(state.clear),
    getClearAlpha: () => state.alpha,
    setClearColor: (c: THREE.ColorRepresentation, a = 1) => {
      state.clear.set(c);
      state.alpha = a;
    },
    clear: () => {},
    render: () => {
      state.renders += 1;
      renderer.info.render.calls += 20;
      renderer.info.render.triangles += 1000;
    },
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, raw: renderer, state };
}

describe('week sets', () => {
  it('lists only manifest keys', () => {
    for (const key of WEEK_SET_MODELS) expect(MODEL_MANIFEST).toHaveProperty([key]);
  });

  describe.each(PICTURES)('%s', (id) => {
    it.each([1, 2, 3, 4, 5, 6])('builds with %i friends, each in a window, within the phone budget', (count) => {
      for (const lite of [true, false]) {
        const friends = CHARACTER_IDS.slice(0, count) as CharacterId[];
        const set = buildSet(picture(id, friends), { lite, model });
        const { draws, triangles } = cost(set.scene);
        if (lite) console.log(`week ${id} ${count}: ${draws} draws ${Math.round(triangles)} triangles`);
        expect(draws).toBeLessThanOrEqual(30);
        expect(triangles).toBeLessThanOrEqual(150_000);
        expect(set.camera.aspect).toBe(WEEK_PICTURE_ASPECT);
        const windows = headsInWindows(set.scene, set.camera, friends);
        // Alone or in pairs they have the middle of the row, but where a set also seats Luiz.
        if (count === 1) expect([2, 3], `${id}`).toContain(windows[0]);
        set.dispose();
      }
    });

    it('builds without models and without friends', () => {
      const set = buildSet(picture(id, []), { lite: true, model: () => null });
      expect(cost(set.scene).draws).toBeGreaterThan(0);
      set.dispose();
    });
  });

  it('frees all it made', () => {
    for (const id of PICTURES) {
      const set = buildSet(picture(id, ['huu', 'luiz']), { lite: true, model });
      const owned = new Set<THREE.BufferGeometry | THREE.Material>();
      set.scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.geometry.userData.shared !== true) owned.add(mesh.geometry);
        for (const m of [mesh.material].flat()) if (m.userData.shared !== true) owned.add(m);
      });
      let freed = 0;
      for (const thing of owned) (thing as THREE.BufferGeometry).addEventListener('dispose', () => (freed += 1));
      set.dispose();
      expect(freed, id).toBe(owned.size);
      expect(set.scene.children).toHaveLength(0);
    }
  });
});

describe('createWeekPictures', () => {
  const week = [picture('golf', ['huu']), picture('road', []), picture('sunset', ['luiz'])];

  it('draws at most one picture a step, and gives its texture only then', () => {
    const { renderer, raw, state } = fakeRenderer();
    const pictures = createWeekPictures({ lite: true, model });
    pictures.prepare(week);
    expect(pictures.texture(0)).toBeNull();
    for (let i = 0; i < week.length; i++) {
      expect(pictures.step(renderer)).toBe(i < week.length - 1);
      expect(state.renders).toBe(i + 1);
      expect(pictures.texture(i)).toBeInstanceOf(THREE.Texture);
      if (i + 1 < week.length) expect(pictures.texture(i + 1)).toBeNull();
    }
    expect(pictures.step(renderer)).toBe(false);
    expect(state.renders).toBe(3);
    expect(pictures.texture(9)).toBeNull();
    expect(state.target).toBeNull();
    expect(state.alpha).toBe(0.5);
    expect(state.clear.getHex()).toBe(0x123456);
    expect(raw.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(raw.autoClear).toBe(false);
    expect(raw.info.autoReset).toBe(false);
    expect(raw.info.render.calls).toBe(7);
    expect(raw.info.render.triangles).toBe(8);
    pictures.dispose();
    expect(pictures.texture(0)).toBeNull();
  });

  it('draws the six windows\' strip, smaller on phones', () => {
    for (const [lite, width] of [[true, 1152], [false, 1920]] as const) {
      const { renderer } = fakeRenderer();
      const pictures = createWeekPictures({ lite, model });
      pictures.prepare([week[0]!]);
      pictures.step(renderer);
      const image = pictures.texture(0)!.image as { width: number; height: number };
      expect([image.width, image.height]).toEqual([width, width / 6]);
      expect(pictures.texture(0)!.colorSpace).toBe(THREE.SRGBColorSpace);
      pictures.dispose();
    }
  });

  it('frees the old targets when prepared again and on dispose', () => {
    const freed = vi.spyOn(THREE.WebGLRenderTarget.prototype, 'dispose');
    const { renderer } = fakeRenderer();
    const pictures = createWeekPictures({ lite: true, model });
    pictures.prepare(week);
    pictures.step(renderer);
    pictures.prepare(week);
    expect(freed).toHaveBeenCalledTimes(1);
    expect(pictures.texture(0)).toBeNull();
    pictures.step(renderer);
    pictures.dispose();
    expect(freed).toHaveBeenCalledTimes(2);
    freed.mockRestore();
  });
});

describe('after dispose', () => {
  it('draws and keeps nothing, however late it is asked', () => {
    const { renderer, state } = fakeRenderer();
    const pictures = createWeekPictures({ lite: true, model });
    pictures.prepare([picture('golf', ['huu'])]);
    pictures.dispose();
    pictures.prepare([picture('golf', ['huu'])]);
    expect(pictures.step(renderer)).toBe(false);
    expect(state.renders).toBe(0);
    expect(pictures.texture(0)).toBeNull();
  });
});
