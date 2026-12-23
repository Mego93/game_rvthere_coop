import { ENEMY_HALF, type SellerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { HumanSources } from './models';
import { loadHumanSources } from './modelTestHelper';
import { PEOPLE_BUDGET, createSoukPeople, pickPeople, soukMarks } from './soukPeople';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => loaded.sources as HumanSources | null }));

beforeAll(async () => {
  loaded.sources = await loadHumanSources();
});

const at = (id: string, x: number, extra: Partial<SellerSnapshot> = {}): SellerSnapshot => ({ id, x, y: ENEMY_HALF.y, z: 0, yaw: 0, state: 'stand', ...extra });
const crowd = () => [...Array.from({ length: 15 }, (_, i) => at(`s${i}`, i)), ...Array.from({ length: 20 }, (_, i) => at(`w${i}`, i + 0.5))];
const viewer = { x: 0, z: 0 };

// Everything that costs a draw call: each visible mesh and sprite.
function draws(scene: THREE.Object3D): number {
  let count = 0;
  scene.traverseVisible((node) => {
    if ((node as THREE.Mesh).isMesh || (node as THREE.Sprite).isSprite) count += 1;
  });
  return count;
}

describe('who is drawn', () => {
  test('the nearest within range, up to the budget', () => {
    const picked = pickPeople(crowd(), viewer, 'me', { max: 4, range: 38 });
    expect(picked.map((s) => s.id)).toEqual(['s0', 'w0', 's1', 'w1']);
    expect(pickPeople([at('s0', 100)], viewer, 'me', { max: 4, range: 38 })).toEqual([]);
  });

  test('the one coming to the player and the hostile ones are kept first', () => {
    const list = [...crowd(), at('s20', 30, { to: 'me', state: 'walk' }), at('s21', 31, { hostile: true, state: 'run' })];
    expect(pickPeople(list, viewer, 'me', { max: 3, range: 38 }).map((s) => s.id).sort()).toEqual(['s0', 's20', 's21']);
  });

  test('a speech mark over who comes to the player, an angry one over at most three hostile', () => {
    const list = [at('s0', 1, { to: 'me', state: 'walk' }), at('s1', 2, { to: 'other', state: 'offer' }), ...[3, 4, 5, 6].map((x) => at(`s${x}`, x, { hostile: true, state: 'run' }))];
    expect(soukMarks(list, 'me')).toEqual([{ id: 's0', kind: 'speech' }, { id: 's3', kind: 'angry' }, { id: 's4', kind: 'angry' }, { id: 's5', kind: 'angry' }]);
  });
});

describe('the crowd on screen', () => {
  const busy = () => {
    const list = crowd();
    list[0] = at('s0', 0, { to: 'me', state: 'offer' });
    for (const i of [1, 2, 3]) list[i] = at(`s${i}`, i, { hostile: true, state: 'run' });
    return list;
  };

  test.each([
    [false, 40],
    [true, 25],
  ])('35 people stay within the extra draw calls (phone: %s)', (lite, limit) => {
    const scene = new THREE.Scene();
    const people = createSoukPeople(scene, { lite });
    people.update(busy(), 1 / 60, viewer, 'me');
    expect(draws(scene)).toBeGreaterThan(PEOPLE_BUDGET[lite ? 'lite' : 'full'].max);
    expect(draws(scene)).toBeLessThanOrEqual(limit);
    people.dispose();
    expect(scene.children).toEqual([]);
  });

  test('a mark shrinks as the camera comes up to it, so it never fills the screen', () => {
    const scene = new THREE.Scene();
    const people = createSoukPeople(scene, { lite: false });
    const size = (distance: number) => {
      people.update([at('s0', distance, { to: 'me', state: 'offer' })], 1 / 60, viewer, 'me');
      return scene.children.find((node): node is THREE.Sprite => (node as THREE.Sprite).isSprite && node.visible)!.scale.x;
    };
    expect(size(1)).toBeLessThan(size(8) / 3);
    expect(size(20)).toBe(size(8));
    people.dispose();
  });

  test('each figure is one skinned mesh standing on the ground, and leaves when out of range', () => {
    const scene = new THREE.Scene();
    const people = createSoukPeople(scene, { lite: false });
    people.update([at('s0', 2, { yaw: 1 })], 1 / 60, viewer, 'me');
    const figure = scene.getObjectByName('person-s0')!;
    const meshes: THREE.Object3D[] = [];
    figure.traverse((node) => void ((node as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(node)));
    expect(meshes).toHaveLength(1);
    expect(figure.position.y).toBeCloseTo(0);
    expect(figure.rotation.y).toBe(1);
    people.update([at('s0', 90)], 1 / 60, viewer, 'me');
    expect(scene.getObjectByName('person-s0')?.visible ?? false).toBe(false);
    people.dispose();
  });
});
