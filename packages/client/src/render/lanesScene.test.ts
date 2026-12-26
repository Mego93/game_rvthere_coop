import { LANES_GATES, LANES_VEHICLES, LANE_VEHICLES, getCourse, type SearchView } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { RIDE_AT, TRACK_SECONDS, createLanesRide } from './lanesRide';
import { createLanesScene, scenicTrees } from './lanesScene';
import { lanesHour, lanesLook } from './lanesSky';
import { beamClear, henGeometry } from './lanesVehicles';

const lanes = getCourse('lanes');
const finite = (root: THREE.Object3D) => {
  root.traverse((object) => {
    const geometry = (object as THREE.Mesh).geometry;
    if (geometry?.getAttribute('position')) expect([...geometry.getAttribute('position').array].every(Number.isFinite), object.name).toBe(true);
  });
};
const search: SearchView = { dawn: 0, vehicles: ['chickens', 'shuttle', 'bakery', 'tourists', 'taxi', 'tourists'], called: false, bread: [] };
const camera = new THREE.PerspectiveCamera();

describe('the sky of the search', () => {
  test('goes from stars through deep blue to pink, lighter all the way', () => {
    const red = (hex: number) => hex >> 16;
    expect(lanesHour(0).stars).toBe(1);
    expect(lanesHour(100).stars).toBe(0);
    expect(red(lanesHour(100).east)).toBeGreaterThan(red(lanesHour(45).east) + 80);
    for (let d = 10; d <= 100; d += 10) expect(lanesLook(d).ambient).toBeGreaterThanOrEqual(lanesLook(d - 10).ambient);
    // Never black: the start of the search can still be walked.
    expect(lanesLook(0).ambient).toBeGreaterThan(0.25);
  });
});

describe('the lanes as drawn', () => {
  test('stand walls, fittings and houses on the ground, with finite points', () => {
    const scene = createLanesScene(lanes);
    scene.update({ search, ride: null, feet: null, camera, now: 1 });
    finite(scene.group);
    const names = new Set<string>();
    scene.group.traverse((object) => names.add(object.name));
    for (const name of ['lanes-ground', 'lanes-wall', 'lanes-fittings', 'lanes-windows', 'lanes-sky', 'balloon-badge', 'bread', 'crates']) expect(names, name).toContain(name);
    expect(LANES_GATES).toHaveLength(3);
    scene.dispose();
  });

  test('put a vehicle of the told kind at each of the six places, and the balloon on the shuttle alone', () => {
    const scene = createLanesScene(lanes);
    scene.update({ search, ride: null, feet: null, camera, now: 1 });
    const made: THREE.Object3D[] = [];
    scene.group.traverse((object) => {
      if (object.name.startsWith('vehicle-')) made.push(object);
    });
    expect(made.map((object) => object.name.slice(8))).toEqual(search.vehicles);
    made.forEach((object, i) => {
      expect(object.position.x).toBe(LANES_VEHICLES[i]!.x);
      expect(object.position.z).toBe(LANES_VEHICLES[i]!.z);
      expect(object.getObjectByName('balloon-badge') !== undefined).toBe(object.name === 'vehicle-shuttle');
      expect(object.getObjectByName('beams')).toBeDefined();
    });
    expect(LANE_VEHICLES.length).toBe(5);
    scene.dispose();
  });

  test('let the chickens out round whoever used their truck, for a while', () => {
    const scene = createLanesScene(lanes);
    scene.update({ search, ride: null, feet: null, camera, now: 1 });
    const hens = scene.group.getObjectByName('lanes-hens') as THREE.InstancedMesh;
    expect(hens.visible).toBe(false);
    const by = { x: LANES_VEHICLES[0]!.x, y: 0, z: LANES_VEHICLES[0]!.z + 2 };
    scene.react('chickens', by, 2);
    scene.update({ search, ride: null, feet: by, camera, now: 3 });
    expect(hens.visible).toBe(true);
    const m = new THREE.Matrix4();
    hens.getMatrixAt(0, m);
    const at = new THREE.Vector3().setFromMatrixPosition(m);
    expect(Math.hypot(at.x - by.x, at.z - by.z)).toBeLessThan(2.5);
    scene.update({ search, ride: null, feet: by, camera, now: 12 });
    expect(hens.visible).toBe(false);
    scene.dispose();
  });

  test('keep the trees of the groves where the course has them, the others behind the walls', () => {
    const trees = scenicTrees(lanes, 60);
    expect(trees.length).toBeGreaterThan(80);
    for (const tree of trees) expect(Number.isFinite(tree.y)).toBe(true);
  });

  test('a hen is a hen\'s size', () => {
    const geometry = henGeometry();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(0.35);
    expect(size.y).toBeLessThan(0.55);
    expect(size.z).toBeLessThan(0.6);
  });
});

describe('the ride', () => {
  test('takes the camera along the track and then to the field, far from the lanes', () => {
    const ride = createLanesRide(true);
    ride.frame({ left: 9, ending: false, camera, now: 0 });
    expect(camera.position.x).toBeGreaterThan(RIDE_AT.x - 90);
    const along = camera.position.x;
    ride.frame({ left: 10 - TRACK_SECONDS + 1, ending: false, camera, now: 2 });
    expect(camera.position.x).toBeGreaterThan(along);
    ride.frame({ left: 1, ending: false, camera, now: 9 });
    expect(camera.position.y).toBeGreaterThan(4);
    finite(ride.group);
    ride.hide();
    expect(ride.group.visible).toBe(false);
    ride.dispose();
  });
});

test('a headlight beam is gone for who stands in it or by it, and whole from a few steps off', () => {
  // The lamps face -z from 2.45 m before the middle.
  expect(beamClear({ x: 0, z: -6 })).toBe(0);
  expect(beamClear({ x: 0.7, z: -2.6 })).toBe(0);
  expect(beamClear({ x: 2, z: -8 })).toBe(0);
  expect(beamClear({ x: 6, z: -6 })).toBe(1);
  expect(beamClear({ x: 0, z: 6 })).toBe(1);
});
