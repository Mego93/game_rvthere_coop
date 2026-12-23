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

// Every vertex of the meshes under `root`, in the frame of the model (ground at y 0).
const verticesOf = (root: THREE.Object3D) => {
  root.updateWorldMatrix(true, true);
  const points: THREE.Vector3[] = [];
  root.traverse((node) => {
    const position = (node as THREE.Mesh).geometry?.getAttribute('position');
    if (!position) return;
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
  });
  return points;
};

test.each(['vehicle.buggy', 'vehicle.buggy.phone'] as const)('%s: the wheel wells are open, with no mudguard over a wheel and nothing inside a tyre', async (key) => {
  const model = (await buggyFile(key))();
  const body = model.getObjectByName('body')!;
  const radius = config.wheelRadius;
  const inside: THREE.Vector3[] = [];
  for (const point of verticesOf(body)) {
    if (Math.abs(point.x) < 0.8) continue;
    for (const z of [-config.wheelZ, config.wheelZ]) {
      // A mudguard would follow the tyre this close, over its upper half.
      if (point.y >= radius && Math.hypot(point.y - radius, point.z - z) < radius + 0.14) inside.push(point);
      else if (Math.hypot(point.y - radius, point.z - z) < 0.2 && Math.abs(point.x) > 0.8) inside.push(point);
    }
  }
  expect(inside.slice(0, 3)).toEqual([]);
});

test.each([['vehicle.buggy', 25_000], ['vehicle.buggy.phone', 9_000]] as const)('%s: within %i triangles and no more draw calls than the model before (13)', async (key, limit) => {
  const model = (await buggyFile(key))();
  let triangles = 0;
  let draws = 0;
  model.traverse((node) => {
    const geometry = (node as THREE.Mesh).geometry;
    if (!geometry) return;
    draws++;
    triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
  });
  expect(triangles).toBeLessThanOrEqual(limit);
  expect(draws).toBeLessThanOrEqual(13);
});

test('the buggy is a low wedge: the nose falls to its tip, the body is narrower than the track and a flat roof covers the seats', () => {
  const body = createBuggyMesh(config)!.getObjectByName('body')!;
  const points = verticesOf(body);
  const top = (from: number, to: number) => Math.max(...points.filter((p) => Math.abs(p.x) < 0.3 && p.z >= from && p.z < to).map((p) => p.y - bottom));
  expect(top(-2.15, -1.95)).toBeLessThan(top(-1.7, -1.5) - 0.08);
  expect(top(-1.7, -1.5)).toBeLessThan(top(-1.25, -1.05) - 0.02);
  const roof = points.filter((p) => p.y - bottom > 1.9 && p.z > -0.3 && p.z < 1.5).map((p) => p.y - bottom);
  expect(Math.max(...roof) - Math.min(...roof)).toBeLessThan(0.12);
  // Between the wheels of an axle the body leaves room for the springs.
  const waist = points.filter((p) => Math.abs(p.z + config.wheelZ) < 0.05 && p.y - bottom > 0.5 && p.y - bottom < 1.0);
  expect(Math.max(...waist.map((p) => Math.abs(p.x)))).toBeLessThan(config.wheelX - config.wheelRadius / 2 + 0.02);
});

test('the steering wheel stays where the driver\'s hands are, and the livery is painted on the body', () => {
  const mesh = createBuggyMesh(config)!;
  mesh.updateMatrixWorld(true);
  const at = mesh.getObjectByName('steering-wheel')!.getWorldPosition(new THREE.Vector3());
  expect([at.x, at.y - bottom, at.z].map((v) => +v.toFixed(3))).toEqual([-0.45, 1.245, -1.05]);
  const textured: THREE.Mesh[] = [];
  mesh.getObjectByName('body')!.traverse((node) => {
    const material = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (material?.map) textured.push(node as THREE.Mesh);
  });
  expect(textured).toHaveLength(1);
  expect(textured[0]!.geometry.getAttribute('uv').count).toBeGreaterThan(200);
});

test.each(['vehicle.buggy', 'vehicle.buggy.phone'] as const)('%s: the tyres are closed from outside, so the ground never shows through them', async (key) => {
  const model = (await buggyFile(key))();
  model.updateWorldMatrix(true, true);
  for (const name of ['wheel-front-left', 'wheel-front-right']) {
    const wheel = model.getObjectByName(name)!;
    const centre = wheel.getWorldPosition(new THREE.Vector3());
    const side = Math.sign(centre.x);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const from = new THREE.Vector3(centre.x + side, centre.y + Math.sin(a) * 0.27, centre.z + Math.cos(a) * 0.27);
      const hit = new THREE.Raycaster(from, new THREE.Vector3(-side, 0, 0)).intersectObject(wheel, true)[0];
      expect(hit && (hit.point.x - centre.x) * side, `${name} sidewall at ${i}`).toBeGreaterThan(0.12);
    }
  }
});

test.each(['vehicle.buggy', 'vehicle.buggy.phone'] as const)('%s: a front wheel at full lock does not cut into the body', async (key) => {
  const model = (await buggyFile(key))();
  const points = verticesOf(model.getObjectByName('body')!);
  const cut: string[] = [];
  for (const x of [-config.wheelX, config.wheelX]) {
    const centre = new THREE.Vector3(x, config.wheelRadius, -config.wheelZ);
    for (const angle of [-config.maxSteer, -config.maxSteer / 2, config.maxSteer / 2, config.maxSteer]) {
      for (const point of points) {
        const local = point.clone().sub(centre).applyAxisAngle(new THREE.Vector3(0, 1, 0), -angle);
        // The hub and the arms end inside the rim; only the tyre's own ring counts.
        const out = Math.hypot(local.y, local.z);
        if (Math.abs(local.x) < 0.17 && out > 0.24 && out < config.wheelRadius) cut.push(point.toArray().map((v) => v.toFixed(2)).join(','));
      }
    }
  }
  expect([...new Set(cut)].slice(0, 12)).toEqual([]);
});
