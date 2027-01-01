import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import { MODEL_MANIFEST, type ModelKey } from '../modelManifest';
import type { HumanSources } from '../models';
import { loadHumanSources, loadManifestModel } from '../modelTestHelper';
import { STAMP } from './returnOverlay';
import { WAITING } from './returnPeople';
import { createReturnScene, type ReturnScene } from './returnScene';
import { OBSTACLES, RETURN_MODELS, RETURN_WORDS } from './returnSet';
import { INSPECTION_LINES, inspectionView, newInspection, stepInspection, type InspectionView } from './shared';

const files = vi.hoisted(() => ({ models: new Map<string, unknown>(), human: null as unknown }));
vi.mock('../models', async (original) => ({
  ...(await original<typeof import('../models')>()),
  humanSources: () => files.human as HumanSources | null,
  hasModel: (key: string) => files.models.has(key),
  instantiate: (key: string) => (files.models.get(key) as THREE.Group | undefined)?.clone() ?? null,
}));

const ALL: CharacterId[] = ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz'];
const PHONE = 19.5 / 9;
const STEP = 0.25;
let scene: ReturnScene;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null, addEventListener: () => {} }) });
  files.human = await loadHumanSources();
  for (const key of RETURN_MODELS) files.models.set(key, await loadManifestModel(key, true));
  setLiteHumans(true);
  scene = createReturnScene({ lite: true, me: 'huu' });
}, 120_000);
afterAll(() => {
  setLiteHumans(false);
  scene.dispose();
  vi.unstubAllGlobals();
});

const figures = WAITING.map(([x, z], i) => ({ id: ALL[i]!, x, z, yaw: 0 }));
function play(fuel: number, health: number, at: (view: InspectionView) => void): void {
  const inspection = newInspection({ fuel, health, seed: 3 });
  scene.snap();
  while (!inspection.done) {
    stepInspection(inspection, STEP, ALL);
    const view = inspectionView(inspection);
    scene.update({ view, present: ALL, figures }, STEP, PHONE);
    scene.root.updateMatrixWorld(true);
    at(view);
  }
}

// What the renderer would draw from here: draw calls and triangles.
function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh;
    const sprite = (object as THREE.Sprite).isSprite;
    if (!mesh.isMesh && !sprite) return;
    if (mesh.isMesh && mesh.frustumCulled && !frustum.intersectsObject(mesh)) return;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    if (count === 0) return;
    draws += 1;
    triangles += ((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * count;
  });
  return { draws, triangles };
}

describe('the car return scene', () => {
  it('stays inside the phone limit with six friends along the whole inspection', () => {
    let worst = { draws: 0, triangles: 0 };
    play(0.1, 0.1, () => {
      const now = cost(scene.root, scene.camera);
      worst = { draws: Math.max(worst.draws, now.draws), triangles: Math.max(worst.triangles, now.triangles) };
    });
    console.log('car return, worst of the 45 s', worst);
    expect(worst.draws).toBeLessThanOrEqual(110);
    expect(worst.triangles).toBeLessThanOrEqual(450_000);
  });

  it('shows the notes the rules have stuck, and no others', () => {
    for (const [fuel, health] of [[0.1, 0.1], [1, 1], [0.1, 1]] as const) {
      play(fuel, health, (view) => {
        const shown = ['bonnet', 'fuel', 'boot', 'scratch'].filter((stop) => scene.root.getObjectByName(`note-${stop}`)!.visible);
        expect(shown.sort()).toEqual([...view.notes].sort());
      });
    }
  });

  it('lays every note and the scratch on the body', () => {
    const car = scene.root.getObjectByName('lodgy')!;
    scene.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const gap = (point: THREE.Vector3, normal: THREE.Vector3) => {
      ray.set(point.clone().addScaledVector(normal, 0.3), normal.clone().negate());
      const hit = ray.intersectObject(car, true)[0];
      return hit ? Math.abs(hit.distance - 0.3) : Infinity;
    };
    for (const stop of ['bonnet', 'fuel', 'boot', 'scratch']) {
      const note = scene.root.getObjectByName(`note-${stop}`)!;
      expect(gap(note.position, new THREE.Vector3(0, 0, 1).applyQuaternion(note.quaternion)), stop).toBeLessThan(0.03);
    }
    const scratch = (scene.root.getObjectByName('scratch') as THREE.Mesh).geometry.getAttribute('position');
    expect(scratch.count).toBeGreaterThan(30);
    for (let i = 0; i < scratch.count; i += 5) {
      expect(gap(new THREE.Vector3().fromBufferAttribute(scratch as THREE.BufferAttribute, i), new THREE.Vector3(-1, 0, 0))).toBeLessThan(0.03);
    }
  });

  it('keeps him out of the car and the friends out of his way', () => {
    const body = new THREE.Box3().setFromObject(scene.root.getObjectByName('lodgy')!);
    play(0.1, 0.1, ({ inspector }) => {
      const out = Math.max(body.min.x - inspector.x, inspector.x - body.max.x, body.min.z - inspector.z, inspector.z - body.max.z);
      expect(out).toBeGreaterThan(0.25);
      for (const [x, z] of WAITING) expect(Math.hypot(x - inspector.x, z - inspector.z)).toBeGreaterThan(0.9);
    });
  });

  it('never puts its camera in the car, a wall or a friend, and keeps the car and him in the picture', () => {
    const inside = (p: THREE.Vector3, x0: number, x1: number, z0: number, z1: number) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
    play(0.1, 0.1, ({ inspector }) => {
      const eye = scene.camera.position;
      expect(inside(eye, -8, 8, -8, 8)).toBe(true);
      expect(inside(eye, -1.9, 1.9, -3.3, 3.3)).toBe(false);
      for (const o of OBSTACLES) expect(inside(eye, o.x0, o.x1, o.z0, o.z1)).toBe(false);
      for (const f of figures) expect(Math.hypot(eye.x - f.x, eye.z - f.z)).toBeGreaterThan(0.8);
      scene.camera.updateMatrixWorld(true);
      for (const [x, y, z] of [[0, 0.8, 0], [inspector.x, 1, inspector.z]] as const) {
        const seen = new THREE.Vector3(x, y, z).project(scene.camera);
        expect(Math.abs(seen.x)).toBeLessThan(0.9);
        expect(Math.abs(seen.y)).toBeLessThan(0.95);
      }
    });
  });

  it('never lets a friend stand nearer than him in the middle of the picture', () => {
    play(0.1, 0.1, ({ inspector }) => {
      const eye = scene.camera.position;
      const his = Math.hypot(inspector.x - eye.x, inspector.z - eye.z);
      scene.camera.updateMatrixWorld(true);
      for (const f of figures) {
        const seen = new THREE.Vector3(f.x, 1, f.z).project(scene.camera);
        const framed = seen.z < 1 && Math.abs(seen.x) < 0.6 && Math.abs(seen.y) < 0.8;
        if (framed) expect(Math.hypot(f.x - eye.x, f.z - eye.z)).toBeGreaterThan(his);
      }
    });
  });

  it('names no real company', () => {
    const words = [...RETURN_WORDS, STAMP, ...Object.values(INSPECTION_LINES).flat()].join(' ');
    expect(words).not.toMatch(/\b(dacia|renault|hertz|avis|sixt|europcar|budget|enterprise|instagram|american express)\b/i);
  });

  it('uses only models that are credited', () => {
    const credits = ['../../../public/CREDITS.md', '../../../../../CREDITS.md'].map((file) => readFileSync(join(import.meta.dirname, file), 'utf8')).join('\n');
    for (const key of RETURN_MODELS as readonly ModelKey[]) {
      const file = MODEL_MANIFEST[key].file.split('/').pop()!;
      expect(credits, file).toContain(file.replace('.glb', ''));
    }
  });

  it('frees the figure of a friend who leaves, and every figure at the end', () => {
    const own = createReturnScene({ lite: true, me: 'huu' });
    const view = inspectionView(newInspection({ fuel: 1, health: 1, seed: 1 }));
    own.update({ view, present: ALL, figures }, STEP, PHONE);
    const freed = vi.spyOn(THREE.Skeleton.prototype, 'dispose');
    own.update({ view, present: ALL.slice(1), figures }, STEP, PHONE);
    expect(freed).toHaveBeenCalledTimes(1);
    own.dispose();
    expect(freed.mock.calls.length).toBeGreaterThanOrEqual(ALL.length);
    freed.mockRestore();
  });

  it('takes everything down when disposed', () => {
    const own = createReturnScene({ lite: false, me: 'huu' });
    expect(own.root.children.length).toBeGreaterThan(3);
    own.dispose();
    expect(own.root.children).toHaveLength(0);
    own.update({ view: inspectionView(newInspection({ fuel: 1, health: 1, seed: 1 })), present: ['huu'], figures: [] }, STEP, PHONE);
    expect(own.root.children).toHaveLength(0);
  });
});
