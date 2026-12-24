import { lightAt } from './villaBake';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { SCREEN_NAMES, createLaptopScreens } from './laptopScreens';
import { MODEL_MANIFEST } from './modelManifest';
import { ISHAN_PLACE, createBreakfast } from './villaBreakfast';
import { RAIN_INDOOR, createVillaRain, rainGain } from './villaRain';
import { applySlump, slumpAt } from './hungover';
import { WEDNESDAY_MODEL_NAMES } from './wednesdayModels';

const drawn = (root: THREE.Object3D) => {
  let meshes = 0;
  let triangles = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    meshes++;
    const g = o.geometry as THREE.BufferGeometry;
    triangles += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
  });
  return { meshes, triangles };
};

test('the rain is heard at 35 % inside the house and in full outside', () => {
  expect(RAIN_INDOOR).toBe(0.35);
  expect(rainGain({ x: -8, y: 0.2, z: -8 })).toBe(0.35);
  expect(rainGain({ x: 0, y: 0, z: 20 })).toBe(1);
  expect(rainGain(null)).toBe(1);
});

test('drops run down the upright faces of the windows only while it rains', () => {
  const pane = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.02).toNonIndexed());
  const rain = createVillaRain([pane], false);
  rain.update(0, false);
  expect(rain.group.visible).toBe(false);
  rain.update(1, true);
  expect(rain.group.visible).toBe(true);
  const streams = rain.group.getObjectByName('drops-running') as THREE.Mesh;
  // The pane's two faces, four triangles; its thin sides carry none.
  expect(streams.geometry.getAttribute('position').count).toBe(12);
  const before = (streams.material as THREE.MeshBasicMaterial).map?.offset.y;
  rain.update(2, true);
  if (before !== undefined) expect((streams.material as THREE.MeshBasicMaterial).map!.offset.y).not.toBe(before);
  expect(rain.group.getObjectByName('pool-rings')).toBeInstanceOf(THREE.InstancedMesh);
  rain.dispose();
});

test('the six screens are drawn four times a second, and only within 12 m', () => {
  expect(SCREEN_NAMES).toEqual(['villa zombie', 'slop villa', 'b roll', 'nestore', 'nsfw x technoguy', 'Lodgy Co-op']);
  const screens = createLaptopScreens();
  const near = { x: 0, y: 0, z: -18 };
  screens.update(0, { x: 0, y: 0, z: 0 });
  expect(screens.frames()).toBe(0);
  for (let t = 0; t < 1; t += 1 / 60) screens.update(10 + t, near);
  expect(screens.frames()).toBe(4);
  expect(screens.group.children).toHaveLength(6);
  screens.dispose();
});

test('breakfast is on the long table, the pizza at one place, within a small budget', () => {
  const breakfast = createBreakfast(false);
  const box = new THREE.Box3().setFromObject(breakfast.group);
  expect(box.min.x).toBeGreaterThan(-10.2);
  expect(box.max.x).toBeLessThan(-6.8);
  expect(box.min.z).toBeGreaterThan(-11.95);
  expect(box.max.z).toBeLessThan(-10.85);
  expect(box.min.y).toBeGreaterThan(0.8);
  expect(ISHAN_PLACE).toBeDefined();
  const { meshes, triangles } = drawn(breakfast.group);
  expect(meshes).toBeLessThanOrEqual(12);
  expect(triangles).toBeLessThan(12000);
  expect(drawn(createBreakfast(true).group).triangles).toBeLessThanOrEqual(triangles);
});

test('the friends slump for the first minute of the day and straighten up after it', () => {
  expect(slumpAt(0)).toBe(1);
  expect(slumpAt(54)).toBe(1);
  expect(slumpAt(57.5)).toBeGreaterThan(0);
  expect(slumpAt(57.5)).toBeLessThan(1);
  expect(slumpAt(60)).toBe(0);
  const figure = new THREE.Group();
  const [spine, neck] = [new THREE.Bone(), new THREE.Bone()];
  spine.name = 'spine_01';
  neck.name = 'neck_01';
  figure.add(spine, neck);
  applySlump(figure, 1);
  const bent = spine.rotation.x;
  expect(Math.abs(bent)).toBeGreaterThan(0.2);
  // Applied again without the animator writing the bone anew, it does not add up.
  applySlump(figure, 1);
  expect(spine.rotation.x).toBeCloseTo(bent);
  applySlump(figure, 0);
  expect(spine.rotation.x).toBeCloseTo(0);
});

test('every Wednesday model is in the manifest', () => {
  for (const name of WEDNESDAY_MODEL_NAMES) expect(MODEL_MANIFEST[`wed.${name}`].file).toBe(`wednesday/near/${name}.glb`);
});

test('under the grey sky the rooms are lit cold, but warm where a lamp is', () => {
  const [p, up, out] = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
  lightAt(p.set(-20, 0.05, -12), up, 'floorLiving', false, out, true);
  expect(out.b).toBeGreaterThan(out.r);
  lightAt(p.set(-8.5, 0.05, -11.4), up, 'floorLiving', false, out, true);
  expect(out.r).toBeGreaterThan(out.b);
  lightAt(p.set(-8.5, 0.05, -11.4), up, 'floorLiving', false, out);
  expect(out.r).toBeLessThan(1.1);
});
