import { CHARACTER_IDS, getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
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

// The full scene takes minutes to build, so the tests share one.
let shared: ReturnType<typeof createVillaScene> | undefined;
const scene = () => (shared ??= createVillaScene(getCourse('villa')));
afterAll(() => shared?.dispose());

const figuresOf = (group: THREE.Group) => group.children.filter((child) => child.getObjectByName('pelvis'));
const where = (root: THREE.Object3D, name: string) => {
  root.updateMatrixWorld(true);
  return root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
};

test('absent friends sit on the couch, hands at the laptop on their laps, and leave when someone plays them', () => {
  const villa = scene();
  const args = { feet: null, night: false };
  villa.update({ ...args, absent: ['sounile', 'huu'], now: 1 });
  villa.update({ ...args, absent: ['sounile', 'huu'], now: 1.5 });
  const [first] = figuresOf(villa.group);
  expect(figuresOf(villa.group)).toHaveLength(2);
  const seat = seatFor('sounile', CHARACTER_IDS);
  expect(first!.position.x).toBe(seat.x);
  // The hips rest at the sofa's seat, about 0.5 above the floor, facing into the U.
  expect(where(first!, 'pelvis').y - seat.y).toBeGreaterThan(0.45);
  expect(where(first!, 'pelvis').y - seat.y).toBeLessThan(0.6);
  const knee = where(first!, 'calf_r').sub(where(first!, 'pelvis'));
  expect(knee.x * -Math.sin(seat.yaw) + knee.z * -Math.cos(seat.yaw)).toBeGreaterThan(0);
  const laptop = first!.children.at(-1)!;
  const keys = new THREE.Box3().setFromObject(laptop).getCenter(new THREE.Vector3());
  for (const hand of ['hand_r', 'hand_l']) expect(where(first!, hand).distanceTo(keys)).toBeLessThan(0.3);
  // Far from the house nobody can see them, so they are not drawn.
  villa.update({ ...args, feet: { x: 0, y: 0, z: 28 }, absent: ['sounile', 'huu'], now: 1.6 });
  expect(figuresOf(villa.group).map((figure) => figure.visible)).toEqual([false, false]);
  villa.update({ ...args, feet: { x: -8, y: 0, z: -6 }, absent: ['sounile', 'huu'], now: 1.7 });
  expect(figuresOf(villa.group).map((figure) => figure.visible)).toEqual([true, true]);
  const skeleton = vi.spyOn((first!.getObjectByName('solid') as THREE.SkinnedMesh).skeleton, 'dispose');
  villa.update({ ...args, absent: ['huu'], now: 2 });
  expect(figuresOf(villa.group)).toHaveLength(1);
  expect(skeleton).toHaveBeenCalled();
}, 600_000);

test('every surface that is lit at night is still drawn with its own material after the merge', () => {
  const villa = scene();
  villa.update({ feet: null, night: true, absent: [], now: 3 });
  for (const [name, , strength] of NIGHT_LIT) {
    const mesh = villa.group.getObjectByName(`villa-${name}`) as THREE.Mesh | undefined;
    expect(mesh, name).toBeDefined();
    expect((mesh!.material as THREE.MeshStandardMaterial).emissiveIntensity, name).toBe(strength);
  }
}, 600_000);

test('rain darkens the stone round the pool and makes it glossy, and dry weather brings it back', () => {
  const villa = scene();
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
}, 600_000);

test('bakes the rooms: dim under the sofa, bright in the open floor, and lit differently at night', () => {
  const villa = scene();
  const floor = () => villa.group.getObjectByName('villa-floorLiving') as THREE.Mesh;
  const at = (x: number, z: number) => {
    const position = floor().geometry.getAttribute('position');
    const colour = floor().geometry.getAttribute('color');
    let [best, value] = [Infinity, 0];
    for (let i = 0; i < position.count; i++) {
      const d = Math.hypot(position.getX(i) - x, position.getZ(i) - z);
      if (position.getY(i) > 0.04 && d < best) [best, value] = [d, colour.getX(i)];
    }
    expect(best).toBeLessThan(0.45);
    return value;
  };
  villa.update({ feet: null, absent: [], now: 4, night: false });
  const day = at(-8.5, -3.2);
  expect(at(-8.5, -9.2)).toBeLessThan(0.75 * day);
  expect((floor().material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
  villa.update({ feet: null, absent: [], now: 5, night: true });
  expect(at(-8.5, -3.2)).not.toBeCloseTo(day, 3);
}, 600_000);

test('shows daylight in the windows by day, a warm sky at sunset and a dark blue one at night', () => {
  const villa = scene();
  const material = (name: string) => (villa.group.getObjectByName(name) as THREE.Mesh).material as THREE.MeshStandardMaterial;
  // What the window gives: its picture where there is a canvas, else the sky's own tone.
  const look = () => [material('villa-daylight').emissiveMap, material('villa-daylight').emissive.getHex()] as const;
  const at = (now: number, night: boolean, sunset = false) => {
    villa.update({ feet: null, absent: [], now, night, sunset });
    return { view: look(), holes: material('villa-strip').emissive.clone() };
  };
  const [day, evening, night] = [at(6, false), at(7, false, true), at(8, true)];
  expect(new Set([day, evening, night].map(({ view }) => view[0] ?? view[1])).size).toBe(3);
  expect(day.holes.g).toBeGreaterThan(day.holes.r);
  expect(evening.holes.r).toBeGreaterThan(evening.holes.b);
  expect(night.holes.b).toBeGreaterThan(night.holes.r);
  expect(night.holes.b).toBeLessThan(day.holes.b * 0.4);
}, 600_000);

test('the gym pavilion is lit by day and warmly at sunset, and the sun gets in', () => {
  const villa = scene();
  const mesh = (name: string) => villa.group.getObjectByName(`villa-${name}`) as THREE.Mesh;
  // The linear brightness a surface has with no light on it at all.
  const own = (name: string) => {
    const material = mesh(name).material as THREE.MeshStandardMaterial;
    const light = material.emissive.clone().multiplyScalar(material.emissiveIntensity);
    return { light, level: 0.2126 * light.r + 0.7152 * light.g + 0.0722 * light.b, albedo: material.color.clone() };
  };
  for (const sunset of [false, true]) {
    villa.update({ feet: null, absent: [], now: sunset ? 20 : 10, night: false, sunset });
    for (const name of ['gymBoards', 'gymFloor', 'gymMirror']) expect(own(name).level, `${name} ${sunset}`).toBeGreaterThan(0.12);
    if (sunset) expect(own('gymBoards').light.r / own('gymBoards').light.b).toBeGreaterThan(2);
  }
  expect(mesh('gymRoof').castShadow).toBe(false);
  // Lamps hang inside, under the roof.
  const lamps = mesh('lamp').geometry.getAttribute('position');
  let inside = 0;
  for (let i = 0; i < lamps.count; i++) if (lamps.getX(i) > 20 && lamps.getX(i) < 32 && lamps.getZ(i) > 11 && lamps.getZ(i) < 20 && lamps.getY(i) > 2) inside += 1;
  expect(inside).toBeGreaterThan(0);
  villa.update({ feet: null, absent: [], now: 30, night: false });
});

test('shows no sign from the sofa on demo night', () => {
  const { group, update } = scene();
  const board = getCourse('villa').spots!.find((spot) => spot.kind === 'board')!;
  const args = { feet: { ...board.pos }, absent: [], now: 0, night: false };
  update(args);
  expect(group.getObjectByName('marker-board')!.visible).toBe(true);
  update({ ...args, seated: true });
  expect(group.getObjectByName('marker-board')!.visible).toBe(false);
});
