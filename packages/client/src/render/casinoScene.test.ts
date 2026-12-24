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
});
