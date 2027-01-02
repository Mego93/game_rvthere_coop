import { CHARACTER_IDS, PLAYER_COLOURS, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import { loadHumanSources, loadManifestModel } from '../modelTestHelper';
import type { HumanSources } from '../models';
import { createMetroScene, type MetroFigure, type MetroFrame, type MetroScene } from './metroScene';
import type { MetroView } from '@lodgy/shared';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const ALL = [...CHARACTER_IDS];
const PHONE = 19.5 / 9;
let suitcase: THREE.Group;
const model = (key: string) => (key === 'airport.suitcaseRolling' ? suitcase.clone() : null);

beforeAll(async () => {
  human.sources = await loadHumanSources();
  suitcase = await loadManifestModel('airport.suitcaseRolling', true);
  setLiteHumans(true);
}, 60_000);
afterAll(() => setLiteHumans(false));

const view = (over: Partial<MetroView> = {}): MetroView => ({ phase: 'ride', t: 0, left: 0, current: null, aboard: ALL, doors: 0, speed: 1, stopsDone: 0, stopsTotal: 6, lastWord: null, instruments: 5, taxi: false, ...over });
const figures = (ids: readonly CharacterId[] = ALL): MetroFigure[] => ids.map((id, i) => ({ id, x: -5 + i * 1.9, yaw: 0, moving: i % 2 === 0 }));
const frame = (over: Partial<MetroView> = {}, more: Partial<MetroFrame> = {}): MetroFrame => ({ view: view(over), figures: figures(), gone: false, ...more });
const make = (options: Partial<Parameters<typeof createMetroScene>[0]> = {}) => createMetroScene({ lite: true, me: 'huu', present: ALL, model, ...options });
const run = (scene: MetroScene, f: MetroFrame, seconds = 1) => {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) scene.update(f, 0.05, PHONE);
  scene.root.updateMatrixWorld(true);
};
const shown = (object: THREE.Object3D): boolean => object.visible && (!object.parent || shown(object.parent));
const named = (scene: MetroScene, name: string) => {
  const found = scene.root.getObjectByName(name);
  if (!found) throw new Error(`${name} is not there`);
  return found;
};
const drawn = (scene: MetroScene) => ALL.filter((id) => shown(named(scene, `friend-${id}`)));

function cost(scene: MetroScene) {
  scene.root.updateMatrixWorld(true);
  const camera = scene.camera;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  scene.root.traverseVisible((o) => {
    const mesh = o as THREE.InstancedMesh;
    if ((o as THREE.Sprite).isSprite) {
      draws += 1;
      triangles += 2;
      return;
    }
    if (!mesh.isMesh || (mesh.frustumCulled && !mesh.isInstancedMesh && !frustum.intersectsObject(mesh))) return;
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    if (count === 0) return;
    draws += 1;
    triangles += ((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * count;
  });
  return { draws, triangles };
}

const PHASES: [string, Partial<MetroView>, Partial<MetroFrame>?][] = [
  ['ride', {}],
  ['braking', { speed: 0.3 }],
  ['open', { phase: 'open', speed: 0, doors: 1, current: 'nandan', left: 9, t: 6 }],
  ['walking', { phase: 'walking', speed: 0, doors: 1, current: 'nandan', t: 1 }],
  ['closing', { phase: 'closing', speed: 0, doors: 0.4, current: 'nandan', aboard: ALL.filter((id) => id !== 'nandan'), t: 0.6 }],
  ['done', { phase: 'done', speed: 1, aboard: [], stopsDone: 6, instruments: 0 }],
  ['gone', { speed: 0, aboard: [] }, { gone: true }],
];

describe('the budget', () => {
  it('takes at most 105 draw calls and 400,000 triangles in every phase with six friends', () => {
    const scene = make();
    let most = { draws: 0, triangles: 0 };
    for (const [name, over, more] of PHASES) {
      run(scene, frame(over, more), 0.5);
      const c = cost(scene);
      most = { draws: Math.max(most.draws, c.draws), triangles: Math.max(most.triangles, c.triangles) };
      expect(c.draws, name).toBeLessThanOrEqual(105);
      expect(c.triangles, name).toBeLessThanOrEqual(400_000);
    }
    console.log('metro worst', most.draws, Math.round(most.triangles));
    expect(most.draws).toBeGreaterThan(20);
    scene.dispose();
  });
});

describe('who comes late', () => {
  it('draws a friend first seen after the scene was made, with his suitcase', () => {
    const scene = make({ present: ['huu'] });
    run(scene, frame({ aboard: ['huu'] }, { figures: figures(['huu']) }), 0.1);
    expect(drawn(scene)).toEqual(['huu']);
    const cases = () => {
      const mesh = named(scene, 'cases').children[0] as THREE.InstancedMesh;
      const at = new THREE.Matrix4();
      return CHARACTER_IDS.filter((_, i) => {
        mesh.getMatrixAt(i, at);
        return at.getMaxScaleOnAxis() > 0.5;
      });
    };
    expect(cases()).toEqual(['huu']);
    run(scene, frame({ aboard: ['huu', 'nandan'] }, { figures: figures(['huu', 'nandan']) }), 0.1);
    expect(drawn(scene).sort()).toEqual(['huu', 'nandan']);
    expect(cases().sort()).toEqual(['huu', 'nandan']);
    scene.dispose();
  });

  it('does nothing once disposed', () => {
    const scene = make();
    scene.dispose();
    expect(() => {
      scene.update(frame(), 0.05, PHONE);
      scene.react([{ kind: 'arrive', id: 'huu' }]);
      scene.emote('huu', 'wave');
    }).not.toThrow();
    expect(scene.root.children).toHaveLength(0);
  });
});

describe('the doors and the light', () => {
  it('opens a gap of 1.9 m as the doors do', () => {
    const scene = make();
    const gap = (doors: number) => {
      run(scene, frame({ doors, speed: 0, phase: 'open', current: 'huu' }), 0.1);
      return new THREE.Box3().setFromObject(named(scene, 'door-right')).min.x - new THREE.Box3().setFromObject(named(scene, 'door-left')).max.x;
    };
    expect(gap(0)).toBeCloseTo(0, 1);
    expect(gap(0.5)).toBeCloseTo(0.95, 1);
    expect(gap(1)).toBeCloseTo(1.9, 1);
    scene.dispose();
  });

  it("takes the friend's colour in the lamp and goes out", () => {
    const scene = make();
    const lamp = () => named(scene, 'lamp') as THREE.Mesh;
    const colour = () => (lamp().material as THREE.MeshBasicMaterial).color.getHexString();
    for (const id of ['nandan', 'luiz'] as const) {
      run(scene, frame({ phase: 'open', current: id, speed: 0, doors: 1 }));
      expect(`#${colour()}`).toBe(PLAYER_COLOURS[CHARACTER_IDS.indexOf(id)]);
      expect((named(scene, 'wash') as THREE.Mesh).visible).toBe(true);
    }
    run(scene, frame());
    expect(lamp().userData.lit).toBeNull();
    expect((named(scene, 'wash') as THREE.Mesh).visible).toBe(false);
    scene.dispose();
  });

  it('counts the stops and never says who is next', () => {
    const scene = make();
    run(scene, frame({ stopsDone: 2, stopsTotal: 4 }));
    const dots = named(scene, 'map-dots') as THREE.InstancedMesh;
    expect(dots.count).toBe(4);
    const colours = [0, 1, 2, 3].map((i) => {
      const c = new THREE.Color();
      dots.getColorAt(i, c);
      return c.getHexString();
    });
    expect(colours.slice(0, 2)).toEqual(['ffffff', 'ffffff']);
    expect(PLAYER_COLOURS.map((c) => c.slice(1))).not.toContain(colours[2]);
    expect(colours[3]).not.toBe('ffffff');
    scene.dispose();
  });
});

describe('what reads in the picture', () => {
  it('keeps every dot and the name of the line on the plate of the strip map', () => {
    const scene = make();
    run(scene, frame({ stopsDone: 1 }), 0.1);
    const plate = new THREE.Box3().setFromObject(named(scene, 'map-plate'));
    const dots = new THREE.Box3().setFromObject(named(scene, 'map-dots'));
    const line = new THREE.Box3().setFromObject(named(scene, 'map-name'));
    for (const box of [dots, line]) {
      expect(box.min.x - plate.min.x).toBeGreaterThan(0.08);
      expect(plate.max.x - box.max.x).toBeGreaterThan(0.08);
    }
    scene.dispose();
  });

  it('hangs the whole name in the open door, seen from the camera', () => {
    for (const aspect of [16 / 9, PHONE]) {
      const scene = make();
      const f = frame({ phase: 'open', current: 'alexander', speed: 0, doors: 1 });
      scene.update(f, 0.05, aspect);
      scene.root.updateMatrixWorld(true);
      const sign = new THREE.Box3().setFromObject(named(scene, 'sign'));
      const onScreen = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(scene.camera);
      for (const x of [sign.min.x, sign.max.x]) {
        for (const y of [sign.min.y, sign.max.y]) {
          const p = onScreen(x, y, sign.max.z);
          expect(p.y).toBeLessThan(onScreen(0, 2.15, -1.6).y);
          expect(Math.abs(p.x)).toBeLessThan(onScreen(0.95, 1, -1.6).x);
        }
      }
      scene.dispose();
    }
  });

  it('draws friends at one place on tracks of their own', () => {
    const scene = make();
    run(scene, frame({}, { figures: ALL.map((id) => ({ id, x: 3, yaw: 0, moving: false })) }), 0.1);
    const depths = ALL.map((id) => named(scene, `friend-${id}`).position.z).sort((a, b) => a - b);
    for (let i = 1; i < depths.length; i++) expect(depths[i]! - depths[i - 1]!).toBeGreaterThan(0.11);
    scene.dispose();
  });

  it('lets nobody stand in front of the one who goes out', () => {
    const scene = make();
    const crowd = ALL.map((id, i) => ({ id, x: id === 'nandan' ? 3 : -0.5 + i * 0.2, yaw: 0, moving: false }));
    for (let t = 0; t <= 2; t += 0.05) {
      scene.update(frame({ phase: 'walking', current: 'nandan', speed: 0, doors: 1, t }, { figures: crowd }), 0.05, PHONE);
      const me = named(scene, 'friend-nandan').position;
      for (const id of ALL.filter((id) => id !== 'nandan')) {
        const other = named(scene, `friend-${id}`).position;
        if (t > 1.2 && other.z > me.z) expect(Math.abs(other.x - me.x), `${id} at ${t.toFixed(2)}`).toBeGreaterThan(0.55);
      }
    }
    scene.dispose();
  });

  it('keeps everyone and his suitcase inside the view', () => {
    for (const aspect of [16 / 9, PHONE]) {
      const scene = make();
      const edges = frame({}, { figures: ALL.map((id, i) => ({ id, x: i % 2 ? 5.5 : -5.5, yaw: 0, moving: false })) });
      for (let i = 0; i < 4; i++) scene.update(edges, 0.05, aspect);
      scene.root.updateMatrixWorld(true);
      const cases = (named(scene, 'cases') as THREE.Group).children[0] as THREE.InstancedMesh;
      cases.geometry.computeBoundingBox();
      const at = new THREE.Matrix4();
      for (let i = 0; i < ALL.length; i++) {
        cases.getMatrixAt(i, at);
        const box = cases.geometry.boundingBox!.clone().applyMatrix4(at);
        for (const x of [box.min.x, box.max.x]) expect(Math.abs(new THREE.Vector3(x, box.min.y, box.max.z).project(scene.camera).x)).toBeLessThanOrEqual(1);
      }
      scene.dispose();
    }
  });
});

describe('who is drawn', () => {
  it('walks the lit friend out and then draws him no more', () => {
    const scene = make();
    run(scene, frame({ phase: 'walking', current: 'nandan', speed: 0, doors: 1, t: 2 }), 0.1);
    expect(drawn(scene)).toContain('nandan');
    expect(named(scene, 'friend-nandan').position.z).toBeLessThan(-2);
    const rest = ALL.filter((id) => id !== 'nandan');
    run(scene, frame({ phase: 'closing', current: 'nandan', speed: 0, doors: 0.5, aboard: rest, t: 0.5 }), 0.1);
    expect(drawn(scene)).toContain('nandan');
    run(scene, frame({ aboard: rest, stopsDone: 1 }), 0.1);
    expect(drawn(scene)).toEqual(rest);
    scene.dispose();
  });

  it('draws nobody but me once I am gone, and no train in the end', () => {
    const scene = make({ me: 'rafael' });
    run(scene, frame({ speed: 0, aboard: ['huu'] }, { gone: true }), 5);
    expect(drawn(scene)).toEqual(['rafael']);
    expect(shown(named(scene, 'train'))).toBe(false);
    expect(shown(named(scene, 'platform'))).toBe(true);
    scene.dispose();
  });
});

describe('the end and reduced motion', () => {
  it('goes white after 6 s over 3 s, and slower with reduced motion', () => {
    const quick = make();
    const slow = make({ reducedMotion: true });
    const gone = frame({ speed: 0, aboard: [] }, { gone: true });
    for (const s of [quick, slow]) run(s, gone, 5.8);
    expect(quick.white).toBe(0);
    for (const s of [quick, slow]) run(s, gone, 3.3);
    expect(quick.white).toBe(1);
    expect(slow.white).toBeGreaterThan(0.3);
    expect(slow.white).toBeLessThan(0.7);
    quick.dispose();
    slow.dispose();
  });

  it('keeps the camera still with reduced motion', () => {
    const still = make({ reducedMotion: true });
    const moving = make();
    const seen = [still, moving].map((scene) => {
      const at = new Set<string>();
      for (let i = 0; i < 20; i++) {
        scene.update(frame(), 0.05, PHONE);
        scene.react([{ kind: 'cut', id: 'luiz', aboard: ALL }]);
        at.add(scene.camera.position.toArray().map((v) => v.toFixed(5)).join());
      }
      scene.dispose();
      return at.size;
    });
    expect(seen[0]).toBe(1);
    expect(seen[1]).toBeGreaterThan(5);
  });

  it('is there without models', () => {
    const scene = make({ model: () => null });
    run(scene, frame(), 0.2);
    expect(cost(scene).draws).toBeGreaterThan(20);
    expect((named(scene, 'cases') as THREE.Group).children.length).toBeGreaterThan(0);
    scene.dispose();
  });

  it('frees all it made', () => {
    const scene = make();
    run(scene, frame(), 0.2);
    scene.emote('huu', 'wave');
    const made = new Set<THREE.BufferGeometry | THREE.Material>();
    const freed = new Set<unknown>();
    scene.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
      for (const thing of [...((o as THREE.Sprite).isSprite ? [] : [mesh.geometry]), ...[mesh.material].flat()]) {
        if (thing.userData.shared) continue;
        made.add(thing);
        thing.addEventListener('dispose', () => freed.add(thing));
      }
    });
    expect(made.size).toBeGreaterThan(30);
    scene.dispose();
    expect([...made].filter((t) => !freed.has(t)).map((t) => `${t.type} ${t.name}`)).toEqual([]);
    expect(scene.root.children).toHaveLength(0);
  });
});
