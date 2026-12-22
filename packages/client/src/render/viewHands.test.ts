import { ITEM_KINDS, type ItemKind, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import type { ModelKey } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';
import { ITEM_MODEL_KEYS } from './propMesh';
import { armColours, createViewHands, heldBy, RECOIL_SECONDS, recoilAt } from './viewHands';

const loaded = new Map<string, THREE.Group>();
vi.mock('./models', async (original) => ({
  ...(await original<typeof import('./models')>()),
  hasModel: (key: string) => loaded.has(key),
  instantiate: (key: string) => loaded.get(key)?.clone() ?? null,
}));

beforeAll(async () => {
  for (const key of ['view.arms', 'prop.gun', ...Object.values(ITEM_MODEL_KEYS)]) loaded.set(key, await loadManifestModel(key as ModelKey));
});

const me = (over: Partial<PlayerSnapshot> = {}) => ({ seat: null, downed: null, hands: null, hold: null, inventory: [null, null, null], slot: 0, ...over }) as unknown as PlayerSnapshot;
const view = { firstPerson: true, golf: false };

test('the hands are hidden in third person, seated, downed and in golf', () => {
  const armed = me({ gun: true });
  expect(heldBy(armed, view)).toBe('gun');
  expect(heldBy(armed, { firstPerson: false, golf: false })).toBeNull();
  expect(heldBy(armed, { firstPerson: true, golf: true })).toBeNull();
  expect(heldBy(me({ gun: true, seat: 'driver' }), view)).toBeNull();
  expect(heldBy(me({ gun: true, downed: 12 }), view)).toBeNull();
  expect(heldBy(undefined, view)).toBeNull();
});

test('the gun, else the selected item, else empty; the item while it is being used; empty while carrying a crate', () => {
  const inventory: PlayerSnapshot['inventory'] = ['jerrycan', null, 'kokeZero'];
  expect(heldBy(me({ inventory }), view)).toBe('jerrycan');
  expect(heldBy(me({ inventory, slot: 1 }), view)).toBe('empty');
  expect(heldBy(me({ inventory, slot: 2, gun: true }), view)).toBe('gun');
  expect(heldBy(me({ inventory, slot: 2, gun: true, hold: { action: 'useItem', targetId: 'p1', progress: 0.4 } }), view)).toBe('kokeZero');
  expect(heldBy(me({ gun: true, hands: 'hook' }), view)).toBe('gun');
  expect(heldBy(me({ gun: true, hands: 'crate-1' }), view)).toBe('empty');
});

test('the recoil lasts 0.12 s and is at its height half way', () => {
  expect(RECOIL_SECONDS).toBe(0.12);
  expect(recoilAt(0)).toBe(0);
  expect(recoilAt(0.06)).toBeCloseTo(1, 9);
  expect(recoilAt(0.11)).toBeGreaterThan(0);
  expect(recoilAt(0.12)).toBe(0);
  expect(recoilAt(5)).toBe(0);
});

test('the sleeves take the top colour, and a tee leaves the forearms bare', () => {
  expect(armColours({ skin: '#111111', top: '#222222', outfit: 'jacket' })).toEqual(['#111111', '#ffffff', '#222222', '#222222']);
  expect(armColours({ skin: '#111111', top: '#222222', outfit: 'tee' })).toEqual(['#111111', '#ffffff', '#222222', '#111111']);
});

const drawn = (root: THREE.Object3D) => {
  let calls = 0;
  let visible = 0;
  root.updateMatrixWorld(true);
  root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    visible += 1;
    calls += Array.isArray(mesh.material) ? mesh.material.length : 1;
    expect(mesh.castShadow).toBe(false);
  });
  return { calls, visible };
};

test('every hold takes at most 3 draw calls, and a hidden hold draws nothing', () => {
  const hands = createViewHands()!;
  hands.setLook({ skin: '#d9a877', top: '#1b1b1f', outfit: 'tee' });
  for (const held of ['gun', 'empty', ...(Object.keys(ITEM_KINDS) as ItemKind[]).filter((kind) => kind !== 'gun')] as const) {
    hands.update(held, { x: 0, z: 0 }, 0.016);
    expect(hands.group.visible).toBe(true);
    const { calls } = drawn(hands.group);
    expect(calls, held).toBeLessThanOrEqual(3);
    expect(calls, held).toBeGreaterThanOrEqual(2);
  }
  hands.update(null, null, 0.016);
  expect(hands.group.visible).toBe(false);
});

test('the gun sits at the grip of the arms, muzzle ahead of the camera and in front of the eye', () => {
  const hands = createViewHands()!;
  hands.update('gun', { x: 0, z: 0 }, 0.016);
  hands.group.updateMatrixWorld(true);
  const gun = new THREE.Box3().setFromObject(hands.group.getObjectByName('view-gun')!);
  const right = new THREE.Box3().setFromObject(hands.group.getObjectByName('arm-right')!);
  expect(gun.intersectsBox(right)).toBe(true);
  expect(gun.max.z).toBeLessThan(-0.1);
  expect(gun.getCenter(new THREE.Vector3()).x).toBeGreaterThan(0);
});

test('each arm is painted: sleeves, skin and a bare forearm in a tee', () => {
  const colourCount = (outfit: 'tee' | 'jacket') => {
    const hands = createViewHands()!;
    hands.setLook({ skin: '#ff0000', top: '#0000ff', outfit });
    const geometry = (hands.group.getObjectByName('arm-right') as THREE.Mesh).geometry;
    const colour = geometry.getAttribute('color');
    let red = 0;
    for (let i = 0; i < colour.count; i++) if (colour.getX(i) > 1 && colour.getZ(i) === 0) red += 1;
    return red;
  };
  const jacket = colourCount('jacket');
  expect(jacket).toBeGreaterThan(100);
  expect(colourCount('tee')).toBeGreaterThan(jacket + 100);
});

test('a shot kicks the hands for 0.12 s, and the walk sway stops with sway off', () => {
  const hands = createViewHands()!;
  expect(hands.sway).toBe(true);
  const kick = () => hands.group.children[0]!;
  hands.update('gun', { x: 0, z: 0 }, 0.016);
  const rest = kick().position.clone();
  hands.shot();
  hands.update('gun', { x: 0, z: 0 }, 0.06);
  expect(kick().position.z).toBeGreaterThan(rest.z + 0.03);
  expect(kick().rotation.x).toBeGreaterThan(0.1);
  hands.update('gun', { x: 0, z: 0 }, 0.07);
  expect(kick().position.distanceTo(rest)).toBeLessThan(1e-9);
  const walk = (sway: boolean) => {
    const walking = createViewHands({ sway })!;
    let moved = 0;
    for (let i = 0; i < 40; i++) {
      walking.update('gun', { x: 0, z: -i * 0.07 }, 0.016);
      moved = Math.max(moved, walking.group.children[0]!.position.distanceTo(rest));
    }
    return moved;
  };
  expect(walk(true)).toBeGreaterThan(0.005);
  expect(walk(false)).toBeLessThan(1e-9);
});

test('no hands without the arms model', () => {
  const arms = loaded.get('view.arms')!;
  loaded.delete('view.arms');
  expect(createViewHands()).toBeNull();
  loaded.set('view.arms', arms);
});
