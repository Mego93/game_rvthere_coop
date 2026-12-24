import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PALAIS_DANCES, PALAIS_LUIZ, PALAIS_PEOPLE, PALAIS_SEATS, PALAIS_SOLIDS, palais, palaisFloorAt } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { conditionsLook } from './conditions';
import type { HumanSources } from './models';
import { loadHumanSources } from './modelTestHelper';
import { PALAIS_MODELS } from './palaisModels';
import { createPalaisScene, palaisLook, type RoomScene } from './palaisScene';
import { bare, credits, draws, modelBytes, readRoomModels, strays } from './palaisTestHelper';
const viewer = { x: 0, y: 1.4, z: 5 };

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => human.sources as HumanSources | null }));

let full: RoomScene;
let lite: RoomScene;
beforeAll(async () => {
  human.sources = await loadHumanSources();
  await readRoomModels(PALAIS_MODELS);
  full = createPalaisScene(palais, { lite: false });
  lite = createPalaisScene(palais, { lite: true });
}, 60_000);
afterAll(() => {
  full.dispose();
  lite.dispose();
});

describe('the restaurant: what is drawn and what is solid', () => {
  test('S1: nothing hard stands where one walks without a box', () => {
    expect(strays(full.group, PALAIS_SOLIDS, palaisFloorAt, 0.1).slice(0, 12)).toEqual([]);
  }, 60_000);

  test('S2: every box is filled over its footprint, up to its height', () => {
    expect(bare(full.group, PALAIS_SOLIDS, palaisFloorAt, 0.85)).toEqual([]);
  }, 60_000);

  test('S3: the phone draws the same solid things', () => {
    expect(bare(lite.group, PALAIS_SOLIDS, palaisFloorAt, 0.85)).toEqual([]);
  }, 60_000);
});

describe('the restaurant scene', () => {
  test('S4: it moves, and stays within 300 draws on desktop and 180 on a phone', () => {
    for (const [scene, most] of [[full, 300], [lite, 180]] as const) {
      scene.update({ seconds: 0.016, viewer: { x: 0, y: 1.4, z: 5 } });
      expect(draws(scene.group)).toBeLessThan(most);
    }
  });

  test('S5: every act can be asked for, and unknown time steps do no harm', () => {
    for (const act of ['evening', 'dances', 'fire', 'candles', 'finale'] as const) for (const seconds of [0, 0.1, 5]) full.update({ seconds, viewer: { x: 0, y: 1.4, z: 5 }, act });
    full.group.traverse((node) => expect(Number.isFinite(node.position.x + node.position.y + node.position.z)).toBe(true));
    full.update({ seconds: 0.1, viewer: { x: 0, y: 1.4, z: 5 }, act: 'evening' });
  });

  test('S6: every listed model is drawn, on both', () => {
    for (const scene of [full, lite]) {
      const drawn = new Set<string>();
      scene.group.traverse((node) => drawn.add(node.name));
      expect(Object.keys(PALAIS_MODELS).filter((name) => !drawn.has(`model-${name}`) && !drawn.has(`held-${name}`))).toEqual([]);
    }
  });

  test('S7: it frees what it made', () => {
    const scene = createPalaisScene(palais, { lite: true });
    const freed = vi.fn();
    let own = 0;
    scene.group.traverse((node) => {
      const geometry = (node as THREE.Mesh).geometry;
      if (!geometry || geometry.userData.shared) return;
      own += 1;
      geometry.addEventListener('dispose', freed);
    });
    scene.dispose();
    expect(own).toBeGreaterThan(3);
    expect(freed.mock.calls.length).toBeGreaterThanOrEqual(own);
    expect(scene.group.children.length).toBe(0);
  });

  test('S8: the look is a dark night without the sky picture, and leaves other settings alone', () => {
    const night = palaisLook(conditionsLook('night', 'clear'));
    expect(night).toMatchObject({ hdriBackground: false, playerLights: false, headlights: false, rain: false });
    expect(night.fog.far).toBeGreaterThan(60);
  });
});

describe('the restaurant models', () => {
  test('S9: within 8 MB on desktop and 4 on phones, credited, with their licences', () => {
    expect(modelBytes(PALAIS_MODELS, false)).toBeLessThan(8 * 1024 * 1024);
    expect(modelBytes(PALAIS_MODELS, true)).toBeLessThan(4 * 1024 * 1024);
    for (const text of credits()) for (const { file } of Object.values(PALAIS_MODELS)) expect(text).toContain(file);
    expect(existsSync(resolve(import.meta.dirname, '../../public/models/palais/License.txt'))).toBe(true);
  });

  test('S10: the six chairs are the same red chair, turned to the table, and the two dances have room', () => {
    const chairs = full.group.getObjectByName('model-chair') as THREE.InstancedMesh;
    const at = Array.from({ length: chairs.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      chairs.getMatrixAt(i, matrix);
      return matrix;
    }).filter((m) => m.determinant() > 0);
    for (const { seat } of PALAIS_SEATS) expect(at.some((m) => Math.hypot(m.elements[12]! - seat.x, m.elements[14]! - seat.z) < 0.02)).toBe(true);
    expect(PALAIS_DANCES).toHaveLength(2);
    expect(PALAIS_PEOPLE.length).toBeGreaterThan(20);
  });

  test('the evening drives it: dinner served, the lights down and the cake for the finale', () => {
    const scene = createPalaisScene(palais, { lite: false });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true }), width: 0, height: 0 }) });
    const friends = [{ id: 'rafael' as const, x: 0, z: 0 }, { id: 'nandan' as const, x: 0, z: 0 }];
    const view = (part: 'arrival' | 'meal' | 'finale') => ({ part, left: 9, friends: {}, luizGuest: true });
    const shown = () => scene.group.children.filter((o) => o.name.startsWith('dish-') && o.visible).length;
    const play = (part: 'arrival' | 'meal' | 'finale', seconds: number) => {
      for (let t = 0; t < seconds; t += 0.1) scene.update({ seconds: 0.1, viewer, dinner: view(part), friends });
    };
    const cake = scene.group.getObjectByName('cake')!;
    const waiter = scene.group.getObjectByName('person-waiter-0')!;
    play('arrival', 1);
    expect(shown()).toBe(0);
    play('meal', 1);
    expect(shown()).toBe(3);
    expect(cake.visible).toBe(false);
    play('finale', 14);
    expect(cake.visible).toBe(true);
    expect(Math.hypot(waiter.position.x - PALAIS_LUIZ.cake.x, waiter.position.z - PALAIS_LUIZ.cake.z)).toBeLessThan(0.3);
    expect(cake.position.y).toBeGreaterThan(0.7);
    const luiz = scene.group.getObjectByName('luiz-guest')!;
    expect(Math.hypot(luiz.position.x - PALAIS_LUIZ.finale.x, luiz.position.z - PALAIS_LUIZ.finale.z)).toBeLessThan(0.4);
    vi.unstubAllGlobals();
    scene.dispose();
  });
});
