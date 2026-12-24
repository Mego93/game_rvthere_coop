import { KNOCK_MAX, KNOCK_PRICE, PARK_CLOCK_SECONDS, add, rotate, vec3, type Box, type DriveView, type TrafficSnapshot, type VehicleConfig, type VehicleState } from '@lodgy/shared';
import { bearingTo } from '../hud/compass';
import type { HudModel } from '../hud/hudModel';

// The quarter's radar and compass: friends and traffic close by; the restaurant only once the group is lost, and never a checkpoint.
export function quarterHud(model: HudModel, opts: { help: boolean; bay: { x: number; z: number }; from: { x: number; z: number } | null; traffic: readonly TrafficSnapshot[] }): HudModel {
  const { help, bay, from, traffic } = opts;
  const mapEntities: HudModel['mapEntities'] = model.mapEntities.filter((entity) => entity.kind !== 'checkpoint');
  for (const vehicle of traffic) mapEntities.push({ id: `traffic-${vehicle.id}`, kind: 'traffic', x: vehicle.x, z: vehicle.z });
  if (help) mapEntities.push({ id: 'restaurant', kind: 'restaurant', x: bay.x, z: bay.z });
  const goal = help && from ? { bearing: bearingTo({ x: from.x, y: 0, z: from.z }, { x: bay.x, y: 0, z: bay.z }), distance: Math.hypot(bay.x - from.x, bay.z - from.z) } : null;
  return { ...model, goal, mapEntities };
}

// Front left, front right, rear left, rear right.
export function wheelsInBay(vehicle: Pick<VehicleState, 'pos' | 'rot'>, config: Pick<VehicleConfig, 'wheelX' | 'wheelY' | 'wheelZ'>, bay: Box): boolean[] {
  const inverse = { x: -bay.rot.x, y: -bay.rot.y, z: -bay.rot.z, w: bay.rot.w };
  return ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([side, end]) => {
    const world = add(vehicle.pos, rotate(vehicle.rot, vec3(side * config.wheelX, config.wheelY, end * config.wheelZ)));
    const local = rotate(inverse, vec3(world.x - bay.center.x, 0, world.z - bay.center.z));
    return Math.abs(local.x) <= bay.halfExtents.x && Math.abs(local.z) <= bay.halfExtents.z;
  });
}

export const PARKING_VIEW_RANGE = 12;
// Further than the range, so that the view does not flicker at its edge.
const PARKING_VIEW_LEAVE = 14;

export interface ParkingTop {
  top: boolean;
  near: boolean;
}

export function parkingTop(state: ParkingTop, input: { distance: number; toggle: boolean; driver: boolean; parked: boolean }): ParkingTop {
  const near = input.driver && !input.parked && input.distance <= (state.near ? PARKING_VIEW_LEAVE : PARKING_VIEW_RANGE);
  if (!near) return { top: false, near: false };
  const top = state.near ? state.top : true;
  return { top: input.toggle ? !top : top, near };
}

export interface ParkingCard {
  clock: string;
  knocks: string | null;
  note: string | null;
  // The button that lets the attendant park it.
  offer: boolean;
}

export function parkingCard(drive: DriveView, driver: boolean, distance: number): ParkingCard | null {
  if (drive.clock === null && !drive.parked && distance > PARKING_VIEW_RANGE) return null;
  const left = drive.clock === null ? null : Math.ceil(drive.clock - 1e-9);
  const clock = drive.parked ? 'Parked'
    : left === null ? `${PARK_CLOCK_SECONDS} s for a clean park`
    : left <= 0 ? 'Time is up'
    : `${drive.knocks > 0 ? 'Not a clean park' : 'Clean park'}: ${left} s left`;
  const knocks = drive.knocks === 0 ? null : `${drive.knocks} knock${drive.knocks > 1 ? 's' : ''}: ${Math.min(drive.knocks * KNOCK_PRICE, KNOCK_MAX)} dh`;
  const offered = drive.offer && !drive.parked;
  const note = drive.parked ? 'Everyone to the door' : offered && !driver ? 'The attendant offers to park it: the driver decides' : null;
  return { clock, knocks, note, offer: offered && driver };
}

export interface TrackedPos {
  x: number;
  z: number;
  time: number;
}

// m the car has to have gone in about a second for it to have been carried into the space, not driven: parking takes 2 s of standing.
const CARRIED = 1.2;

export function attendantMoved(history: readonly TrackedPos[], now: TrackedPos): boolean {
  const before = history[0];
  return before !== undefined && Math.hypot(now.x - before.x, now.z - before.z) > CARRIED;
}

