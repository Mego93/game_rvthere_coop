import { ENEMY_HALF, ENEMY_KNIFE_COOLDOWN, PLAYER_RADIUS, type EnemySnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { createEnemyMeshes } from './enemyMeshes';
import { ENEMY_LOOKS } from './enemyOutfits';
import type { HumanPart } from './humanRig';
import { loadHumanSources } from './modelTestHelper';
import type { HumanSources } from './models';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
// No held models; the human is absent unless a test loads it.
vi.mock('./models', () => ({ humanSources: () => loaded.sources as HumanSources | null, hasModel: () => false, instantiate: () => null, shadowed: (root: THREE.Object3D) => root }));

let sources: HumanSources;
beforeAll(async () => {
  sources = await loadHumanSources();
});
afterEach(() => {
  loaded.sources = null;
});

const enemy = (id: number, state: EnemySnapshot['state'] = 'run', over: Partial<EnemySnapshot> = {}): EnemySnapshot => ({ id, x: 3, y: 0.7, z: -8, yaw: 0.5, state, ...over });

test('step 39: a figure appears for each listed enemy with its feet on the ground under the hit box centre, facing its yaw, and goes when it is no longer listed', () => {
  const scene = new THREE.Scene();
  const meshes = createEnemyMeshes(scene);
  meshes.update([enemy(1), enemy(2, 'idle', { x: 9 })], 0.016);
  expect(scene.children).toHaveLength(2);
  const first = scene.children[0]!;
  expect(first.position.x).toBe(3);
  expect(first.position.y).toBeCloseTo(0.7 - ENEMY_HALF.y, 9);
  expect(first.position.z).toBe(-8);
  expect(first.rotation.y).toBe(0.5);
  meshes.update([enemy(2, 'idle', { x: 9 })], 0.016);
  expect(scene.children).toHaveLength(1);
  expect(scene.children[0]!.position.x).toBe(9);
  meshes.dispose();
  expect(scene.children).toHaveLength(0);
});

test('step 39: a slipping enemy lies down within the slip and a running one leans forward', () => {
  const scene = new THREE.Scene();
  const meshes = createEnemyMeshes(scene);
  meshes.update([enemy(1, 'run')], 0.016);
  const body = scene.children[0]!.children[0]!;
  expect(body.rotation.x).toBeLessThan(0);
  meshes.update([enemy(1, 'slip')], 0.016);
  for (let i = 0; i < 30; i++) meshes.update([enemy(1, 'slip')], 0.016);
  expect(body.rotation.x).toBeCloseTo(Math.PI / 2, 6);
  expect(body.position.y).toBeCloseTo(PLAYER_RADIUS, 6);
  for (let i = 0; i < 60; i++) meshes.update([enemy(1, 'run')], 0.016);
  expect(body.rotation.x).toBeLessThan(0);
  expect(body.position.y).toBe(0);
});

const skinned = (root: THREE.Object3D) => {
  const found: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node as THREE.SkinnedMesh);
  });
  return found;
};
const where = (root: THREE.Object3D, name: string) => {
  root.updateMatrixWorld(true);
  return root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
};
const humans = () => {
  loaded.sources = sources;
  const scene = new THREE.Scene();
  return { scene, meshes: createEnemyMeshes(scene) };
};
const run = (meshes: ReturnType<typeof createEnemyMeshes>, list: EnemySnapshot[], seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) meshes.update(list, 0.05);
};
// Id 3 wears the jacket.
const flat = (state: EnemySnapshot['state']) => enemy(3, state, { x: 0, y: ENEMY_HALF.y, z: 0, yaw: 0 });

test('rule 8: an enemy is the human in local dress, facing -z', () => {
  const { scene, meshes } = humans();
  run(meshes, [flat('idle')], 0.1);
  const figure = scene.children[0]!;
  const parts = skinned(figure).flatMap((mesh) => mesh.geometry.userData.parts as HumanPart[]);
  expect(parts.map((part) => part.part)).toEqual(expect.arrayContaining(['outfit-jacket', 'trousers', 'hat-beanie', 'bandana']));
  expect(parts.find((part) => part.part === 'outfit-jacket' && part.material === 'top')!.colour).toBe(ENEMY_LOOKS.jacket.top);
  expect(parts.find((part) => part.part === 'bandana')!.colour).toBe(ENEMY_LOOKS.jacket.bandana);
  expect(where(figure, 'ball_r').z).toBeLessThan(where(figure, 'foot_r').z);
  expect(where(figure, 'Head').y).toBeGreaterThan(1.1);
});

test('rule 8: a felled enemy ends on the ground, a slipping one is up again after the slip, and the attack strikes forward on the stab', () => {
  const { scene, meshes } = humans();
  run(meshes, [flat('idle')], 0.2);
  const figure = scene.children[0]!;
  run(meshes, [flat('slip')], 0.7);
  expect(where(figure, 'Head').y).toBeLessThan(0.4);
  run(meshes, [flat('slip')], 0.45);
  run(meshes, [flat('run')], 0.3);
  expect(where(figure, 'Head').y).toBeGreaterThan(0.9);
  meshes.update([flat('idle')], 0.3);
  run(meshes, [flat('attack')], 0.2);
  meshes.update([flat('attack')], ENEMY_KNIFE_COOLDOWN - 0.2);
  expect(where(figure, 'hand_r').z).toBeLessThan(-0.4);
});

test('an enemy that dies on the ground stays there instead of standing up to fall again', () => {
  const { scene, meshes } = humans();
  run(meshes, [flat('down')], 1);
  const figure = scene.children[0]!;
  for (let i = 0; i < 20; i++) {
    meshes.update([flat('dead')], 0.05);
    expect(where(figure, 'Head').y).toBeLessThan(0.4);
  }
});

test('each enemy has its own skeleton, freed when it goes', () => {
  const { scene, meshes } = humans();
  meshes.update([enemy(1, 'idle'), enemy(2, 'run')], 0.1);
  const [a, b] = scene.children.map((child) => skinned(child)[0]!);
  expect(a!.skeleton).not.toBe(b!.skeleton);
  const skeleton = vi.spyOn(a!.skeleton, 'dispose');
  const geometry = vi.spyOn(a!.geometry, 'dispose');
  meshes.update([enemy(2, 'run')], 0.1);
  expect(skeleton).toHaveBeenCalled();
  expect(geometry).not.toHaveBeenCalled();
});
