import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VEHICLES, type VehicleState } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeEach, expect, test, vi } from 'vitest';
import { MODEL_MANIFEST } from './modelManifest';
import { prepareModel } from './models';
import { createBuggyMesh, createVehicleMesh, placeVehicleMesh, seatedFigureAt, seatsShown, winchPoint } from './vehicleMesh';
import { createWinchMesh, placeWinchMesh } from './winchMesh';

const loaded = new Map<string, () => THREE.Group>();

vi.mock('./models', async (original) => ({
  ...(await original<typeof import('./models')>()),
  hasModel: (key: string) => loaded.has(key),
  instantiate: (key: string) => loaded.get(key)?.() ?? null,
}));

const config = VEHICLES.buggy;
// The file's wheel nodes sit at the config's wheels in the model's own frame: the ground is y 0.
const bottom = config.wheelY - config.suspensionRest - config.wheelRadius;

async function buggyFile(key: 'vehicle.buggy' | 'vehicle.buggy.phone' = 'vehicle.buggy'): Promise<() => THREE.Group> {
  const entry = MODEL_MANIFEST[key];
  const bytes = readFileSync(join(import.meta.dirname, '../../public/models', entry.file));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  return () => prepareModel(gltf.scene.clone(true), entry.targetSize, entry.pack);
}

beforeEach(async () => {
  loaded.clear();
  loaded.set('vehicle.buggy', await buggyFile());
  loaded.set('vehicle.buggy.phone', await buggyFile('vehicle.buggy.phone'));
});

const worldBox = (object: THREE.Object3D) => {
  object.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(object);
};

test('8: the buggy mesh has its four wheels where the physics has them and the ground under the wheels', () => {
  const mesh = createBuggyMesh(config)!;
  expect(mesh).not.toBeNull();
  const wheels: THREE.Object3D[] = [];
  mesh.traverse((object) => {
    if (object.name.startsWith('wheel')) wheels.push(object);
  });
  expect(wheels).toHaveLength(4);
  mesh.updateMatrixWorld(true);
  const at = new THREE.Vector3();
  const expected = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x! * config.wheelX, config.wheelY - config.suspensionRest, z! * config.wheelZ]);
  const found = wheels.map((wheel) => wheel.getWorldPosition(at.clone()).toArray());
  for (const [x, y, z] of expected) {
    expect(found.some((p) => Math.abs(p[0]! - x!) < 0.01 && Math.abs(p[1]! - y!) < 0.01 && Math.abs(p[2]! - z!) < 0.01), `wheel at ${x},${y},${z}`).toBe(true);
  }
  // The wheels are as big as the physics' and their lowest point is the ground.
  expect(worldBox(mesh).min.y).toBeCloseTo(bottom, 1);
  for (const wheel of wheels) expect((worldBox(wheel).max.y - worldBox(wheel).min.y) / 2).toBeCloseTo(config.wheelRadius, 1);
});

test('8: the buggy mesh fits the collision box, not much beyond it', () => {
  const box = worldBox(createBuggyMesh(config)!);
  expect(box.min.z).toBeGreaterThan(-config.halfExtents.z - 0.2);
  expect(box.max.z).toBeLessThan(config.halfExtents.z + 0.3);
  expect(box.max.x).toBeLessThan(config.halfExtents.x + 0.5);
  expect(box.min.x).toBeGreaterThan(-config.halfExtents.x - 0.5);
});

test('46: the file has its own six seats, steering wheel and cage, at the buggy\'s seat positions, so no benches are added', () => {
  const mesh = createBuggyMesh(config)!;
  mesh.updateMatrixWorld(true);
  for (const seat of config.seats) {
    const found = mesh.getObjectByName(`seat-${seat.id}`);
    expect(found, seat.id).toBeDefined();
    const at = found!.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(seat.pos.x, 2);
    expect(at.z).toBeCloseTo(seat.pos.z, 2);
    // The node sits at the cushion's top.
    expect(at.y).toBeCloseTo(bottom + 0.984, 2);
  }
  expect(mesh.getObjectByName('steering-wheel')).toBeDefined();
  for (const added of ['seating', 'bench-1', 'bench-2', 'roll-bar']) expect(mesh.getObjectByName(added), added).toBeUndefined();
});

test('46: phones and software GL draw the lighter file', () => {
  const triangles = (mesh: THREE.Object3D) => {
    let total = 0;
    mesh.traverse((node) => {
      const geometry = (node as THREE.Mesh).geometry;
      if (geometry) total += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    });
    return total;
  };
  const full = triangles(createVehicleMesh(config));
  expect(triangles(createVehicleMesh(config, false, true))).toBeLessThan(full / 2);
  expect(triangles(createVehicleMesh(config, true))).toBeLessThan(full / 2);
});

test('46b: whichever buggy file was fetched is drawn, boxes only without both', () => {
  loaded.delete('vehicle.buggy');
  expect(createVehicleMesh(config).getObjectByName('footwell')).toBeDefined();
  loaded.set('vehicle.buggy', loaded.get('vehicle.buggy.phone')!);
  loaded.delete('vehicle.buggy.phone');
  expect(createVehicleMesh(config, false, true).getObjectByName('footwell')).toBeDefined();
});

test('8: a seated figure sits at its seat, below the seat height, and all six places differ', () => {
  const places = config.seats.map((seat) => seatedFigureAt(config, seat.id)!);
  for (const [index, seat] of config.seats.entries()) {
    expect(places[index]!.x).toBeCloseTo(seat.pos.x, 5);
    // The human sits with its hips behind its feet origin, so the origin is forward of the seat by that much.
    expect(places[index]!.z).toBeCloseTo(seat.pos.z - 0.23, 5);
    // The thighs, 0.37 above the figure's origin, rest on the cushion.
    expect(places[index]!.y + 0.37).toBeCloseTo(bottom + 0.984, 2);
  }
  expect(new Set(places.map((p) => `${p.x}|${p.z}`)).size).toBe(6);
  expect(seatedFigureAt(config, 'nope')).toBeNull();
});

test('8: only the open buggy shows its seated players', () => {
  expect(seatsShown(VEHICLES.buggy)).toBe(true);
  expect(seatsShown(VEHICLES.lodgy)).toBe(false);
  expect(seatsShown(VEHICLES.rv)).toBe(false);
});

test('8: createVehicleMesh draws the buggy model with its own seats, and boxes with the seats when the model is missing', () => {
  expect(createVehicleMesh(config).getObjectByName('seat-driver')).toBeDefined();
  loaded.clear();
  const boxes = createVehicleMesh(config);
  expect(boxes.getObjectByName('body')).toBeDefined();
  expect(boxes.getObjectByName('roll-bar')).toBeDefined();
  expect(boxes.children.filter((child) => child.name === 'wheel')).toHaveLength(4);
});

test('8: the buggy\'s wheels roll as it drives along its nose', () => {
  const mesh = createBuggyMesh(config)!;
  const state = (z: number): VehicleState => ({ pos: { x: 0, y: 0, z }, rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: { x: 0, y: 0, z: 0 }, throttle: 0, steer: 0, fuel: 1, health: 1 });
  placeVehicleMesh(mesh, state(0));
  placeVehicleMesh(mesh, state(-1));
  const wheel = mesh.getObjectByName('wheel-front-left')!;
  expect(wheel.rotation.x).toBeLessThan(-1);
  placeVehicleMesh(mesh, state(-1));
  expect(wheel.rotation.x).toBeLessThan(-1);
});

test('46: the front wheels and the steering wheel turn with the steering, the back wheels do not', () => {
  const mesh = createBuggyMesh(config)!;
  const state = (steer: number): VehicleState => ({ pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: { x: 0, y: 0, z: 0 }, throttle: 0, steer, fuel: 1, health: 1 });
  const wheel = mesh.getObjectByName('steering-wheel')!;
  const rest = wheel.quaternion.clone();
  placeVehicleMesh(mesh, state(1));
  // Steering right turns the noses of the front wheels to +x.
  for (const name of ['wheel-front-left', 'wheel-front-right']) {
    const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(mesh.getObjectByName(name)!.quaternion);
    expect(nose.x, name).toBeCloseTo(Math.sin(config.maxSteer), 5);
  }
  expect(mesh.getObjectByName('wheel-back-left')!.rotation.y).toBe(0);
  expect(wheel.quaternion.angleTo(rest)).toBeGreaterThan(0.5);
  placeVehicleMesh(mesh, state(0));
  expect(wheel.quaternion.angleTo(rest)).toBeLessThan(1e-6);
});

test('46: the buggy\'s cable starts at the model\'s own winch drum; the others at the physics mount', () => {
  const at = winchPoint(config);
  expect(at.x).toBe(0);
  expect(at.y).toBeCloseTo(bottom + 0.615, 2);
  expect(at.z).toBeCloseTo(-2.09, 2);
  expect(winchPoint(VEHICLES.lodgy)).toEqual(VEHICLES.lodgy.winchMount);
  expect(winchPoint(VEHICLES.rv)).toEqual(VEHICLES.rv.winchMount);
});

test('46: a stowed hook box is hidden where the model has its own winch, and shown once the cable is out', () => {
  const winch = createWinchMesh();
  const hook = winch.getObjectByName('hook')!;
  const at = winchPoint(config);
  placeWinchMesh(winch, at, at, false, true);
  expect(hook.visible).toBe(false);
  placeWinchMesh(winch, at, { x: 0, y: 0, z: -5 }, true, true);
  expect(hook.visible).toBe(true);
  placeWinchMesh(winch, at, at, false);
  expect(hook.visible).toBe(true);
});

test('46: a footwell closes the gap beside the front springs, where the front riders\' shins would show', () => {
  const mesh = createBuggyMesh(config)!;
  mesh.updateMatrixWorld(true);
  const well = mesh.getObjectByName('footwell')!;
  for (const side of [-1, 1]) {
    for (const z of [-1.25, -1.35, -1.45]) {
      for (const y of [0.62, 0.8, 0.95]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(side * 3, bottom + y, z), new THREE.Vector3(-side, 0, 0));
        const hit = ray.intersectObject(well)[0];
        expect(hit, `${side} ${z} ${y}`).toBeDefined();
        expect(Math.abs(hit!.point.x)).toBeGreaterThan(0.6);
      }
    }
  }
  // Ahead of the toes too, seen from the front.
  const ray = new THREE.Raycaster(new THREE.Vector3(0.45, bottom + 0.8, -4), new THREE.Vector3(0, 0, 1));
  expect(ray.intersectObject(well)[0]?.point.z).toBeLessThan(-1.5);
});
