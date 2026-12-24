import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { CASINO_CLOTH, CASINO_SOLIDS, CASINO_WHEEL, CASINO_WHEEL_ORDER, casino, casinoFloorAt } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { CASINO_MODELS, CASINO_OWN } from './casinoModels';
import { createCasinoScene, type CasinoScene } from './casinoScene';
import type { HumanSources } from './models';
import { loadHumanSources } from './modelTestHelper';
import { bare, credits, draws, modelBytes, readRoomModels, strays } from './palaisTestHelper';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => human.sources as HumanSources | null }));

let full: CasinoScene;
let lite: CasinoScene;
const viewer = { x: 0, y: 1.4, z: 3 };
beforeAll(async () => {
  human.sources = await loadHumanSources();
  await readRoomModels(CASINO_MODELS);
  full = createCasinoScene(casino, { lite: false });
  lite = createCasinoScene(casino, { lite: true });
}, 60_000);
afterAll(() => {
  full.dispose();
  lite.dispose();
});

describe('the casino', () => {
  test('S1: nothing hard stands where one walks without a box', () => {
    expect(strays(full.group, CASINO_SOLIDS, casinoFloorAt, 0.1).slice(0, 12)).toEqual([]);
  }, 60_000);

  test('S2: every box is filled over its footprint, up to its height', () => {
    expect(bare(full.group, CASINO_SOLIDS, casinoFloorAt, 0.85)).toEqual([]);
    expect(bare(lite.group, CASINO_SOLIDS, casinoFloorAt, 0.85)).toEqual([]);
  }, 60_000);

  test('S3: it moves, and stays within 300 draws on desktop and 180 on a phone', () => {
    for (const [scene, most] of [[full, 300], [lite, 180]] as const) {
      scene.update({ seconds: 0.016, viewer });
      expect(draws(scene.group)).toBeLessThan(most);
    }
  });

  test('S4: every listed model is drawn', () => {
    const drawn = new Set<string>();
    full.group.traverse((node) => drawn.add(node.name));
    expect(Object.keys(CASINO_MODELS).filter((name) => !drawn.has(`model-${name}`))).toEqual([]);
  });

  test('S5: the ball can be laid in any pocket, over the wheel', () => {
    const ball = full.group.getObjectByName('roulette-ball')!;
    const seen = new Set<string>();
    for (const pocket of CASINO_WHEEL_ORDER) {
      full.wheel.rest(pocket);
      full.group.updateMatrixWorld(true);
      const p = ball.getWorldPosition(new THREE.Vector3());
      expect(Math.hypot(p.x - CASINO_WHEEL.x, p.z - CASINO_WHEEL.z)).toBeLessThan(CASINO_WHEEL.radius);
      expect(p.y).toBeGreaterThan(CASINO_WHEEL.y - 0.06);
      seen.add(`${p.x.toFixed(3)},${p.z.toFixed(3)}`);
    }
    expect(seen.size).toBe(37);
  });

  test('S5b: the pockets follow each other clockwise as painted, from the first one at the north, however the wheel has turned', () => {
    const ball = full.group.getObjectByName('roulette-ball')!;
    for (const turned of [0, 1.1, -4]) CASINO_WHEEL_ORDER.forEach((pocket, place) => {
      full.wheel.turn(turned, 0);
      full.wheel.rest(pocket);
      const clockwise = Math.atan2(ball.position.x - CASINO_WHEEL.x, -(ball.position.z - CASINO_WHEEL.z)) + turned;
      const off = clockwise - (place / 37) * Math.PI * 2;
      expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.01);
    });
  });

  test('S5c: seen from above, the wheel lies over the cloth, and the ball rests on it at every distance', () => {
    full.wheel.turn(0.3, 0);
    full.group.updateMatrixWorld(true);
    const ball = full.group.getObjectByName('roulette-ball')!;
    const wheel = full.group.getObjectByName('roulette-wheel')!;
    const table = full.group.children.filter((o) => o !== wheel && o !== ball && !o.name.startsWith('person-'));
    const top = (from: THREE.Object3D[], x: number, z: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0), 0, 0.6);
      return ray.intersectObjects(from.filter((o) => o.visible)).map((hit) => hit.point.y)[0] ?? 0;
    };
    for (const share of [0.2, 0.4, 0.55, 0.6, 0.66, 0.72, 0.8]) for (const a of [0.4, 2, 4.4]) {
      const [x, z] = [CASINO_WHEEL.x + Math.sin(a) * share * CASINO_WHEEL.radius, CASINO_WHEEL.z + Math.cos(a) * share * CASINO_WHEEL.radius];
      expect(top([wheel], x, z)).toBeGreaterThan(top(table, x, z) + 0.006);
    }
    for (const share of [0.66, 0.82, 0.95]) {
      full.wheel.turn(0.3, 0.9, CASINO_WHEEL.radius * share);
      const under = top([wheel, ...table], ball.position.x, ball.position.z);
      expect(Math.abs(ball.position.y - 0.013 - under)).toBeLessThan(0.006);
    }
  });

  test('S6: the cloth lies inside the table', () => {
    const table = CASINO_SOLIDS.find((s) => s.key === 'casino.roulette')!;
    for (const c of CASINO_CLOTH) {
      expect(Math.abs(c.x - table.x) + c.w / 2).toBeLessThan(table.w / 2);
      expect(Math.abs(c.z - table.z) + c.d / 2).toBeLessThan(table.d / 2);
    }
  });

  test('S7: within 8 MB on desktop and 4 on phones, credited, with their licences', () => {
    expect(modelBytes(CASINO_MODELS, false)).toBeLessThan(8 * 1024 * 1024);
    expect(modelBytes(CASINO_MODELS, true)).toBeLessThan(4 * 1024 * 1024);
    for (const text of credits()) for (const { file } of Object.values(CASINO_OWN)) expect(text).toContain(file);
    expect(existsSync(resolve(import.meta.dirname, '../../public/models/casino/License.txt'))).toBe(true);
  });

  test('a game drives it: chips on the cloth, the ball to the drawn number, Luiz complaining beside the table', () => {
    const scene = createCasinoScene(casino, { lite: true });
    // Name tags draw on a canvas; the room's sheet was painted before.
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true }), width: 0, height: 0 }) });
    const view = (phase: 'bets' | 'result', drawn?: number) => ({
      spin: 1, phase, left: 0.5, bets: { rafael: { kind: 'red' as const, amount: 40 }, huu: { kind: 'black' as const, amount: 40 } },
      ready: [], chips: {}, results: {}, table: 0, ...(drawn === undefined ? {} : { drawn }),
    });
    const chips = () => (scene.group.getObjectByName('chips') as THREE.InstancedMesh).count;
    scene.update({ seconds: 0.1, viewer, casino: view('bets'), luizGuest: true });
    const all = chips();
    expect(all).toBeGreaterThan(1);
    // The room's own stakes make way for the friends'.
    expect(scene.group.getObjectByName('stakes-solid')!.visible).toBe(false);
    expect(scene.group.getObjectByName('luiz-guest')!.visible).toBe(true);
    scene.update({ seconds: 0.1, viewer, casino: view('result', 3) });
    // Red 3 won: the black stake is raked in and the ring lies on the cell.
    expect(chips()).toBe(all / 2);
    expect(scene.group.getObjectByName('winner')!.visible).toBe(true);
    const wheelAt = scene.group.getObjectByName('roulette-wheel')!.rotation.y;
    const ball = scene.group.getObjectByName('roulette-ball')!.position;
    const at = Math.atan2(-(ball.x - CASINO_WHEEL.x), -(ball.z - CASINO_WHEEL.z));
    const slice = (Math.PI * 2) / 37;
    expect(CASINO_WHEEL_ORDER[((Math.round((wheelAt - at) / slice) % 37) + 37) % 37]).toBe(3);
    scene.update({ seconds: 0.1, viewer });
    expect(chips()).toBe(0);
    expect(scene.group.getObjectByName('luiz-guest')!.visible).toBe(false);
    scene.dispose();
  });
});

