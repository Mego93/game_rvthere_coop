import { ENEMY_HALF, type EnemySnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { createEnemyMeshes } from './enemyMeshes';
import { ENEMY_LOOKS, enemyOutfit, enemyWeapon } from './enemyOutfits';
import type { HumanPart } from './humanRig';
import type { ModelKey } from './modelManifest';
import { loadHumanSources, loadManifestModel } from './modelTestHelper';
import type { HumanSources } from './models';

const loaded = vi.hoisted(() => ({ sources: null as unknown, models: new Map<string, unknown>() }));
vi.mock('./models', async (original) => ({
  ...(await original<typeof import('./models')>()),
  humanSources: () => loaded.sources as HumanSources,
  hasModel: (key: string) => loaded.models.has(key),
  instantiate: (key: string) => (loaded.models.get(key) as THREE.Group | undefined)?.clone() ?? null,
}));

beforeAll(async () => {
  loaded.sources = await loadHumanSources();
  for (const key of ['enemy.knife', 'enemy.karambit', 'enemy.vest', 'enemy.skimask'] as ModelKey[]) loaded.models.set(key, await loadManifestModel(key));
});

const enemy = (id: number): EnemySnapshot => ({ id, x: 0, y: ENEMY_HALF.y, z: 0, yaw: 0, state: 'idle' });
const figureOf = (id: number) => {
  const scene = new THREE.Scene();
  const meshes = createEnemyMeshes(scene);
  meshes.update([enemy(id)], 0.05);
  const figure = scene.children[0]!;
  figure.updateMatrixWorld(true);
  return figure;
};
const parts = (figure: THREE.Object3D) => {
  const names: string[] = [];
  figure.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) names.push(...(mesh.geometry.userData.parts as HumanPart[]).map((part) => part.part));
  });
  return names;
};
const meshCount = (figure: THREE.Object3D) => {
  let count = 0;
  figure.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) count += 1;
  });
  return count;
};
const centre = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());
const bone = (figure: THREE.Object3D, name: string) => figure.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());

test('the outfit goes by id, three in turn', () => {
  expect([0, 1, 2, 3, 4, 5].map(enemyOutfit)).toEqual(['jacket', 'vest', 'hoodie', 'jacket', 'vest', 'hoodie']);
  expect(enemyWeapon('vest')).toBe('karambit');
  expect(enemyWeapon('jacket')).toBe('knife');
  expect(enemyWeapon('hoodie')).toBe('knife');
});

test('jacket: beanie and bandana, a combat knife, nothing else worn', () => {
  const figure = figureOf(0);
  expect(parts(figure)).toEqual(expect.arrayContaining(['outfit-jacket', 'hat-beanie', 'bandana']));
  expect(figure.getObjectByName('held-knife')).toBeDefined();
  expect(figure.getObjectByName('worn-enemy.vest')).toBeUndefined();
  expect(meshCount(figure)).toBeLessThanOrEqual(3);
});

test('vest: plate vest on the chest, ski mask over the head, a karambit, no hair or beard', () => {
  const figure = figureOf(1);
  const names = parts(figure);
  expect(names).toContain('outfit-sweater');
  expect(names.filter((name) => name.startsWith('hair') || name === 'beard' || name.startsWith('hat'))).toEqual([]);
  expect(figure.getObjectByName('held-karambit')).toBeDefined();
  const vest = figure.getObjectByName('worn-enemy.vest')!;
  const mask = figure.getObjectByName('worn-enemy.skimask')!;
  expect(vest.parent!.name).toBe('spine_03');
  expect(mask.parent!.name).toBe('Head');
  // At the player's height: the mask round the head, the vest between the hips and the neck.
  expect(centre(mask).distanceTo(bone(figure, 'Head'))).toBeLessThan(0.16);
  expect(centre(vest).y).toBeGreaterThan(bone(figure, 'pelvis').y);
  expect(centre(vest).y).toBeLessThan(bone(figure, 'neck_01').y);
  // Body, small parts, blade and at most two worn pieces.
  expect(meshCount(figure)).toBeLessThanOrEqual(5);
});

test('hoodie: cap, a scarf round the neck and a knife', () => {
  const figure = figureOf(2);
  expect(parts(figure)).toEqual(expect.arrayContaining(['outfit-hoodie', 'hat-cap']));
  const scarf = figure.getObjectByName('scarf')!;
  expect(centre(scarf).distanceTo(bone(figure, 'neck_01'))).toBeLessThan(0.15);
  expect(figure.getObjectByName('held-knife')).toBeDefined();
  expect(meshCount(figure)).toBeLessThanOrEqual(4);
  expect(ENEMY_LOOKS.hoodie.hat).toBe('cap');
});
