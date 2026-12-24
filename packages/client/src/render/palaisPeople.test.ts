import { CASINO_PEOPLE, PALAIS_DANCES, PALAIS_PEOPLE, PALAIS_SOLIDS, palaisFloorAt } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createCasinoPeople } from './casinoPeople';
import type { HumanSources } from './models';
import { loadHumanSources } from './modelTestHelper';
import { PALAIS_MODELS } from './palaisModels';
import { PALAIS_ACTS, createPalaisPeople, type PalaisAct } from './palaisPeople';
import { draws, readRoomModels } from './palaisTestHelper';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => human.sources as HumanSources | null }));

const material = new THREE.MeshBasicMaterial();
const viewer = { x: 0, y: 1.4, z: 4 };
const palais = (lite = false) => {
  const group = new THREE.Group();
  return { group, people: createPalaisPeople(group, material, { lite }) };
};
const names = (group: THREE.Object3D) => group.children.filter((o) => o.name.startsWith('person-') && o.visible).map((o) => o.name.slice(7));

beforeAll(async () => {
  human.sources = await loadHumanSources();
  await readRoomModels(PALAIS_MODELS);
}, 60_000);

describe('the people of the restaurant and the casino', () => {
  test('P1: everyone on the list is there; a phone leaves out guests only', () => {
    expect(names(palais().group).sort()).toEqual(PALAIS_PEOPLE.map((p) => p.id).sort());
    const few = names(palais(true).group);
    expect(few.length).toBeLessThan(24);
    for (const p of PALAIS_PEOPLE) if (p.role !== 'guest') expect(few).toContain(p.id);
    expect(few.some((id) => id.startsWith('guest'))).toBe(true);
    const group = new THREE.Group();
    createCasinoPeople(group, material, { lite: false });
    expect(names(group).sort()).toEqual(CASINO_PEOPLE.map((p) => p.id).sort());
  });

  test('P2: all of them are fully dressed, shoes included', () => {
    const casino = new THREE.Group();
    createCasinoPeople(casino, material, { lite: false });
    for (const group of [palais().group, casino]) group.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const worn = mesh.geometry.userData.worn as string[];
      const whole = worn.includes('gown') || worn.includes('robe');
      expect(whole || (worn.some((part) => part.startsWith('outfit-')) && worn.includes('trousers'))).toBe(true);
      expect(worn).toContain('shoes');
    });
  });

  test('P3: whatever they are asked to do, they stay on the floor and out of the furniture', () => {
    const { group, people } = palais();
    const seated = new Set(PALAIS_PEOPLE.filter((p) => p.seated).map((p) => p.id));
    const wrong = new Set<string>();
    for (const act of PALAIS_ACTS) for (let i = 0; i < 900; i++) {
      people.update({ seconds: 0.05, viewer, act });
      for (const node of group.children) {
        if (!node.name.startsWith('person-') || seated.has(node.name.slice(7))) continue;
        const { x, y, z } = node.position;
        const floor = palaisFloorAt(x, z);
        if (floor === null || Math.abs(floor - y) > 0.16) wrong.add(`${act}: ${node.name} at height ${y.toFixed(2)} over ${x.toFixed(1)}, ${z.toFixed(1)}`);
        const hit = PALAIS_SOLIDS.find((s) => Math.abs(x - s.x) < s.w / 2 + 0.12 && Math.abs(z - s.z) < s.d / 2 + 0.12);
        if (hit) wrong.add(`${act}: ${node.name} in ${hit.key} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    expect([...wrong].slice(0, 10)).toEqual([]);
  }, 60_000);

  test('P3b: whenever an act ends, the candle dancers leave round the table, not through it', () => {
    const wrong = new Set<string>();
    for (const length of [7, 14, 25, 30, 35, 60]) for (const next of ['evening', 'finale'] as const) {
      const { group, people } = palais(true);
      for (const [act, lasts] of [['candles', length], [next, 32], ['candles', 12], ['dances', 10]] as const) for (let i = 0; i < lasts * 10; i++) {
        people.update({ seconds: 0.1, viewer, act });
        for (const id of ['candle-0', 'candle-1', 'candle-2']) {
          const { x, z } = group.getObjectByName(`person-${id}`)!.position;
          const hit = PALAIS_SOLIDS.find((s) => Math.abs(x - s.x) < s.w / 2 + 0.12 && Math.abs(z - s.z) < s.d / 2 + 0.12);
          if (hit) wrong.add(`${length} s, then ${next}, in ${act}: ${id} in ${hit.key}`);
        }
      }
      people.dispose();
    }
    expect([...wrong].slice(0, 8)).toEqual([]);
  }, 60_000);

  test('P4: for the dances two dancers come to their places, turned to the friend', () => {
    const { group, people } = palais();
    for (let i = 0; i < 400; i++) people.update({ seconds: 0.05, viewer, act: 'dances' });
    for (const { dancer, friend } of PALAIS_DANCES) {
      const near = group.children.find((o) => o.name.startsWith('person-dancer') && Math.hypot(o.position.x - dancer.x, o.position.z - dancer.z) < 0.3);
      expect(near).toBeDefined();
      const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(near!.quaternion);
      expect(facing.x * Math.sign(friend.x - dancer.x)).toBeGreaterThan(0.7);
    }
  });

  test('P5: a figure is one draw, and what it holds one more', () => {
    const { group, people } = palais();
    people.update({ seconds: 0.05, viewer, act: 'evening' as PalaisAct });
    expect(draws(group)).toBeLessThan(PALAIS_PEOPLE.length + 14);
  });

  test('P6: the candle dancers keep their candles over their heads as they walk', () => {
    const { group, people } = palais();
    for (let i = 0; i < 300; i++) people.update({ seconds: 0.05, viewer, act: 'candles' });
    const flames = people.flames();
    for (const id of ['candle-0', 'candle-1', 'candle-2']) {
      const { x, y, z } = group.getObjectByName(`person-${id}`)!.position;
      const mine = flames.filter((f) => Math.hypot(f.x - x, f.z - z) < 0.45 && f.y - y > 1.4 && f.y - y < 1.9);
      expect(mine.length).toBeGreaterThanOrEqual(5);
    }
  });

  test('P7: disposing takes everybody away', () => {
    const { group, people } = palais(true);
    people.update({ seconds: 0.05, viewer, act: 'finale' });
    people.dispose();
    expect(group.children.length).toBe(0);
  });

  test('P8: the violin runs from the chin to the left hand, the bow from the right hand to the strings; the drum is under both hands', () => {
    const { group, people } = palais();
    for (let i = 0; i < 90; i++) {
      people.update({ seconds: 0.05, viewer, act: 'dances' });
      if (i < 30) continue;
      group.updateMatrixWorld(true);
      const at = (id: string, name: string) => group.getObjectByName(`person-${id}`)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
      const root = group.getObjectByName('person-band-1')!;
      const violin = root.getObjectByName('held-violin') as THREE.Mesh;
      const ends = [-0.28, 0.28].map((x) => violin.localToWorld(new THREE.Vector3(x, 0, 0)));
      const line = new THREE.Line3(ends[0], ends[1]);
      const near = (l: THREE.Line3, p: THREE.Vector3) => l.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);
      expect(near(line, at('band-1', 'hand_l'))).toBeLessThan(0.09);
      expect(near(line, at('band-1', 'Head'))).toBeLessThan(0.16);
      // The body, at the model's +x end, is the end under the chin.
      expect(ends[1]!.distanceTo(at('band-1', 'neck_01'))).toBeLessThan(ends[0]!.distanceTo(at('band-1', 'neck_01')));
      const bow = root.getObjectByName('held-bow') as THREE.Mesh;
      const strung = new THREE.Line3(bow.getWorldPosition(new THREE.Vector3()), bow.localToWorld(new THREE.Vector3(0.55, 0, 0)));
      expect(strung.start.distanceTo(at('band-1', 'hand_r'))).toBeLessThan(0.08);
      expect(near(strung, line.at(0.57, new THREE.Vector3()))).toBeLessThan(0.1);
      const drum = group.getObjectByName('person-band-2')!.getObjectByName('held-darbuka') as THREE.Mesh;
      const skin = drum.localToWorld(new THREE.Vector3(0, 0.4, 0));
      for (const hand of ['hand_l', 'hand_r']) expect(skin.distanceTo(at('band-2', hand))).toBeLessThan(0.22);
    }
  });
});
