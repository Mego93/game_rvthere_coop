import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HumanSources } from '../models';
import { setLiteHumans } from '../humanRig';
import { loadHumanSources } from '../modelTestHelper';
import { LANE_GAME_MODELS, LANE_MODEL_NAMES } from './laneAssets';
import { figure, frame, readLaneAssets } from './laneFixture';
import { createLaneScene, figureOf, type LaneScene } from './laneScene';
import { LANE_SIGNS } from './laneSigns';
import { LANE_BOTTLES, LANE_END, LANE_OBSTACLES, LANE_PLATFORMS, LANE_TOILETS, floorAt } from './shared';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));
// Names over the heads are drawn on a canvas, which Node has not; they still count as a draw call each.
vi.mock('../playerMesh', async (original) => {
  const real = await original<typeof import('../playerMesh')>();
  return { ...real, createPlayerMesh: (...args: Parameters<typeof real.createPlayerMesh>) => real.createPlayerMesh(...args) };
});

const ALL: CharacterId[] = ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz'];
const PHONE = 19.5 / 9;
let files: Awaited<ReturnType<typeof readLaneAssets>>;
let scene: LaneScene;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null, addEventListener: () => {} }) });
  human.sources = await loadHumanSources();
  files = await readLaneAssets();
  setLiteHumans(true);
  scene = createLaneScene({ lite: true, me: 'huu', game: files.game });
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
    if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) out.push(o as THREE.Mesh);
  });
  return out;
};
// What the renderer would draw from here: draw calls and triangles.
function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  for (const mesh of meshesOf(root)) {
    if (mesh.frustumCulled && !(mesh as unknown as THREE.Sprite).isSprite && !frustum.intersectsObject(mesh)) continue;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    if (count === 0) continue;
    draws += 1;
    const range = mesh.geometry.drawRange.count;
    triangles += (Math.min(range, mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * count;
  }
  return { draws, triangles };
}
const vertices = function* (mesh: THREE.Mesh): Generator<THREE.Vector3> {
  const at = mesh.geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) yield new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld);
};
const SOFT = /:(blob|glass|sunpatch)$/;
const setOf = (root: THREE.Object3D) => meshesOf(root.getObjectByName('lane-set')!).filter((m) => !SOFT.test(m.name));

type Triangle = THREE.Vector3[] & { name: string };
function* trianglesOf(root: THREE.Object3D): Generator<Triangle> {
  for (const mesh of setOf(root)) {
    const points = [...vertices(mesh)];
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

describe('what stands still', () => {
  it('has nothing taller than 0.5 m in front of the lane unless it is at most 0.4 m wide', () => {
    // Every 10 cm of the lane that some triangle covers above that height.
    const covered = new Set<number>();
    for (const t of trianglesOf(scene.root)) {
      const high = clipped(t, (v) => v.z - 0.5, (v) => v.y - floorAt(Math.max(0, Math.min(LANE_END, v.x))) - 0.5);
      if (high.length === 0) continue;
      const [from, to] = [Math.max(0, Math.min(...high.map((v) => v.x))), Math.min(LANE_END, Math.max(...high.map((v) => v.x)))];
      for (let x = Math.ceil(from * 10); x <= to * 10; x++) covered.add(x);
    }
    const wide = [...covered].filter((x) => [1, 2, 3, 4, 5].every((d) => covered.has(x + d)));
    expect(wide.map((x) => x / 10)).toEqual([]);
  });

  it('draws nothing on the lane that the rules do not stop a friend at', () => {
    const wrong = new Set<string>();
    const rise = (v: THREE.Vector3) => v.y - floorAt(v.x);
    for (const t of trianglesOf(scene.root)) {
      const inside = clipped(t, (v) => 0.4 - v.z, (v) => v.z + 0.4, (v) => v.x - 0.4, (v) => LANE_END - 0.4 - v.x, (v) => rise(v) - 0.12, (v) => 1.6 - rise(v));
      if (inside.length > 0) wrong.add(`${t.name} ${inside[0]!.x.toFixed(1)}`);
    }
    expect([...wrong].slice(0, 5)).toEqual([]);
  });

  it('draws a top to stand on where each higher way is, behind the lane', () => {
    const tops = LANE_PLATFORMS.map((p) => ({ p, found: false }));
    for (const mesh of setOf(scene.root)) for (const v of vertices(mesh)) for (const t of tops) if (!t.found && v.x > t.p.x0 - 0.15 && v.x < t.p.x1 + 0.15 && v.z < -0.5 && v.z > -2 && Math.abs(v.y - t.p.top) < 0.04) t.found = true;
    expect(tops.filter((t) => !t.found).map((t) => t.p)).toEqual([]);
  });

  it('is there without its files', () => {
    const bare = createLaneScene({ lite: true, me: 'huu' });
    expect(setOf(bare.root).length).toBeGreaterThan(10);
    bare.dispose();
  });
});

describe('what moves', () => {
  it('lies on the side it fell to', () => {
    const lean = (tilt: number) => {
      scene.update(frame(30, ALL, { tilt, tipped: true }), 0.05, PHONE);
      scene.snap();
      scene.update(frame(30, ALL, { tilt, tipped: true }), 0.05, PHONE);
      return new THREE.Euler().setFromQuaternion(scene.root.getObjectByName('trolley')!.getWorldQuaternion(new THREE.Quaternion())).z;
    };
    expect(lean(1) * lean(-1)).toBeLessThan(0);
  });

  const named = (name: string) => {
    const found = scene.root.getObjectByName(name);
    if (!found) throw new Error(`${name} is not drawn`);
    scene.root.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(found);
  };
  const settle = (f: ReturnType<typeof frame>, seconds = 3) => {
    scene.snap();
    for (let t = 0; t < seconds; t += 0.05) scene.update(f, 0.05, PHONE);
  };

  it('stands a closed obstacle where it stops a friend, and clears it off the lane when open', () => {
    for (const o of LANE_OBSTACLES.filter((o) => o.kind === 'tower' || o.kind === 'shutter')) {
      settle(frame(o.x0 - 4, ALL));
      const closed = named(o.id);
      expect(Math.abs(closed.min.x - o.x0), o.id).toBeLessThan(0.2);
      expect(Math.abs(closed.max.x - o.x1), o.id).toBeLessThan(0.2);
      const low = Math.min(...o.solids.map((s) => s.y0));
      expect(Math.abs(closed.min.y - low), o.id).toBeLessThan(0.1);
      settle(frame(o.x0 - 4, ALL, { open: [o.id] }));
      const open = named(o.id);
      expect(open.min.y > 3 || open.max.z < -0.9, o.id).toBe(true);
    }
  });

  it('lays the open ramp from the lounge to the floor below, along its whole length', () => {
    settle(frame(34, ALL, { open: ['ramp'] }));
    const ramp = scene.root.getObjectByName('ramp') as THREE.InstancedMesh;
    const at = new THREE.Matrix4();
    const tops = new Map<number, number>();
    const position = ramp.geometry.getAttribute('position');
    for (let i = 0; i < ramp.count; i++) {
      ramp.getMatrixAt(i, at);
      for (let v = 0; v < position.count; v++) {
        const p = new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, v).applyMatrix4(at);
        const half = Math.round(p.x * 2) / 2;
        tops.set(half, Math.max(tops.get(half) ?? -9, p.y - floorAt(p.x)));
      }
    }
    for (let x = 36; x <= 44; x += 0.5) expect(Math.abs(tops.get(x) ?? 9), `at ${x}`).toBeLessThan(0.15);
  });

  it('draws each rolling suitcase whole', () => {
    const box = new THREE.Box3().setFromBufferAttribute((scene.root.getObjectByName('cases') as THREE.InstancedMesh).geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(box.max.x).toBeGreaterThan(0.17);
    expect(box.min.x).toBeLessThan(-0.17);
    expect(box.max.y).toBeCloseTo(0.75, 1);
  });

  it('rolls the suitcases where the run has them and takes away the opened ones', () => {
    settle(frame(255, ALL, { cases: { 'case-1': 259, 'case-2': 266, 'case-3': 272, 'case-4': 279 }, open: ['case-3'] }));
    const cases = scene.root.getObjectByName('cases') as THREE.InstancedMesh;
    const at = new THREE.Matrix4();
    const xs = [0, 1, 2, 3].map((i) => {
      cases.getMatrixAt(i, at);
      const p = new THREE.Vector3().setFromMatrixPosition(at);
      return { x: p.x, z: p.z };
    });
    expect(xs[0]!.x).toBeCloseTo(259, 1);
    expect(xs[1]!.x).toBeCloseTo(266, 1);
    expect(xs[2]!.z).toBeLessThan(-0.9);
  });

  it('leans the trolley with Luiz, lays it over when it tips and leaves his seat empty while he is inside', () => {
    settle(frame(30, ALL, { tilt: 0.8 }));
    const trolley = scene.root.getObjectByName('trolley')!;
    const lean = trolley.rotation.z;
    settle(frame(30, ALL, { tilt: -0.8 }));
    expect(Math.sign(trolley.rotation.z)).toBe(-Math.sign(lean));
    settle(frame(30, ALL, { tilt: 1, tipped: true }));
    expect(Math.abs(trolley.rotation.z)).toBeGreaterThan(1);
    const shown = () => scene.root.getObjectByName('luiz')!.visible;
    expect(shown()).toBe(true);
    settle(frame(22, ALL, { inside: true, toilet: 'toilet-1' }));
    expect(shown()).toBe(false);
  });

  it('turns Luiz green by his stomach', () => {
    const face = (nausea: number) => {
      settle(frame(30, ALL, { nausea }), 0.2);
      return scene.root.getObjectByName('luiz')!.userData.face as number;
    };
    expect(face(10)).toBe(0);
    expect(face(55)).toBeGreaterThan(face(10));
    expect(face(95)).toBeGreaterThan(face(55));
  });

  it('draws a friend on a higher way as deep as it is, and the bottles still hanging', () => {
    settle({ ...frame(12, ['huu', 'luiz']), figures: [figure('huu', 14, { y: 3, deep: true })] });
    expect(scene.root.getObjectByName('friend-huu')!.position.z).toBeLessThan(-0.6);
    const bottles = scene.root.getObjectByName('bottles') as THREE.InstancedMesh;
    expect(bottles.count).toBe(LANE_BOTTLES.length);
    settle(frame(12, ALL, { bottles: ['lounge-low'], carrying: { nandan: 'lounge-high' } }));
    expect(bottles.count).toBe(1);
    expect((scene.root.getObjectByName('carried') as THREE.InstancedMesh).count).toBe(1);
  });

  it('reads a friend of the lane\'s world', () => {
    const f = figureOf({ id: 'huu', x: 3, y: 2, z: 0, yaw: 1, vy: 0, grounded: true, crouched: true, slideTicks: 4, platform: LANE_PLATFORMS[0]! } as never);
    expect(f).toEqual({ id: 'huu', x: 3, y: 2, yaw: 1, vy: 0, grounded: true, stance: 'slide', deep: true });
  });

  it('drops a friend who left', () => {
    settle(frame(30, ALL));
    expect(scene.root.getObjectByName('friend-nandan')).toBeDefined();
    settle(frame(30, ['huu', 'luiz']));
    expect(scene.root.getObjectByName('friend-nandan')).toBeUndefined();
  });
});

describe('the budget and the rights', () => {
  it('seats passengers who clap in the cabin for two more calls at most, only while asked', () => {
    const door = frame(294, ALL, { done: true, left: -30 });
    scene.snap();
    scene.update(door, 0.1, PHONE);
    const without = cost(scene.root, scene.camera.camera);
    scene.update({ ...door, applause: 5 }, 0.1, PHONE);
    const withThem = cost(scene.root, scene.camera.camera);
    expect(withThem.draws - without.draws).toBeGreaterThan(0);
    expect(withThem.draws - without.draws).toBeLessThanOrEqual(2);
    expect(withThem.triangles).toBeLessThan(450_000);
    scene.update(door, 0.1, PHONE);
    expect(cost(scene.root, scene.camera.camera).draws).toBe(without.draws);
  });

  it('takes at most 110 draw calls and 450,000 triangles on a phone, anywhere, with everybody in the picture', () => {
    const over: string[] = [];
    let most = { draws: 0, triangles: 0 };
    for (let x = 4; x <= 294; x += 5) {
      const staff = x > 200 ? 'late' : 'none';
      const f = frame(x, ALL, { staff, nausea: 80, toilet: LANE_TOILETS[1]!.id });
      scene.snap();
      scene.update(f, 0.05, PHONE);
      scene.update(f, 0.05, PHONE);
      const c = cost(scene.root, scene.camera.camera);
      most = { draws: Math.max(most.draws, c.draws), triangles: Math.max(most.triangles, c.triangles) };
      if (c.draws > 110 || c.triangles > 450_000) over.push(`${x} m: ${c.draws} draws, ${Math.round(c.triangles)} triangles`);
    }
    expect(over).toEqual([]);
    expect(most.draws).toBeGreaterThan(20);
  });

  it('writes no brand name on a sign', () => {
    const banned = /chanel|dior|gucci|louis|vuitton|rolex|toblerone|coca|pepsi|samsung|apple|google|visa|mastercard|amex|american express|air france|royal air|ryanair|easyjet|transavia|samsonite|rimowa|sixt|hertz|avis|europcar|instagram|starbucks/i;
    const texts = LANE_SIGNS.flatMap((s) => [s.fr, s.en ?? '', s.ar ?? '']);
    expect(texts.length).toBeGreaterThan(10);
    expect(texts.filter((t) => banned.test(t))).toEqual([]);
  });

  it('uses only models whose maker is credited or that are the project\'s own', () => {
    const credits = readFileSync(join(import.meta.dirname, '../../../public/CREDITS.md'), 'utf8');
    for (const name of LANE_MODEL_NAMES) expect(credits.includes(`terminal/${name}.glb`) || /other models of the folder are the project's own/.test(credits), name).toBe(true);
    for (const key of LANE_GAME_MODELS) expect(credits.toLowerCase(), key).toContain(key.split('.')[1]!.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
  });

  it('frees what it made', () => {
    const one = createLaneScene({ lite: true, me: 'huu', game: files.game });
    one.build(files.assets);
    one.update(frame(20, ALL), 0.05, PHONE);
    const made = new Set<THREE.BufferGeometry | THREE.Material>();
    const kept = new Set<THREE.BufferGeometry | THREE.Material>();
    const freed = new Set<unknown>();
    for (const mesh of meshesOf(one.root)) {
      // Three.js has one geometry for all sprites.
      const geometry = (mesh as unknown as THREE.Sprite).isSprite ? [] : [mesh.geometry];
      for (const thing of [...geometry, ...[mesh.material].flat()]) {
        (thing.userData.shared ? kept : made).add(thing);
        thing.addEventListener('dispose', () => freed.add(thing));
      }
    }
    expect(made.size).toBeGreaterThan(50);
    one.dispose();
    expect([...made].filter((thing) => !freed.has(thing)).map((thing) => `${thing.type} ${thing.name}`)).toEqual([]);
    expect([...kept].filter((thing) => freed.has(thing))).toEqual([]);
    expect(one.root.children).toHaveLength(0);
  });
});
