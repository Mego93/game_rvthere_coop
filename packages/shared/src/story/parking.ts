import type { Box } from '../course';
import { mixSeed } from '../itemDrops';
import { rotate, vec3, type Pose, type Vec3 } from '../math';
import { ATTENDANT_SIGNALS, type AttendantSignal } from '../protocol';
import type { VehicleConfig } from '../vehicles';
import { ATTENDANT_WRONG, KNOCK_MAX, KNOCK_PRICE, PARK_ANGLE, PARK_CLOCK_SECONDS, PARK_HOLD_SECONDS, PARK_NEAR } from './constants';

// m/s below which the car counts as stopped.
const STOPPED = 0.15;
// m ahead of a bumper within which a neighbour is about to be touched.
const TOUCHING = 0.4;

export interface Parking {
  // s in the space and stopped.
  held: number;
  parked: boolean;
  // Parked at least once.
  done: boolean;
  // s left for a clean park; null until the car first comes near.
  clock: number | null;
  offer: boolean;
  byAttendant: boolean;
  knocks: number;
  // dh charged for knocks.
  charged: number;
}

export interface ParkingInput {
  car: Pose;
  speed: number;
  bay: Box;
  bayYaw: number;
  wheels: Pick<VehicleConfig, 'wheelX' | 'wheelZ' | 'halfExtents'>;
}

export const newParking = (): Parking => ({ held: 0, parked: false, done: false, clock: null, offer: false, byAttendant: false, knocks: 0, charged: 0 });

const local = (car: Pose, x: number, z: number): Vec3 => {
  const at = rotate(car.rot, vec3(x, 0, z));
  return vec3(car.pos.x + at.x, car.pos.y, car.pos.z + at.z);
};

// On the ground: whether the point is over the box's footprint.
const over = (box: Box, point: Vec3): boolean => {
  const p = rotate({ x: -box.rot.x, y: -box.rot.y, z: -box.rot.z, w: box.rot.w }, vec3(point.x - box.center.x, 0, point.z - box.center.z));
  return Math.abs(p.x) <= box.halfExtents.x && Math.abs(p.z) <= box.halfExtents.z;
};

export const wheelsInBay = (car: Pose, bay: Box, wheels: Pick<VehicleConfig, 'wheelX' | 'wheelZ'>): boolean =>
  [-1, 1].every((u) => [-1, 1].every((v) => over(bay, local(car, u * wheels.wheelX, v * wheels.wheelZ))));

const forwardOf = (car: Pose) => {
  const f = rotate(car.rot, vec3(0, 0, -1));
  const long = Math.hypot(f.x, f.z) || 1;
  return { x: f.x / long, z: f.z / long };
};

// Degrees between the car and the kerb line, whichever way the car faces.
export function headingOff(car: Pose, bayYaw: number): number {
  const f = forwardOf(car);
  const along = Math.abs(f.x * -Math.sin(bayYaw) + f.z * -Math.cos(bayYaw));
  return (Math.acos(Math.min(1, along)) * 180) / Math.PI;
}

export const inSpace = (input: ParkingInput): boolean => wheelsInBay(input.car, input.bay, input.wheels) && headingOff(input.car, input.bayYaw) <= PARK_ANGLE + 1e-6;

export function stepParking(state: Parking, input: ParkingInput, dt: number): void {
  const near = Math.hypot(input.car.pos.x - input.bay.center.x, input.car.pos.z - input.bay.center.z) <= PARK_NEAR;
  if (!state.done && (state.clock !== null || near)) {
    const left = (state.clock ?? PARK_CLOCK_SECONDS) - dt;
    state.clock = left > 1e-6 ? left : 0;
  }
  state.held = input.speed < STOPPED && inSpace(input) ? state.held + dt : 0;
  state.parked = state.held >= PARK_HOLD_SECONDS - 1e-6;
  if (state.parked) state.done = true;
  state.offer = state.clock === 0 && !state.done;
}

// One knock; returns what it costs.
export function knockParking(state: Parking): number {
  state.knocks += 1;
  const price = state.charged + KNOCK_PRICE <= KNOCK_MAX ? KNOCK_PRICE : 0;
  state.charged += price;
  return price;
}

export const cleanPark = (state: Parking): boolean => state.knocks === 0 && state.clock !== null && state.clock > 0 && !state.byAttendant;

// Whether a neighbour is just past the front (-1) or the rear (1) bumper.
const aboutToTouch = (input: ParkingInput, neighbours: readonly Box[], end: -1 | 1): boolean => {
  const { halfExtents } = input.wheels;
  return [1, 2, 3, 4].some((step) =>
    [-1, 0, 1].some((side) => {
      const point = local(input.car, side * halfExtents.x, end * (halfExtents.z + (TOUCHING * step) / 4));
      return neighbours.some((box) => over(box, point));
    }),
  );
};

// What an honest attendant would wave.
export function signalFor(input: ParkingInput, neighbours: readonly Box[]): AttendantSignal {
  if (inSpace(input)) return 'stop';
  const ahead = aboutToTouch(input, neighbours, -1);
  const behind = aboutToTouch(input, neighbours, 1);
  if (ahead || behind) return ahead && behind ? 'stop' : ahead ? 'back' : 'forward';
  const f = forwardOf(input.car);
  const dx = input.car.pos.x - input.bay.center.x;
  const dz = input.car.pos.z - input.bay.center.z;
  const along = dx * f.x + dz * f.z;
  // Positive when the car is to the right of the space.
  const aside = dx * -f.z + dz * f.x;
  if (along > 1.5) return 'back';
  if (along < -2.5) return 'forward';
  if (Math.abs(aside) > 0.3) return aside > 0 ? 'left' : 'right';
  if (headingOff(input.car, input.bayYaw) > PARK_ANGLE) {
    const kerb = { x: -Math.sin(input.bayYaw), z: -Math.cos(input.bayYaw) };
    const way = f.x * kerb.x + f.z * kerb.z < 0 ? -1 : 1;
    return way * (kerb.x * -f.z + kerb.z * f.x) > 0 ? 'right' : 'left';
  }
  return along > 0 ? 'back' : 'forward';
}

// The n-th wave: about one in four is wrong, and never a wrong "stop" while the car is about to touch something.
export function attendantSignal(input: ParkingInput, neighbours: readonly Box[], seed: number, n: number): AttendantSignal {
  const right = signalFor(input, neighbours);
  const roll = mixSeed(seed, n) >>> 0;
  if (roll / 2 ** 32 >= ATTENDANT_WRONG) return right;
  const touching = aboutToTouch(input, neighbours, -1) || aboutToTouch(input, neighbours, 1);
  const wrong = ATTENDANT_SIGNALS.filter((signal) => signal !== right && !(touching && signal === 'stop'));
  return wrong[(mixSeed(roll, n) >>> 0) % wrong.length]!;
}
