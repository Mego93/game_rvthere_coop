import { CHARACTER_IDS, getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { loadHumanSources } from './modelTestHelper';
import type { HumanSources } from './models';
import { NIGHT_LIT } from './villaMaterials';
import { createVillaScene } from './villaScene';
import { seatFor } from './villaLayout';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
// Only the laptop model is there, as a small box.
vi.mock('./models', async (original) => ({
  ...(await original<typeof import('./models')>()),
  humanSources: () => loaded.sources as HumanSources | null,
  hasModel: (key: string) => key === 'villa.laptop',
  instantiate: () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), new THREE.MeshStandardMaterial())),
}));

beforeAll(async () => {
  const context = new Proxy({}, { get: () => vi.fn() });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  loaded.sources = await loadHumanSources();
});

const figuresOf = (group: THREE.Group) => group.children.filter((child) => child.getObjectByName('pelvis'));
const where = (root: THREE.Object3D, name: string) => {
  root.updateMatrixWorld(true);
  return root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
};

test('absent friends sit on the couch, hands at the laptop on their laps, and leave when someone plays them', () => {
  const villa = createVillaScene(getCourse('villa')!);
  const args = { feet: null, night: false };
  villa.update({ ...args, absent: ['sounile', 'huu'], now: 1 });
  villa.update({ ...args, absent: ['sounile', 'huu'], now: 1.5 });
  const [first] = figuresOf(villa.group);
  expect(figuresOf(villa.group)).toHaveLength(2);
  const seat = seatFor('sounile', CHARACTER_IDS);
  expect(first!.position.x).toBe(seat.x);
  // The hips rest at the couch's seat, about 0.5 above the floor, facing +z into the room.
  expect(where(first!, 'pelvis').y - seat.y).toBeGreaterThan(0.45);
  expect(where(first!, 'pelvis').y - seat.y).toBeLessThan(0.6);
  expect(where(first!, 'calf_r').z).toBeGreaterThan(where(first!, 'pelvis').z);
  const laptop = first!.children.at(-1)!;
  const keys = new THREE.Box3().setFromObject(laptop).getCenter(new THREE.Vector3());
  for (const hand of ['hand_r', 'hand_l']) expect(where(first!, hand).distanceTo(keys)).toBeLessThan(0.3);
  const skeleton = vi.spyOn((first!.getObjectByName('solid') as THREE.SkinnedMesh).skeleton, 'dispose');
  villa.update({ ...args, absent: ['huu'], now: 2 });
  expect(figuresOf(villa.group)).toHaveLength(1);
  expect(skeleton).toHaveBeenCalled();
  villa.dispose();
}, 30_000);

test('every surface that is lit at night is still drawn with its own material after the merge', () => {
  const villa = createVillaScene(getCourse('villa')!);
  villa.update({ feet: null, night: true, absent: [], now: 1 });
  for (const [name, , strength] of NIGHT_LIT) {
    const mesh = villa.group.getObjectByName(`villa-${name}`) as THREE.Mesh | undefined;
    expect(mesh, name).toBeDefined();
    expect((mesh!.material as THREE.MeshStandardMaterial).emissiveIntensity, name).toBe(strength);
  }
  villa.dispose();
}, 30_000);

test('rain darkens the stone round the pool and makes it glossy, and dry weather brings it back', () => {
  const villa = createVillaScene(getCourse('villa'));
  const paving = () => {
    let found: THREE.MeshStandardMaterial | null = null;
    villa.group.traverse((object) => {
      if (object.name === 'villa-paving') found = (object as THREE.Mesh).material as THREE.MeshStandardMaterial;
    });
    return found! as THREE.MeshStandardMaterial;
  };
  const args = { feet: null, absent: [], night: false };
  villa.update({ ...args, now: 1 });
  const dry = { colour: paving().color.getHex(), roughness: paving().roughness };
  villa.update({ ...args, now: 2, rain: true });
  expect(paving().roughness).toBeLessThan(0.3);
  expect(paving().color.r).toBeLessThan(new THREE.Color(dry.colour).r);
  villa.update({ ...args, now: 3, rain: false });
  expect({ colour: paving().color.getHex(), roughness: paving().roughness }).toEqual(dry);
  villa.dispose();
}, 30_000);
