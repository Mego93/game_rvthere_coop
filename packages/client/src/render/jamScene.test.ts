import { JAM_RIAD, JAM_STREET, JAM_STREET_SOLIDS, getCourse, jamFloor, quarterInside } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { courseModelKeys } from './courseModels';
import { ARGUMENT, JAM_ATTENDANT, bubbleHeight, createJamPeople } from './jamPeople';
import { ORANGES, createJamScene, jamPropMesh, withFlankers } from './jamScene';
import { SCREEN_NAMES } from './laptopScreens';
import { buildQuarter } from './quarterScene';
import { RIAD_DOOR, RIAD_SIGN, createRiadFront } from './riadFront';

beforeAll(() => {
  const context = new Proxy({}, { get: () => () => ({ addColorStop: vi.fn() }) });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});
afterAll(() => vi.unstubAllGlobals());

const eye = (x: number, z: number) => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, jamFloor(x, z) + 2, z);
  return camera;
};

describe('the street by day', () => {
  test('the works are gone, their way is asphalt, and no block stands on the riad', () => {
    const night = buildQuarter();
    const jam = buildQuarter(true);
    const ids = (build: typeof night) => [...build.kit.bounds.values()].map((b) => (b as unknown as { id: string }).id);
    expect(ids(night).some((id) => id.startsWith('works'))).toBe(true);
    expect(ids(jam).some((id) => id.startsWith('works'))).toBe(false);
    expect(ids(jam)).toContain('new-street');
    const paint = [...jam.kit.bounds.values()].find((b) => (b as unknown as { id: string }).id === 'new-street')!;
    for (const x of [paint.box.min.x, paint.box.max.x]) expect(quarterInside(JAM_STREET, x, 0)).toBe(true);
  });

  test('the jam fetches its own models and not the roadworks', () => {
    const keys = courseModelKeys('jam', []);
    for (const key of ['wed.banana', 'wed.umbrella', 'wed.delivery-scooter', 'wed.fruit-cart', 'decor.stall', 'quarter.car-minivan']) expect(keys).toContain(key);
    expect(keys.filter((key) => key.startsWith('decor.works.'))).toEqual([]);
  });

  test.each([false, true])('the scene builds and runs (lite %s)', (lite) => {
    const scene = createJamScene(getCourse('jam'), { lite, flat: true });
    const traffic = withFlankers([{ id: 'a', kind: 'car', x: 43, y: 0, z: 240, yaw: 0, speed: 0 }]);
    scene.update({ camera: eye(43, 20), now: 1, parked: false, signal: null, open: [false, false, false], traffic });
    const oranges = scene.group.getObjectByName('oranges') as THREE.InstancedMesh;
    expect(oranges.count).toBe(ORANGES[lite ? 'lite' : 'full']);
    expect(oranges.visible).toBe(true);
    const reflections = scene.group.getObjectByName('reflections') as THREE.InstancedMesh;
    expect(reflections.count).toBeGreaterThan(0);
    expect(scene.group.getObjectByName('riad-front')).toBeDefined();
    expect(scene.group.getObjectByName('quarter-sky')).toBeUndefined();
    // Cleared, the way through the cart is swept of its fruit.
    const near = () => {
      const m = new THREE.Matrix4();
      return Array.from({ length: oranges.count }, (_, i) => (oranges.getMatrixAt(i, m), new THREE.Vector3().setFromMatrixPosition(m))).filter((p) => Math.abs(p.x - 40) < 1.45).length;
    };
    const before = near();
    for (let t = 1.1; t < 5; t += 0.1) scene.update({ camera: eye(43, 20), now: t, parked: false, signal: null, open: [false, true, false] });
    expect(near()).toBeLessThan(before / 3);
    scene.dispose();
  });

  test('the fixed vehicles of the three blockages are added to the traffic', () => {
    const list = withFlankers([]);
    expect(list).toHaveLength(6);
    expect(list.filter((v) => v.kind === 'carriage')).toHaveLength(1);
    expect(list.every((v) => v.speed === 0)).toBe(true);
  });

  test('only the scooter and the cart have their own look', () => {
    expect(jamPropMesh('jam-crate-0')).toBeNull();
    expect(jamPropMesh('unknown')).toBeNull();
  });
});

describe('what narrows the streets', () => {
  test('every bollard of the layout is drawn on its spot, and only those near are', () => {
    const scene = createJamScene(getCourse('jam'), { lite: true, flat: true });
    const rows = scene.group.getObjectByName('jam-bollards')!.children as THREE.InstancedMesh[];
    const m = new THREE.Matrix4();
    const drawn = rows.flatMap((row) => Array.from({ length: row.count }, (_, i) => (row.getMatrixAt(i, m), new THREE.Vector3().setFromMatrixPosition(m))));
    const solids = JAM_STREET_SOLIDS.filter((s) => s.key === 'jam.bollard');
    expect(drawn).toHaveLength(solids.length);
    for (const s of solids) expect(drawn.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 0.01)).toBe(true);
    scene.update({ camera: eye(43, 20), now: 1, parked: false, signal: null, open: [false, false, false] });
    const shown = rows.filter((row) => row.visible);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(rows.length / 2);
    scene.dispose();
  });

  test('a stall or a car stands on each spot of the strip', () => {
    const scene = createJamScene(getCourse('jam'), { lite: false, flat: true });
    const strip = JAM_STREET_SOLIDS.filter((s) => s.key !== 'jam.bollard');
    const spots = scene.group.userData.strip as { x: number; z: number; key: string }[];
    expect(spots).toHaveLength(strip.length);
    const parts = () => {
      const found: THREE.Object3D[] = [];
      scene.group.getObjectByName('jam-strip')!.traverse((o) => void ((o as THREE.Mesh).isMesh && found.push(o)));
      return found;
    };
    const look = (z: number) => scene.update({ camera: eye(43, z), now: 1, parked: false, signal: null, open: [false, false, false] });
    look(300);
    expect(parts().filter((o) => o.visible)).toHaveLength(0);
    look(12);
    expect(parts().filter((o) => o.visible).length).toBeGreaterThan(0);
    for (const s of strip) expect(spots.some((p) => p.key === s.key && p.x === s.x && p.z === s.z)).toBe(true);
    scene.dispose();
  });
});

describe('the riad and the people', () => {
  test('light off the pool moves on the courtyard walls', () => {
    const riad = createRiadFront({ lite: true });
    const light = riad.group.getObjectByName('pool-light') as THREE.Group;
    expect(light.children.length).toBeGreaterThan(0);
    const offset = () => ((light.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).map?.offset.toArray();
    riad.update(1);
    const before = offset();
    riad.update(2);
    if (before) expect(offset()).not.toEqual(before);
    expect(riad.group.getObjectByName('court-lantern')).toBeDefined();
    riad.dispose();
  });

  test('the front stays on its plot and the pavement before it, with its doorway clear', () => {
    const riad = createRiadFront({ lite: true });
    const box = new THREE.Box3().setFromObject(riad.group);
    expect(box.min.x).toBeGreaterThan(JAM_RIAD.x0 - 1.1);
    expect(box.max.x).toBeLessThan(JAM_RIAD.x1 + 0.1);
    expect(box.min.z).toBeGreaterThan(JAM_RIAD.z0 - 0.1);
    expect(box.max.z).toBeLessThan(JAM_RIAD.z1 + 0.1);
    // Along the line of sight through the door nothing stands in the first 1.3 m.
    riad.group.updateMatrixWorld(true);
    const from = new THREE.Vector3(JAM_RIAD.x0 - 3, riad.group.position.y + 1.6, -94);
    const hit = new THREE.Raycaster(from, new THREE.Vector3(1, 0, 0)).intersectObject(riad.group, true)[0];
    expect(hit?.distance ?? Infinity).toBeGreaterThan(4.3);
    expect(RIAD_DOOR.half * 2).toBeGreaterThanOrEqual(2.2);
    riad.dispose();
  });

  test('the two drivers face each other and step aside once it is settled; the attendant waits by the door', () => {
    const course = getCourse('jam');
    const people = createJamPeople(course);
    const camera = eye(-10, -30);
    people.update({ camera, now: 1, settled: false, parked: false });
    const [a, b] = ['driver-0', 'driver-1'].map((name) => people.group.getObjectByName(name)!);
    expect(a!.position.distanceTo(b!.position)).toBeCloseTo(1.6, 1);
    people.update({ camera, now: 2, settled: true, parked: false });
    expect(a!.position.distanceTo(b!.position)).toBeGreaterThan(9);
    people.update({ camera: eye(-58, -92), now: 3, settled: true, parked: false });
    const attendant = people.group.getObjectByName('attendant')!;
    expect([attendant.position.x, attendant.position.z]).toEqual([JAM_ATTENDANT.x, JAM_ATTENDANT.z]);
    people.dispose();
  });

  test('a driver\'s words stand tall enough to be read from the distance they are seen at', () => {
    // The bubble's height as an angle of sight: its two rows of words are then 12 pixels or more on a phone at 15 m.
    for (const away of [5, 10, 15, 20]) expect(bubbleHeight(away) / away).toBeGreaterThanOrEqual(0.12);
    // Near the eye it never takes a larger share of the screen than further off.
    for (const away of [0.5, 1, 2, 4]) expect(bubbleHeight(away) / away).toBeLessThanOrEqual(0.13 + 1e-9);
    expect(bubbleHeight(60)).toBeLessThanOrEqual(2.6);
  });

  test('no brand is named in any of the words', () => {
    const words = [...ARGUMENT, ...SCREEN_NAMES, RIAD_SIGN].join(' ').toLowerCase();
    expect(words).not.toMatch(/nutella|nestl|vespa|apple|google|netflix|youtube|tiktok|cola|uber|airbnb/);
  });
});

describe('the fixed carriage beside the argument', () => {
  test('comes before the traffic, so that a phone\'s few drivers reach it', () => {
    const list = withFlankers([{ id: 'a', kind: 'scooter', x: 43, y: 0, z: 240, yaw: 0, speed: 0 }]);
    expect(list[list.length - 1]!.id).toBe('a');
    expect(list[0]!.id).toBe('flank-0-0');
  });
});
