import { ITEM_KINDS, type ItemKind, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { lookFor } from './humanRig';
import type { ModelKey } from './modelManifest';
import { loadManifestModel } from './modelTestHelper';
import { ITEM_MODEL_KEYS } from './propMesh';
import { armColours, createHandsFeed, createViewHands, heldBy, RECOIL_SECONDS, recoilAt } from './viewHands';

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

test('a tee draws slimmer forearms, and a jacket gets the sleeves back', () => {
  const hands = createViewHands()!;
  const geometry = (hands.group.getObjectByName('arm-right') as THREE.Mesh).geometry;
  // The skin's area over the forearm: a slimmer arm has less of it.
  const forearm = () => {
    const at = geometry.getAttribute('position');
    const part = geometry.getAttribute('_part');
    const index = geometry.getIndex()!;
    let area = 0;
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      if (corners.some((corner) => part.getX(corner) !== 3)) continue;
      const [a, b, c] = corners.map((corner) => new THREE.Vector3().fromBufferAttribute(at, corner));
      area += new THREE.Triangle(a, b, c).getArea();
    }
    return area;
  };
  const look = { skin: '#d9a877', top: '#1b1b1f' };
  hands.setLook({ ...look, outfit: 'jacket' });
  const sleeved = forearm();
  hands.setLook({ ...look, outfit: 'tee' });
  expect(forearm()).toBeLessThan(sleeved * 0.95);
  hands.setLook({ ...look, outfit: 'jacket' });
  expect(forearm()).toBeCloseTo(sleeved, 9);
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

test('the barrel\'s line meets the crosshair\'s line at 15-20 m and reads as aimed there, not across the view', () => {
  const hands = createViewHands()!;
  hands.update('gun', { x: 0, z: 0 }, 0.016);
  hands.group.updateMatrixWorld(true);
  const gun = hands.group.getObjectByName('view-gun')!;
  // Two points on the suppressor's axis, in the gun model's own frame: bottom-centred, muzzle +z.
  const muzzle = gun.localToWorld(new THREE.Vector3(0, 0.143, 0.2));
  const rear = gun.localToWorld(new THREE.Vector3(0, 0.143, 0.05));
  const direction = muzzle.clone().sub(rear).normalize();
  const at = muzzle.clone().addScaledVector(direction, (-17 - muzzle.z) / direction.z);
  expect(Math.hypot(at.x, at.y)).toBeLessThan(0.02);
  // On screen the barrel leans at most 40 degrees from upright.
  const screen = (p: THREE.Vector3) => new THREE.Vector2(p.x / -p.z, p.y / -p.z);
  const lean = screen(muzzle).sub(screen(rear));
  expect(Math.abs(Math.atan2(lean.x, lean.y)) * (180 / Math.PI)).toBeLessThan(40);
});

test('a tee leaves the hands where they are: only what was slimmed or tucked moves, and by little', () => {
  const hands = createViewHands()!;
  const geometry = (hands.group.getObjectByName('arm-right') as THREE.Mesh).geometry;
  const look = { skin: '#d9a877', top: '#1b1b1f' };
  hands.setLook({ ...look, outfit: 'jacket' });
  const sleeved = geometry.getAttribute('position').array.slice();
  hands.setLook({ ...look, outfit: 'tee' });
  const bare = geometry.getAttribute('position').array;
  const part = geometry.getAttribute('_part');
  let worst = 0;
  let still = 0;
  for (let i = 0; i < part.count; i++) {
    const moved = Math.hypot(bare[i * 3]! - sleeved[i * 3]!, bare[i * 3 + 1]! - sleeved[i * 3 + 1]!, bare[i * 3 + 2]! - sleeved[i * 3 + 2]!);
    worst = Math.max(worst, moved);
    if (part.getX(i) === 0 && moved < 1e-6) still += 1;
  }
  expect(worst).toBeLessThan(0.06);
  expect(still).toBeGreaterThan(600);
});

const standing = { pos: { x: 0, y: 0, z: 0 } };
const appearance = { characterId: 'karim', skin: 'default', top: 'default', hair: 'default', glasses: 'default', hat: 'none' } as unknown as Parameters<typeof lookFor>[0];

test('the look is set only when the local player\'s appearance changes', () => {
  const hands = createViewHands()!;
  const setLook = vi.spyOn(hands, 'setLook');
  const look = vi.fn(() => ({ skin: '#d9a877', top: '#1b1b1f', outfit: 'tee' as const }));
  const feed = createHandsFeed(hands, look);
  const local = me({ gun: true, ...standing });
  feed.update({ appearance }, local, true, false, 0.016);
  feed.update({ appearance }, local, true, false, 0.016);
  expect(look).toHaveBeenCalledTimes(1);
  expect(setLook).toHaveBeenCalledTimes(1);
  expect(hands.group.visible).toBe(true);
  feed.update({ appearance: { ...appearance, top: 'suit' } }, local, true, false, 0.016);
  expect(setLook).toHaveBeenCalledTimes(2);
  feed.update(undefined, undefined, true, false, 0.016);
  expect(setLook).toHaveBeenCalledTimes(2);
  expect(hands.group.visible).toBe(false);
});

test('the "Vehicle sway" option stills the hands\' walk sway, live in both directions', () => {
  const hands = createViewHands()!;
  const feed = createHandsFeed(hands, lookFor);
  let z = 0;
  const walk = () => {
    let moved = 0;
    let first: THREE.Vector3 | null = null;
    for (let i = 0; i < 40; i++) {
      z -= 0.07;
      feed.update(undefined, me({ gun: true, pos: { x: 0, y: 0, z } }), true, false, 0.016);
      const at = hands.group.children[0]!.position;
      first ??= at.clone();
      moved = Math.max(moved, at.distanceTo(first));
    }
    return moved;
  };
  expect(walk()).toBeGreaterThan(0.005);
  feed.setSway(false);
  expect(walk()).toBeLessThan(1e-9);
  feed.setSway(true);
  expect(walk()).toBeGreaterThan(0.005);
});

test('the feed does nothing without the arms model', () => {
  const feed = createHandsFeed(null, lookFor);
  expect(() => {
    feed.setSway(false);
    feed.update({ appearance }, me(standing), true, false, 0.016);
  }).not.toThrow();
});
