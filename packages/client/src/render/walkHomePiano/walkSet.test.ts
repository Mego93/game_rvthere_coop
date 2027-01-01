import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ModelKey } from '../modelManifest';
import { loadManifestModel } from '../modelTestHelper';
import { createLaneCamera } from '../trolley/laneCamera';
import { WALK_PIANO_FILE, type WalkAssets } from './walkAssets';
import { SIGN_WORDS } from './walkPaint';
import type { Unit } from './walkBatch';
import { kindAt } from './walkKinds';
import { DOOR_ZONE, STRETCH, createWalkSet, ink, wrap, type CreditPanel, type WalkSet, type WalkSetOptions, type WalkSetPictures, type WalkSetView } from './walkSet';

const PHONE = 19.5 / 9;
const MODELS: readonly ModelKey[] = ['airport.planterUrn', 'airport.bin', 'airport.bench', 'prop.scooter'];
const photo = new THREE.Texture();
let assets: WalkAssets;
const own = new Map<ModelKey, THREE.Object3D>();

// A canvas that takes every call and draws nothing.
function canvas() {
  const state: Record<string, unknown> = {};
  const nothing = () => ({ width: 10, addColorStop: () => {} });
  const context = new Proxy(state, { get: (s, key) => (key in s ? s[key as string] : nothing) });
  return { width: 0, height: 0, style: {}, getContext: () => context, addEventListener: () => {} };
}

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: canvas });
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const bytes = readFileSync(join(import.meta.dirname, '../../../public/models', WALK_PIANO_FILE));
  const piano = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  assets = { piano, textures: {} };
  for (const key of MODELS) own.set(key, await loadManifestModel(key));
}, 60_000);
afterAll(() => vi.unstubAllGlobals());

const panel = (slot: number): CreditPanel => ({ title: `Panel ${slot}`, lines: ['one', 'two', 'three', 'four', 'five', 'six'].map((text) => ({ text })) });
const pictures = (aspect = 1.5): WalkSetPictures & { asked: number[][] } => {
  const asked: number[][] = [];
  return { asked, want: (slots) => void asked.push([...slots]), at: () => ({ texture: photo, aspect }) };
};
const make = (extra: Partial<WalkSetOptions> = {}): WalkSet =>
  createWalkSet({ lite: true, piano: true, assets, game: (key) => own.get(key)?.clone() ?? null, pictures: pictures(), creditAt: panel, ...extra });
const view = (x: number, extra: Partial<WalkSetView> = {}): WalkSetView => ({ x, origin: -9 * STRETCH, doorX: null, lamp: 0, door: 0, window: 0, dawn: 0.5, ...extra });

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  for (const mesh of meshesOf(root)) {
    if (mesh.frustumCulled && !frustum.intersectsObject(mesh)) continue;
    // A see-through mesh seen from both sides is drawn twice unless told otherwise.
    const material = mesh.material as THREE.Material;
    draws += material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass ? 2 : 1;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
  }
  return { draws, triangles };
}

type Triangle = THREE.Vector3[] & { name: string };
function* trianglesOf(root: THREE.Object3D): Generator<Triangle> {
  for (const mesh of meshesOf(root)) {
    // Light and shadow laid on things, the sky and glass are no shapes.
    if (mesh.name === 'soft' || mesh.name === 'sky' || mesh.name === 'glass') continue;
    const at = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const points = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld));
    const index = mesh.geometry.index;
    for (let i = 0; i < (index?.count ?? points.length); i += 3) yield Object.assign([0, 1, 2].map((k) => points[index ? index.getX(i + k) : i + k]!), { name: mesh.name });
  }
}
// The part of a triangle where every one of these is above 0.
function clipped(triangle: THREE.Vector3[], ...sides: ((v: THREE.Vector3) => number)[]): THREE.Vector3[] {
  let shape = triangle;
  for (const side of sides) {
    const next: THREE.Vector3[] = [];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      const [from, to] = [side(a), side(b)];
      if (from > 0) next.push(a);
      if (from > 0 !== to > 0) next.push(a.clone().lerp(b, from / (from - to)));
    });
    shape = next;
    if (shape.length < 3) return [];
  }
  return shape;
}

// Every stretch kind twice over, the metro and the home, one picture after another.
function* street(set: WalkSet, doorX: number | null): Generator<number> {
  for (let x = -6; x <= 22 * STRETCH; x += 4) {
    set.update(view(x, { doorX, lamp: 1, door: 1, window: 1 }), 0.05);
    yield x;
  }
}

describe('the street', () => {
  it('takes at most 60 draw calls and 200,000 triangles on a phone, anywhere, with the piano and the home', () => {
    const set = make();
    const camera = createLaneCamera();
    let most = { draws: 0, triangles: 0 };
    for (const doorX of [null, 16, 130]) {
      for (const x of street(set, doorX)) {
        camera.snap({ x: x + 9 * STRETCH, floor: 0, facing: 0 }, PHONE);
        const c = cost(set.root, camera.camera);
        most = { draws: Math.max(most.draws, c.draws), triangles: Math.max(most.triangles, c.triangles) };
      }
    }
    console.info('most', most);
    expect(most.draws).toBeLessThanOrEqual(60);
    expect(most.draws).toBeGreaterThan(10);
    expect(most.triangles).toBeLessThanOrEqual(200_000);
    set.dispose();
  }, 60_000);

  it('has nothing in front of the lane taller than 0.5 m and wider than 0.4 m, and nothing in the lane', () => {
    const set = make();
    const front = new Set<number>();
    const lane = new Set<string>();
    let seen = 0;
    for (const doorX of [null, 40]) {
      for (let x = 0; x <= 11 * STRETCH; x += 2 * STRETCH) {
        set.update(view(x, { doorX, door: 1 }), 0.05);
        for (const t of trianglesOf(set.root)) {
          seen++;
          const high = clipped(t, (v) => v.z - 0.35, (v) => v.y - 0.5);
          if (high.length > 0) for (let i = Math.ceil(Math.min(...high.map((v) => v.x)) * 20); i <= Math.max(...high.map((v) => v.x)) * 20; i++) front.add(i);
          const inside = clipped(t, (v) => 0.35 - v.z, (v) => v.z + 0.35, (v) => v.y - 0.02, (v) => 2 - v.y);
          if (inside.length > 0) lane.add(`${t.name} ${(inside[0]!.x - 9 * STRETCH).toFixed(1)}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(10_000);
    expect([...front].filter((i) => [1, 2, 3, 4, 5, 6, 7, 8].every((d) => front.has(i + d))).map((i) => i / 20)).toEqual([]);
    expect([...lane].slice(0, 5)).toEqual([]);
    set.dispose();
  }, 60_000);

  it('keeps every piece of furniture whole in front of the home, or takes all of it from before the door', () => {
    const set = make();
    const units = () => new Map(set.root.children.filter((c) => c.name.startsWith('stretch-')).map((c) => [Number(c.name.split('-')[1]!.split(':')[0]), { kept: c.userData.units as Unit[], group: c }]));
    set.update(view(5 * STRETCH), 0.05);
    const whole = new Map<number, Unit[]>();
    for (let i = 0; i < 12; i++) {
      set.update(view((i + 0.5) * STRETCH), 0.05);
      whole.set(i, units().get(i)!.kept);
    }
    let taken = 0;
    let stayed = 0;
    for (let doorX = 14; doorX < 11 * STRETCH; doorX += 0.7) {
      set.update(view(doorX, { doorX, lamp: 1 }), 0.05);
      for (const [i, { kept, group }] of units()) {
        if (!whole.has(i)) continue;
        const [from, to] = [doorX - i * STRETCH - DOOR_ZONE, doorX - i * STRETCH + DOOR_ZONE];
        for (const u of kept) {
          expect(whole.get(i)!, `${u.name} at door ${doorX.toFixed(1)}`).toContainEqual(u);
          expect(u.x1 <= from || u.x0 >= to, `${u.name} before the door at ${doorX.toFixed(1)}`).toBe(true);
          // Clear of the house's front, its sills and shutters.
          if (u.name !== 'arcade') expect(u.z0, u.name).toBeGreaterThan(-2.45);
          if (u.x1 > from - 1.1 && u.x0 < to + 1.1) stayed++;
        }
        const clear = (u: Unit) => u.name !== 'arcade' && (u.x1 <= from || u.x0 >= to);
        for (const u of whole.get(i)!.filter(clear)) expect(kept, `${u.name} lost at ${doorX.toFixed(1)}`).toContainEqual(u);
        taken += whole.get(i)!.length - kept.length;
        const holder = kindAt(i, true).holder;
        if (holder && holder !== 'window') expect(group.getObjectByName('picture') !== undefined).toBe(kept.some((u) => u.name === 'holder'));
      }
    }
    expect(taken).toBeGreaterThan(20);
    expect(stayed).toBeGreaterThan(20);
    set.dispose();
  }, 60_000);

  it('draws the same picture when its origin moves by whole stretches', () => {
    const set = make();
    const picture = (origin: number) => {
      set.update(view(50, { origin, doorX: 60, lamp: 1 }), 0.05);
      return meshesOf(set.root)
        .filter((m) => m.name !== 'sky')
        .map((m) => {
          const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
          return `${m.name} ${(p.x + origin).toFixed(3)} ${p.y.toFixed(3)} ${p.z.toFixed(3)} ${m.geometry.getAttribute('position').count}`;
        })
        .sort();
    };
    const first = picture(-9 * STRETCH);
    expect(picture(-2 * STRETCH)).toEqual(first);
    set.dispose();
  });

  it('is there without its files and without its models', () => {
    const set = createWalkSet({ lite: true, piano: true, assets: null, game: null, pictures: pictures(), creditAt: panel });
    set.update(view(14), 0.05);
    expect(meshesOf(set.root).length).toBeGreaterThan(10);
    set.dispose();
  });

  it('has the piano in Huu\'s street only, and his seat on the stool', () => {
    const named = (piano: boolean) => {
      const set = make({ piano });
      set.update(view(14), 0.05);
      const found = meshesOf(set.root).some((m) => m.parent!.name === 'stretch-1:arcade');
      expect(set.pianoSeat.x).toBeCloseTo(14.23, 2);
      set.dispose();
      return found;
    };
    expect(named(true)).toBe(true);
    expect(named(false)).toBe(false);
  });
});

describe('the pictures', () => {
  it('asks for those in view and two ahead, and hangs each whole, keeping its shape', () => {
    for (const aspect of [0.6, 1, 1.9]) {
      const given = pictures(aspect);
      const set = make({ pictures: given });
      set.update(view(3 * STRETCH), 0.05);
      expect(given.asked.at(-1)).toEqual([1, 2, 3, 4, 5, 6]);
      const hung = meshesOf(set.root).filter((m) => m.name === 'picture');
      expect(hung.length).toBeGreaterThan(2);
      for (const mesh of hung) {
        expect((mesh.material as THREE.MeshBasicMaterial).map).toBe(photo);
        expect(mesh.scale.x / mesh.scale.y).toBeCloseTo(aspect, 3);
        expect(mesh.scale.y).toBeGreaterThan(0.6);
        const p = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
        expect(p.y - mesh.scale.y / 2).toBeGreaterThan(0.5);
        expect(p.y + mesh.scale.y / 2).toBeLessThan(3);
      }
      set.dispose();
    }
  });

  it('shows the mount alone until a photo has come', () => {
    const set = make({ pictures: { want: () => {}, at: () => null } });
    set.update(view(20), 0.05);
    expect(meshesOf(set.root).filter((m) => m.name === 'picture')).toEqual([]);
    set.dispose();
  });
});

describe('the lettering', () => {
  it('darkens a name and keeps its hue', () => {
    for (const colour of ['#ffd23f', '#ff6fb5', '#3fa7ff']) {
      const before = { h: 0, s: 0, l: 0 };
      const after = { h: 0, s: 0, l: 0 };
      new THREE.Color(colour).getHSL(before, THREE.SRGBColorSpace);
      new THREE.Color(ink(colour)).getHSL(after, THREE.SRGBColorSpace);
      expect(after.l).toBeLessThanOrEqual(0.36);
      expect(Math.abs(after.h - before.h)).toBeLessThan(0.02);
    }
  });

  it('breaks a long line in two and leaves a short one', () => {
    const c = { measureText: (text: string) => ({ width: text.length }) as TextMetrics };
    expect(wrap(c, 'Alexander', 20)).toEqual(['Alexander']);
    expect(wrap(c, 'the friends, for the friends', 20)).toEqual(['the friends,', 'for the friends']);
  });
});

describe('what it frees and what it shows', () => {
  const watch = (root: THREE.Object3D, freed: Set<unknown>, made: Set<unknown>) => {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshBasicMaterial;
      for (const thing of [mesh.geometry, material, material.map]) {
        if (!thing || thing === photo || thing.userData.shared || made.has(thing)) continue;
        made.add(thing);
        const d = thing as THREE.EventDispatcher<{ dispose: object }>;
        d.addEventListener('dispose', () => freed.add(thing));
      }
    });
  };

  it('frees the lettering of a panel that is left behind', () => {
    const set = make();
    set.update(view(2 * STRETCH), 0.05);
    const near = meshesOf(set.root).filter((m) => m.name === 'credits').map((m) => (m.material as THREE.MeshBasicMaterial).map!);
    expect(near.length).toBeGreaterThan(1);
    const freed: unknown[] = [];
    for (const map of near) map.addEventListener('dispose', () => freed.push(map));
    set.update(view(12 * STRETCH), 0.05);
    expect(freed).toHaveLength(near.length);
    set.dispose();
  });

  it('frees every geometry, material and texture of its own', () => {
    const set = make({ assets: { piano: assets.piano, textures: {} } });
    const freed = new Set<unknown>();
    const made = new Set<unknown>();
    // The file's own pictures of the piano stay with the file.
    assets.piano!.traverse((o) => {
      const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
      if (map) map.userData.shared = true;
    });
    for (const key of MODELS) own.get(key)!.traverse((o) => {
      const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
      if (map) map.userData.shared = true;
    });
    for (const doorX of [null, 40, 90, null]) {
      for (const x of [0, 40, 90]) {
        set.update(view(x, { doorX, lamp: 1, window: 1 }), 0.05);
        watch(set.root, freed, made);
      }
    }
    expect(made.size).toBeGreaterThan(60);
    set.dispose();
    expect(made.size - freed.size).toBe(0);
    expect(set.root.children).toHaveLength(0);
  });

  it('puts the home only where there is a door, with its own lamp, door and window', () => {
    const set = make();
    set.update(view(100), 0.05);
    expect(set.root.getObjectByName('home')).toBeUndefined();
    set.update(view(100, { doorX: 104, lamp: 1, door: 1, window: 1 }), 0.05);
    expect(set.root.getObjectByName('home')!.position.x).toBeCloseTo(104 + 9 * STRETCH, 3);
    expect(Math.abs(set.root.getObjectByName('home-door--1')!.parent!.rotation.y)).toBeGreaterThan(1);
    expect(set.homeDoor.z).toBeLessThan(-2);
    set.dispose();
  });

  it('writes only general words on its signs, and no brand', () => {
    const banned = /chanel|dior|gucci|louis|vuitton|rolex|coca|pepsi|samsung|apple|google|visa|air france|ryanair|easyjet|samsonite|rimowa|instagram|starbucks|ratp|vespa|yamaha|steinway/i;
    expect(SIGN_WORDS.filter((word) => banned.test(word))).toEqual([]);
  });
});
