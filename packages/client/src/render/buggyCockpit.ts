import type { PlayerSnapshot, VehicleConfig, VehicleState } from '@lodgy/shared';
import * as THREE from 'three';
import { DIALS, WHEEL_AT, WHEEL_FRAME, dashGeometry, facesGeometry, needleGeometry, onFace, rimAt, wheelGeometry } from './buggyDash';
import { DIAL_KMH, DIAL_SHEET, drawDials, fuelAngle, needleAngle } from './buggyDials';
import type { HumanLook } from './humanRig';
import { hasModel, instantiate } from './models';
import { canvasTexture } from './signTexture';
import { STEERING_WHEEL_TURN } from './vehicleMesh';
import { armFrom, type Arm } from './viewHands';

// The buggy from its seats in first person: a dashboard with working dials, a steering wheel that turns, and the driver's own hands on it. Everyone else still sees the model's plain wheel.

type ArmLook = Pick<HumanLook, 'skin' | 'top' | 'outfit'>;

// How far the hands go round with the wheel; past it the rim slides through them.
export const HAND_REACH = 0.5;
export const handTurn = (wheel: number): number => HAND_REACH * Math.tanh(wheel / HAND_REACH);
// The wheel catches up with the keys at this rate per second.
const STEER_RATE = 9;
const NEEDLE_RATE = 7;
// Where the hands hold the rim, from the wheel's right, counter-clockwise.
export const GRIP_ANGLES = { left: Math.PI - 0.16, right: 0.16 };

// The file's left fist: its middle, the way through it (thumb side up) and the way to the elbow, in the arms' file.
const FIST = new THREE.Vector3(-0.012, 0.288, 0.13);
const THROUGH = new THREE.Vector3(0.02, 1, 0.2).normalize();
const TO_ELBOW = new THREE.Vector3(0.261, -0.196, -0.138).normalize();
// The driver's elbows from the wheel's middle, in the car's frame; the right one is its mirror.
const ELBOW = new THREE.Vector3(-0.3, -0.24, 0.34);

// 0 at rest, 1 at the red line: it falls and climbs again through five gears.
export function revsAt(speed: number, maxSpeed: number, throttle: number): number {
  const share = Math.min(1, Math.abs(speed) / maxSpeed);
  const gears = share * 5;
  const gear = Math.min(4, Math.floor(gears));
  const within = gears - gear;
  return Math.min(1, 0.12 + (gear === 0 ? 0.55 * within : 0.28 + 0.3 * within) + 0.16 * Math.abs(throttle));
}

export interface Cockpit<A> {
  group: THREE.Group;
  // Drawn while the viewer sits in the buggy in first person; the hands only while they drive.
  update(vehicle: VehicleState | null, seat: PlayerSnapshot['seat'] | undefined, firstPerson: boolean, appearance: A | undefined, seconds: number): void;
}

const from = new THREE.Matrix4();
const onto = new THREE.Matrix4();
const sideways = new THREE.Vector3();
const ahead = new THREE.Vector3();
const frame = (up: THREE.Vector3, to: THREE.Vector3, out: THREE.Matrix4) => {
  sideways.crossVectors(up, to).normalize();
  return out.makeBasis(sideways, up, ahead.crossVectors(sideways, up));
};
// The turn that lays `through` along `along` exactly and `towards` as near to `want` as that leaves.
function aligned(through: THREE.Vector3, towards: THREE.Vector3, along: THREE.Vector3, want: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromRotationMatrix(frame(along, want, onto).multiply(frame(through, towards, from).transpose()));
}

// Null for any vehicle but the buggy, and for its plain box when the model is missing; `lookOf` dresses the driver's arms as the figure. `vehicleMesh` is the buggy's mesh, whose own wheel gives way while the cockpit shows.
export function createCockpit<A>(vehicleMesh: THREE.Group, config: VehicleConfig, lookOf: (appearance: A) => ArmLook, options: { lite?: boolean } = {}): Cockpit<A> | null {
  const plain = vehicleMesh.getObjectByName('steering-wheel');
  if (config.id !== 'buggy' || !plain) return null;
  const lite = options.lite === true;
  const group = new THREE.Group();
  group.name = 'cockpit';
  group.position.y = config.wheelY - config.suspensionRest - config.wheelRadius;
  group.visible = false;

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 });
  const add = (mesh: THREE.Mesh, name: string, parent: THREE.Object3D = group) => {
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = !lite;
    parent.add(mesh);
    return mesh;
  };
  add(new THREE.Mesh(dashGeometry(lite), paint), 'dash');
  const size = lite ? 0.5 : 1;
  const sheet = canvasTexture(DIAL_SHEET.width * size, DIAL_SHEET.height * size, drawDials);
  // The instruments are lit from behind, so that they read at night too.
  add(new THREE.Mesh(facesGeometry(lite), new THREE.MeshStandardMaterial({ map: sheet, color: sheet ? 0xffffff : 0x15181b, roughness: 0.35, emissive: 0xffffff, emissiveMap: sheet, emissiveIntensity: sheet ? 0.55 : 0 })), 'dials').receiveShadow = false;
  const needles = new THREE.InstancedMesh(needleGeometry(), new THREE.MeshBasicMaterial({ color: 0xff5a2c, toneMapped: false, side: THREE.DoubleSide }), 3);
  needles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  needles.frustumCulled = false;
  add(needles, 'needles').receiveShadow = false;
  const homes = [onFace(DIALS.speed.x, DIALS.speed.y, 0.0075), onFace(DIALS.revs.x, DIALS.revs.y, 0.0075), onFace(DIALS.revs.x, DIALS.revs.y, 0.0065)];

  const column = new THREE.Group();
  column.position.copy(WHEEL_AT);
  column.quaternion.copy(WHEEL_FRAME);
  group.add(column);
  const wheel = add(new THREE.Mesh(wheelGeometry(lite), paint), 'cockpit-wheel', column);

  // Both hands are the file's left fist, the right one mirrored.
  const hands: { arm: Arm; holder: THREE.Group; angle: number; side: 1 | -1 }[] = [];
  const arms = hasModel('view.arms') ? instantiate('view.arms') : null;
  if (arms) {
    arms.updateMatrixWorld(true);
    let shared: THREE.MeshStandardMaterial | null = null;
    for (const [angle, side] of [[GRIP_ANGLES.left, 1], [GRIP_ANGLES.right, -1]] as const) {
      const arm: Arm | null = armFrom(arms, 'arm-left', FIST, shared);
      if (!arm) continue;
      shared = arm.mesh.material as THREE.MeshStandardMaterial;
      const holder = new THREE.Group();
      holder.name = side > 0 ? 'hand-left' : 'hand-right';
      group.add(holder);
      add(arm.mesh, 'hand', holder);
      arm.mesh.scale.x = side;
      hands.push({ arm, holder, angle, side });
    }
  }
  vehicleMesh.add(group);

  const along = new THREE.Vector3();
  const want = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const through = new THREE.Vector3();
  const towards = new THREE.Vector3();
  const place = (turn: number) => {
    wheel.rotation.z = turn;
    for (const { holder, angle, side } of hands) {
      const at = angle + handTurn(turn);
      const [x, y] = rimAt(at);
      holder.position.set(x, y, 0).applyQuaternion(WHEEL_FRAME).add(WHEEL_AT);
      // Along the rim, up the outside from the lower half on both sides.
      along.set(-Math.sin(at), Math.cos(at), 0).multiplyScalar(-side).applyQuaternion(WHEEL_FRAME);
      elbow.copy(ELBOW);
      elbow.x *= side;
      want.copy(elbow).add(WHEEL_AT).sub(holder.position).normalize();
      through.copy(THROUGH);
      towards.copy(TO_ELBOW);
      through.x *= side;
      towards.x *= side;
      aligned(through, towards, along, want, holder.quaternion);
    }
  };
  const spun = new THREE.Matrix4();
  const shrink = new THREE.Vector3(0.72, 0.6, 1);
  const point = (index: number, angle: number) => {
    spun.makeRotationZ(angle);
    if (index === 2) spun.scale(shrink);
    needles.setMatrixAt(index, spun.premultiply(homes[index]!));
  };
  let steer = 0;
  let speed = 0;
  let revs = 0;
  let shown = false;
  let dressed: A | undefined;
  // The viewer's own seat is hidden: the headrest is at the eye, nearer than the camera draws, and would be cut open.
  let ownSeat: THREE.Object3D | undefined;
  place(0);

  return {
    group,
    update(vehicle, seat, firstPerson, appearance, seconds) {
      const visible = firstPerson && vehicle !== null && seat !== null && seat !== undefined;
      group.visible = visible;
      plain.visible = !visible;
      const mine = visible ? vehicleMesh.getObjectByName(`seat-${seat}`) : undefined;
      if (mine !== ownSeat) {
        if (ownSeat) ownSeat.visible = true;
        if (mine) mine.visible = false;
        ownSeat = mine;
      }
      if (!visible) {
        shown = false;
        return;
      }
      const now = Math.hypot(vehicle.linvel.x, vehicle.linvel.y, vehicle.linvel.z);
      // Sitting down shows things as they are; after that they catch up.
      const fresh = !shown;
      const ease = (rate: number) => (fresh ? 1 : 1 - Math.exp(-rate * seconds));
      shown = true;
      steer += (vehicle.steer - steer) * ease(STEER_RATE);
      speed += (now - speed) * ease(NEEDLE_RATE);
      revs += (revsAt(now, config.maxSpeed, vehicle.throttle) - revs) * ease(NEEDLE_RATE);
      // state.steer is positive to the right; a positive turn about the column is to the left.
      place(-steer * STEERING_WHEEL_TURN);
      point(0, needleAngle((speed * 3.6) / DIAL_KMH));
      point(1, needleAngle(revs * (8 / 9)));
      point(2, fuelAngle(vehicle.fuel));
      needles.instanceMatrix.needsUpdate = true;
      for (const { holder } of hands) holder.visible = seat === 'driver';
      if (appearance && appearance !== dressed) {
        dressed = appearance;
        const look = lookOf(appearance);
        for (const { arm } of hands) arm.setLook(look);
      }
    },
  };
}
