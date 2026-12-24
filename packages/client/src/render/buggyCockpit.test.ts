import { IDENTITY, VEHICLES, vec3, type VehicleState } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { GRIP_ANGLES, HAND_REACH, createCockpit, handTurn, revsAt } from './buggyCockpit';
import { DIALS, SCREEN, WHEEL_AT, WHEEL_FRAME, WHEEL_RADIUS, crestAt, dashGeometry, facesGeometry, onFace, rimAt } from './buggyDash';
import { DIAL_CELLS, DIAL_KMH, DIAL_SHEET, FUEL_SWEEP, fuelAngle, needleAngle } from './buggyDials';
import { BUGGY_EYE, seatedPose } from './firstPersonCamera';
import { loadManifestModel } from './modelTestHelper';
import { createVehicleMesh } from './vehicleMesh';

const loaded = new Map<string, THREE.Group>();
vi.mock('./models', async (original) => ({
  ...(await original<typeof import('./models')>()),
  hasModel: (key: string) => loaded.has(key),
  instantiate: (key: string) => loaded.get(key)?.clone() ?? null,
}));

const config = VEHICLES.buggy;
let arms: THREE.Group;
let buggy: THREE.Group;
let phoneBuggy: THREE.Group;
beforeAll(async () => {
  [arms, buggy, phoneBuggy] = await Promise.all([loadManifestModel('view.arms'), loadManifestModel('vehicle.buggy'), loadManifestModel('vehicle.buggy.phone')]);
});
beforeEach(() => {
  loaded.set('view.arms', arms);
  loaded.set('vehicle.buggy', buggy);
});

const look = { skin: '#c98f62', top: '#335577', outfit: 'jacket' } as const;
const driven = (over: Partial<VehicleState> = {}) => ({ pos: vec3(0, 0, 0), rot: IDENTITY, linvel: vec3(0, 0, 0), angvel: vec3(0, 0, 0), wheels: [], fuel: 1, throttle: 0, steer: 0, ...over }) as unknown as VehicleState;
const rig = (lite = false) => {
  const mesh = createVehicleMesh(config);
  const lookOf = vi.fn(() => look);
  const cockpit = createCockpit<object>(mesh, config, lookOf, { lite })!;
  const me = {};
  const sit = (vehicle: VehicleState | null, seat: 'driver' | 'passenger' | null | undefined = 'driver', firstPerson = true, seconds = 0.016) => {
    cockpit.update(vehicle, seat as never, firstPerson, me, seconds);
    mesh.updateMatrixWorld(true);
  };
  const named = (name: string) => cockpit.group.getObjectByName(name)!;
  return { mesh, cockpit, lookOf, sit, named };
};
const triangles = (root: THREE.Object3D) => {
  let sum = 0;
  let draws = 0;
  root.traverse((node) => {
    const mesh = node as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    draws++;
    sum += ((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return { sum, draws };
};

test('only the buggy has a cockpit, and only as its model', () => {
  for (const vehicle of Object.values(VEHICLES)) expect(createCockpit(createVehicleMesh(vehicle), vehicle, () => look) !== null, vehicle.id).toBe(vehicle.id === 'buggy');
  expect(createCockpit(new THREE.Group(), config, () => look)).toBeNull();
});

test('it is drawn from a seat in first person only, in place of the model\'s plain wheel', () => {
  const { mesh, cockpit, sit } = rig();
  const plain = mesh.getObjectByName('steering-wheel')!;
  expect(plain).toBeDefined();
  expect(cockpit.group.visible).toBe(false);
  sit(driven());
  expect([cockpit.group.visible, plain.visible]).toEqual([true, false]);
  for (const hide of [() => sit(driven(), 'driver', false), () => sit(driven(), null), () => cockpit.update(driven(), undefined, true, {}, 0.016), () => sit(null)]) {
    sit(driven());
    hide();
    expect([cockpit.group.visible, plain.visible]).toEqual([false, true]);
  }
});

test('nothing of the car is at the camera\'s near plane whichever way a rider looks: the own seat is hidden, and back once they leave it', () => {
  const { mesh, cockpit } = rig();
  const seats = config.seats.map((seat) => mesh.getObjectByName(`seat-${seat.id}`)!);
  const v = new THREE.Vector3();
  for (const [i, seat] of config.seats.entries()) {
    cockpit.update(driven(), seat.id, true, {}, 0.016);
    mesh.updateMatrixWorld(true);
    expect(seats.map((node) => node.visible)).toEqual(seats.map((_, k) => k !== i));
    const { position } = seatedPose(vec3(0, 0, 0), IDENTITY, config, seat.id, 0, 0)!;
    let nearest = Infinity;
    mesh.traverseVisible((node) => {
      const at = (node as THREE.Mesh).isMesh ? (node as THREE.Mesh).geometry.getAttribute('position') : null;
      for (let k = 0; at && k < at.count; k++) nearest = Math.min(nearest, v.fromBufferAttribute(at as THREE.BufferAttribute, k).applyMatrix4(node.matrixWorld).distanceTo(position as THREE.Vector3));
    });
    // The near plane's corners are 19 cm from the eye.
    expect(nearest, seat.id).toBeGreaterThan(0.19);
  }
  cockpit.update(driven(), null, true, {}, 0.016);
  expect(seats.every((node) => node.visible)).toBe(true);
});

test('the hands are the driver\'s, dressed once as the figure', () => {
  const { sit, named, lookOf } = rig();
  sit(driven());
  sit(driven());
  expect(lookOf).toHaveBeenCalledTimes(1);
  expect([named('hand-left').visible, named('hand-right').visible]).toEqual([true, true]);
  sit(driven(), 'passenger');
  expect([named('hand-left').visible, named('hand-right').visible]).toEqual([false, false]);
  expect(named('cockpit-wheel').visible).toBe(true);
});

test('without the arms\' model the wheel and the dash still show', () => {
  loaded.delete('view.arms');
  const { cockpit, sit, named } = rig();
  sit(driven());
  expect(cockpit.group.visible).toBe(true);
  expect(named('hand-left')).toBeUndefined();
});

test('steering right turns the wheel\'s top to the right, and it catches up over a moment', () => {
  const { sit, named } = rig();
  const top = () => named('cockpit-wheel').localToWorld(new THREE.Vector3(0, WHEEL_RADIUS, 0)).x;
  sit(driven());
  expect(top()).toBeCloseTo(WHEEL_AT.x, 6);
  sit(driven({ steer: 1 }));
  const first = top();
  expect(first).toBeGreaterThan(WHEEL_AT.x + 0.02);
  for (let i = 0; i < 60; i++) sit(driven({ steer: 1 }));
  expect(top()).toBeGreaterThan(first + 0.05);
  for (let i = 0; i < 120; i++) sit(driven({ steer: -1 }));
  expect(top()).toBeLessThan(WHEEL_AT.x - 0.1);
});

test('both hands stay on the rim, the thumbs up, and go round only as far as arms reach', () => {
  const { sit, named } = rig();
  sit(driven());
  for (const steer of [0, 1, -1]) {
    for (let i = 0; i < 120; i++) sit(driven({ steer }));
    for (const side of ['left', 'right'] as const) {
      const at = named(`hand-${side}`).position.clone().sub(WHEEL_AT).applyQuaternion(WHEEL_FRAME.clone().invert());
      expect(at.z).toBeCloseTo(0, 6);
      expect(at.length()).toBeCloseTo(WHEEL_RADIUS, 2);
      const turn = Math.atan2(at.y, side === 'left' ? -at.x : at.x);
      expect(Math.abs(turn - 0.16), `${side} at ${steer}`).toBeLessThanOrEqual(HAND_REACH + 1e-6);
      expect(Math.sign(side === 'left' ? -at.x : at.x)).toBe(1);
      // The elbow is nearer the driver than the fist.
      expect(new THREE.Box3().setFromObject(named(`hand-${side}`)).max.z).toBeGreaterThan(WHEEL_AT.z + 0.15);
    }
  }
  expect(handTurn(0.1)).toBeCloseTo(0.1, 2);
  expect(handTurn(-5)).toBeCloseTo(-HAND_REACH, 6);
  expect(GRIP_ANGLES.left).toBeCloseTo(Math.PI - GRIP_ANGLES.right, 9);
});

test('the needles start low on the left, climb clockwise and stop at the end of the dial', () => {
  expect(needleAngle(0)).toBeCloseTo(0.75 * Math.PI, 9);
  expect(needleAngle(0.5)).toBeCloseTo(0, 9);
  expect(needleAngle(1)).toBeCloseTo(-0.75 * Math.PI, 9);
  expect(needleAngle(3)).toBe(needleAngle(1));
  expect(needleAngle(-1)).toBe(needleAngle(0));
  expect(fuelAngle(1) - fuelAngle(0)).toBeCloseTo(FUEL_SWEEP, 9);
  expect(DIAL_KMH).toBeGreaterThan(config.maxSpeed * 3.6);
});

test('the engine idles, revs with the pedal and drops at every gear', () => {
  expect(revsAt(0, 30, 0)).toBeCloseTo(0.12, 9);
  expect(revsAt(0, 30, 1)).toBeGreaterThan(revsAt(0, 30, 0));
  expect(revsAt(5.9, 30, 0)).toBeGreaterThan(revsAt(6.1, 30, 0));
  for (let v = 0; v <= 40; v += 0.5) for (const pedal of [-1, 0, 1]) expect(revsAt(v, 30, pedal)).toBeLessThanOrEqual(1);
});

test('the needles show the speed, the revs and the tank', () => {
  const { sit, named } = rig();
  const needles = named('needles') as THREE.InstancedMesh;
  // How far a needle leans to the right.
  const lean = (index: number) => {
    const matrix = new THREE.Matrix4();
    needles.getMatrixAt(index, matrix);
    return new THREE.Vector3(0, 1, 0).transformDirection(matrix).x;
  };
  sit(driven({ fuel: 1 }));
  const rest = [lean(0), lean(1), lean(2)];
  expect(rest[0]).toBeCloseTo(-Math.sin(needleAngle(0)), 5);
  for (let i = 0; i < 200; i++) sit(driven({ linvel: vec3(0, 0, -DIAL_KMH / 3.6 / 2), throttle: 1, fuel: 0 }));
  expect(lean(0)).toBeCloseTo(0, 4);
  expect(lean(1)).not.toBeCloseTo(rest[1]!, 1);
  expect(lean(2)).toBeCloseTo(-rest[2]!, 4);
});

test('the dash hides the model\'s nose, and the driver\'s eye is over it with the dials in view through the wheel', () => {
  const position = dashGeometry(false).getAttribute('position');
  const bounds = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
  // The nose's rear cap: 0.64 to 1.22 high, 0.7 each way, at z -1.05.
  expect(bounds.min.y).toBeLessThanOrEqual(0.65);
  expect(bounds.max.y).toBeGreaterThan(1.3);
  expect(bounds.max.x).toBeGreaterThan(0.68);
  const ground = config.wheelY - config.suspensionRest - config.wheelRadius;
  const pose = seatedPose(vec3(0, 0, 0), IDENTITY, config, 'driver', 0, 0)!;
  const eye = new THREE.Vector3(pose.position.x, pose.position.y - ground, pose.position.z);
  for (let x = -0.68; x <= 0.68; x += 0.04) expect(eye.y).toBeGreaterThan(crestAt(x) + 0.08);
  for (const { x, y } of Object.values(DIALS)) {
    const to = new THREE.Vector3().setFromMatrixPosition(onFace(x, y));
    const ray = new THREE.Ray(eye, to.clone().sub(eye).normalize());
    const wheel = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).applyQuaternion(WHEEL_FRAME), WHEEL_AT);
    const at = ray.intersectPlane(wheel, new THREE.Vector3())!;
    expect(at.distanceTo(WHEEL_AT)).toBeLessThan(WHEEL_RADIUS - 0.02);
  }
});

test('only the buggy\'s eye is moved: up and back from the seat, in the car\'s own frame', () => {
  for (const seat of config.seats) {
    const { position } = seatedPose(vec3(0, 0, 0), IDENTITY, config, seat.id, 0, 0)!;
    expect(position.x).toBeCloseTo(seat.pos.x + BUGGY_EYE.x, 9);
    expect(position.y).toBeCloseTo(seat.pos.y + BUGGY_EYE.y, 9);
    expect(position.z).toBeCloseTo(seat.pos.z + BUGGY_EYE.z, 9);
  }
  for (const vehicle of Object.values(VEHICLES).filter(({ id }) => id !== 'buggy')) {
    for (const seat of vehicle.seats) {
      const { position } = seatedPose(vec3(0, 0, 0), IDENTITY, vehicle, seat.id, 0, 0)!;
      expect([position.x, position.z]).toEqual([seat.pos.x, seat.pos.z]);
    }
  }
});

test('every printed face takes its own cell of the sheet', () => {
  const cells = Object.values(DIAL_CELLS);
  for (const cell of cells) {
    expect(cell.x + cell.w).toBeLessThanOrEqual(DIAL_SHEET.width);
    expect(cell.y + cell.h).toBeLessThanOrEqual(DIAL_SHEET.height);
    for (const other of cells) if (other !== cell) expect(cell.x >= other.x + other.w || other.x >= cell.x + cell.w || cell.y >= other.y + other.h || other.y >= cell.y + cell.h).toBe(true);
  }
  const uv = facesGeometry(true).getAttribute('uv');
  for (let i = 0; i < uv.count; i++) for (const v of [uv.getX(i), uv.getY(i)]) expect(v >= 0 && v <= 1).toBe(true);
  expect(SCREEN.w / SCREEN.h).toBeCloseTo(DIAL_CELLS.screen.w / DIAL_CELLS.screen.h, 1);
});

test('the wheel\'s rim is round with a flat bottom', () => {
  for (let a = 0; a < Math.PI; a += 0.2) expect(Math.hypot(...rimAt(a))).toBeCloseTo(WHEEL_RADIUS, 9);
  expect(rimAt(-Math.PI / 2)[1]).toBeGreaterThan(-0.87 * WHEEL_RADIUS);
});

test('a phone\'s cockpit is 6 draws and 8,000 triangles besides the arms, and with its buggy within the desktop model\'s 25,000', () => {
  loaded.delete('view.arms');
  const bare = triangles(rig(true).cockpit.group);
  expect(bare.sum).toBeLessThanOrEqual(8_000);
  loaded.set('view.arms', arms);
  const { cockpit } = rig(true);
  const all = triangles(cockpit.group);
  expect(all.draws).toBeLessThanOrEqual(6);
  expect(all.sum + triangles(phoneBuggy).sum).toBeLessThanOrEqual(25_000);
  expect(triangles(rig(false).cockpit.group).sum).toBeLessThanOrEqual(30_000);
});
