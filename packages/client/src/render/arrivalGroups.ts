import type { BuiltCourse } from '@lodgy/shared';
import { groundYAt, type PropPlacement } from './dressMap';
import type { ModelKey } from './modelManifest';

// The small goods of the street: spills of luggage where the friends of a flight would drop them (doors, shelters, trolleys, open taxi doors), cones and drains. All of it is flat or small enough to walk through.

export type GroupName = 'luggage' | 'cones' | 'drains';

export interface GroupItem {
  group: GroupName;
  key: ModelKey;
  x: number;
  z: number;
  // Turn about +y, three's way.
  yaw: number;
  // The footprint in metres along the model's local x and z, before the turn.
  w: number;
  d: number;
  // Metres over the floor: a suitcase lying on another.
  lift: number;
  // The floor where it is not the top of the ground: the deck.
  y?: number;
}

type Spec = Pick<GroupItem, 'key' | 'w' | 'd'>;
const BROWN: Spec = { key: 'airport.suitcaseBrown', w: 0.76, d: 0.44 };
const TRUNK: Spec = { key: 'airport.suitcaseTrunk', w: 0.7, d: 0.6 };
const ROLLING: Spec = { key: 'airport.suitcaseRolling', w: 0.4, d: 0.3 };
const CONE: Spec = { key: 'airport.trafficCone', w: 0.45, d: 0.45 };
const DRAIN: Spec = { key: 'airport.drainGrate', w: 0.9, d: 0.69 };
const MANHOLE: Spec = { key: 'airport.manhole', w: 0.7, d: 0.7 };

const item = (group: GroupName, spec: Spec, x: number, z: number, yaw = 0, lift = 0, y?: number): GroupItem => ({ group, ...spec, x, z, yaw, lift, ...(y === undefined ? {} : { y }) });

// A spill: a case upright, one fallen beside it and a third on top.
const spill = (x: number, z: number, turn: number, y?: number): GroupItem[] => [
  item('luggage', BROWN, x, z, turn, 0, y),
  item('luggage', TRUNK, x + 0.65, z + 0.2, turn + 0.5, 0, y),
  item('luggage', ROLLING, x - 0.55, z - 0.3, turn + 1.9, 0, y),
  item('luggage', BROWN, x + 0.05, z, turn + 1.4, 0.18, y),
];

const DECK = 3.5;
export const SPILLS: readonly (readonly [number, number, number, number?])[] = [
  // Just outside each exit.
  [-33.6, -25.3, 0.3], [-4.6, -26, -0.5], [26.4, -26.4, 0.9],
  // At the shelters, the trolleys and the open taxi doors.
  [-20.4, -37, 0.2], [23.6, -37, 1.1], [-27.2, -63, 0.4], [18.9, -26, -0.2], [-31.2, -63.6, 1.4], [-17.6, -63.4, -0.8],
  [93.4, -33.6, 0.6, DECK], [62.4, -33.6, -0.4, DECK], [80.5, -112.4, 0.1],
];
const CONES: readonly (readonly [number, number])[] = [
  [-9.8, -30.6], [-4.4, -34.6], [-11, -34], [59, 15.6], [59, 24], [102.8, -3], [102.8, -13], [102.8, -55], [102.8, -62], [60, -51.8],
];
const DRAINS: readonly (readonly [number, number, number])[] = [[-20, -29.2, 0], [14, -29.2, 0], [-20, -35.1, 0], [14, -35.1, 0], [97.8, -40, Math.PI / 2], [97.8, -80, Math.PI / 2], [-6, -71, 0]];
const MANHOLES: readonly (readonly [number, number])[] = [[6, -66], [-6, -50], [101, -20], [70, 19]];

export function arrivalGroupItems(): GroupItem[] {
  return [
    ...SPILLS.flatMap(([x, z, turn, y]) => spill(x, z, turn, y)),
    ...CONES.map(([x, z], i) => item('cones', CONE, x, z, i, 0, x === 60 ? DECK : undefined)),
    ...DRAINS.map(([x, z, yaw]) => item('drains', DRAIN, x, z, yaw)),
    ...MANHOLES.map(([x, z]) => item('drains', MANHOLE, x, z)),
  ];
}

export function groupPlacements(course: BuiltCourse): PropPlacement[] {
  return arrivalGroupItems().map((g) => ({ key: g.key, role: 'clutter', x: g.x, y: (g.y ?? groundYAt(course, g.x, g.z) ?? 0) + g.lift, z: g.z, yaw: g.yaw, scale: 1 }));
}
