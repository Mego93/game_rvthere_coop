import type { Blockage, JamQueue, Placed } from '../course';
import { IDENTITY, deepFreeze, quatFromAxisAngle, vec3, type Vec3 } from '../math';
import type { TrafficKind } from '../traffic';
import {
  QUARTER_ASPHALT, QUARTER_BLOCKS, QUARTER_KERB, QUARTER_OPEN, QUARTER_PARK, QUARTER_SOLIDS, QUARTER_STREET, QUARTER_WALL_HEIGHT, QUARTER_WORKS,
  complement, quarterFloor, quarterHeight, quarterInside,
  type QuarterBlock, type QuarterRect,
} from './quarterLayout';

// Wednesday's way through the quarter as data: metres, x east, z south.

const rect = (id: string, x0: number, x1: number, z0: number, z1: number): QuarterRect => ({ id, x0, x1, z0, z1 });

// Where the roadworks stood: a finished street, open paving across both of its mouths.
export const JAM_STREET = deepFreeze(rect('jam-street', 40 - QUARTER_STREET / 2, 40 + QUARTER_STREET / 2, -25.5, 44));

export const JAM_PAVEMENTS: readonly QuarterRect[] = deepFreeze(
  complement([...QUARTER_ASPHALT, QUARTER_PARK, JAM_STREET, ...complement([...QUARTER_OPEN, QUARTER_WORKS], 'closed')], 'pavement'),
);

export const jamFloor = (x: number, z: number): number => quarterFloor(x, z) + (JAM_PAVEMENTS.some((r) => quarterInside(r, x, z)) ? QUARTER_KERB : 0);
const onFloor = (x: number, z: number): Vec3 => vec3(x, jamFloor(x, z), z);

export const JAM_RIAD = deepFreeze({ ...rect('riad', -52.5, -36, -103, -85), floor: quarterHeight(-103) + QUARTER_KERB, h: 9 });

// What is left of a parcel around the riad; a narrow piece is only a wall.
function around(b: QuarterBlock): QuarterBlock[] {
  const r = JAM_RIAD;
  if (b.x1 <= r.x0 || b.x0 >= r.x1 || b.z1 <= r.z0 || b.z0 >= r.z1) return [b];
  const [z0, z1] = [Math.max(b.z0, r.z0), Math.min(b.z1, r.z1)];
  const pieces = [
    rect(`${b.id}-north`, b.x0, b.x1, b.z0, z0),
    rect(`${b.id}-south`, b.x0, b.x1, z1, b.z1),
    rect(`${b.id}-west`, b.x0, Math.max(b.x0, r.x0), z0, z1),
    rect(`${b.id}-east`, Math.min(b.x1, r.x1), b.x1, z0, z1),
  ];
  return pieces.filter((p) => p.x1 > p.x0 && p.z1 > p.z0).map((p) => {
    const narrow = Math.min(p.x1 - p.x0, p.z1 - p.z0) < 10;
    return { ...b, ...p, kind: narrow ? 'wall' : b.kind, h: narrow ? QUARTER_WALL_HEIGHT : b.h };
  });
}

// The quarter's blocks with the riad's place cut out of them; the riad itself is JAM_RIAD.
export const JAM_BLOCKS: readonly QuarterBlock[] = deepFreeze(QUARTER_BLOCKS.flatMap(around));

export const JAM_SOLIDS = deepFreeze(QUARTER_SOLIDS.filter((s) => s.key !== 'quarter.works.fence'));

export type JamBarrierKind = 'police' | 'van' | 'stalls';

// The closed sides: 3.5 m high for collisions, drawn by the client by kind.
export const JAM_BARRIER_HEIGHT = 3.5;
export const JAM_BARRIERS: readonly (QuarterRect & { kind: JamBarrierKind })[] = deepFreeze([
  { ...rect('remparts-west', 29.6, 30, 40, 60), kind: 'police' as const },
  { ...rect('remparts-east', 50, 50.4, 40, 60), kind: 'stalls' as const },
  { ...rect('safran-east', 47.5, 47.9, -37.5, -22.5), kind: 'van' as const },
  { ...rect('lanternes-north', -67.5, -52.5, -106.2, -105.8), kind: 'police' as const },
  { ...rect('boulevard-south', 30, 50, 302, 302.4), kind: 'stalls' as const },
]);

export const JAM_DIVIDER = deepFreeze({ ...rect('divider', 39.85, 40.15, 56, 300), h: 0.9, wall: 3.5 });

export const JAM_DOOR: Vec3 = deepFreeze(onFloor(-52.5, -94));
export const JAM_STOP_RECT = deepFreeze(rect('stop', -59.5, -55.7, -100, -88));
export const JAM_START = deepFreeze({ x: 43, z: 290 });

// The middle of the lane on the boulevard, between the divider and the kerb.
const LANE = (40.15 + 46) / 2;
const WEST = Math.PI / 2;

// The way through each blockage is this wide, between the two fixed vehicles.
export const JAM_WAY = 2.9;

export interface JamSite {
  pos: Vec3;
  // Heading of the route there.
  yaw: number;
  // The two fixed vehicles beside the way.
  flankers: { kind: TrafficKind; x: number; z: number; yaw: number }[];
  // The line only the car cannot cross, from wall to wall, until the blockage is open.
  closer: QuarterRect;
  // Where the drivers set down what they take out of the way, best first.
  kerb: [x: number, z: number][];
}

const FLANK = JAM_WAY / 2 + 0.9;

export const JAM_SITES: readonly JamSite[] = deepFreeze([
  {
    pos: onFloor(43.4, 175),
    yaw: 0,
    flankers: [{ kind: 'car', x: 43.4 - FLANK, z: 175, yaw: 0 }, { kind: 'car', x: 43.4 + FLANK, z: 175, yaw: 0 }],
    closer: rect('closer-scooter', 40.15, 50, 177.2, 177.6),
    kerb: [[48, 175], [48, 173], [48, 177], [48, 171], [48, 179], [48, 169]],
  },
  {
    pos: onFloor(40, 5),
    yaw: 0,
    flankers: [{ kind: 'car', x: 40 - FLANK, z: 5, yaw: 0 }, { kind: 'car', x: 40 + FLANK, z: 5, yaw: 0 }],
    closer: rect('closer-cart', 32.5, 47.5, 7.2, 7.6),
    kerb: [[45.8, 5], [34.2, 5], [45.8, 2], [34.2, 2], [45.8, 8], [34.2, 8], [45.8, -1], [34.2, -1], [45.8, 11], [34.2, 11]],
  },
  {
    pos: onFloor(-15, -30),
    yaw: WEST,
    flankers: [{ kind: 'car', x: -15, z: -30 + FLANK, yaw: WEST }, { kind: 'carriage', x: -15, z: -30 - FLANK, yaw: WEST }],
    closer: rect('closer-argument', -12.8, -12.4, -37.5, -22.5),
    kerb: [],
  },
]);

const prop = (id: string, kind: 'scooter' | 'cart' | 'crate', x: number, z: number, yaw = 0): Placed => ({
  id,
  kind,
  pose: { pos: onFloor(x, z), rot: yaw === 0 ? IDENTITY : quatFromAxisAngle(vec3(0, 1, 0), yaw) },
});

export const JAM_PROPS: readonly Placed[] = deepFreeze([
  // Fallen across the way.
  prop('jam-scooter', 'scooter', 43.4, 175, WEST),
  prop('jam-cart', 'cart', 39.7, 5, 1.2),
  prop('jam-crate-0', 'crate', 40.9, 6),
  prop('jam-crate-1', 'crate', 40.8, 3.9),
  prop('jam-crate-2', 'crate', 39, 3.6),
]);

export const JAM_BLOCKAGES: readonly Blockage[] = deepFreeze(
  (['scooter', 'cart', 'argument'] as const).map((kind, i): Blockage => {
    const { pos, yaw } = JAM_SITES[i]!;
    return {
      kind,
      pos,
      yaw,
      props: JAM_PROPS.filter((p) => (kind === 'scooter' ? p.kind === 'scooter' : kind === 'cart' && p.kind !== 'scooter')).map((p) => p.id),
      ...(kind === 'argument' ? { men: [onFloor(pos.x, pos.z - 0.8), onFloor(pos.x, pos.z + 0.8)] as [Vec3, Vec3] } : {}),
    };
  }),
);

export const JAM_VEHICLE_LENGTH: Readonly<Record<TrafficKind, number>> = { car: 4.4, scooter: 1.8, carriage: 4.6 };
// m between bumpers within a group of three.
const BUMPER = 1.2;

// Groups of three from the front of the queue back, on alternating sides; `front` is where the first bumper stands, `gap` what is free between groups.
function queue(blockage: number, points: [number, number][], front: number, gap: number, kinds: TrafficKind[]): JamQueue {
  let bumper = front;
  return {
    blockage,
    points,
    vehicles: kinds.map((kind, i) => {
      if (i > 0) bumper -= i % 3 === 0 ? gap : BUMPER;
      const along = bumper - JAM_VEHICLE_LENGTH[kind] / 2;
      bumper -= JAM_VEHICLE_LENGTH[kind];
      return { along, side: Math.floor(i / 3) % 2 === 0 ? 1 : -1, kind };
    }),
  };
}

// The corner into Rue du Safran, a quarter circle of this radius.
const CORNER = 6;
const corner: [number, number][] = Array.from({ length: 7 }, (_, k) => {
  const a = (k * Math.PI) / 12;
  return [40 - CORNER + CORNER * Math.cos(a), -30 + CORNER - CORNER * Math.sin(a)];
});

export const JAM_QUEUES: readonly JamQueue[] = deepFreeze([
  // From z 268; the front bumper at z 197.
  queue(0, [[LANE, 268], [LANE, 150]], 268 - 197, 11, ['car', 'scooter', 'car', 'car', 'carriage', 'car', 'scooter', 'car', 'car']),
  // From z 160, round the old gate; the front bumper at z 30.
  queue(1, [[LANE, 160], [LANE, 60], [40, 44], [40, -2]], 100 + Math.hypot(LANE - 40, 16) + 14, 30, ['car', 'car', 'scooter', 'carriage', 'car', 'car', 'car', 'scooter', 'car']),
  // Round the corner; the front bumper at x 7.
  queue(2, [[40, -10], ...corner, [-20, -30]], 14 + (CORNER * Math.PI) / 2 + (34 - 7), 15, ['car', 'scooter', 'car', 'car', 'carriage', 'car']),
]);

export const JAM_CHECKPOINTS: readonly { x: number; z: number; yaw: number }[] = deepFreeze([
  { x: JAM_START.x, z: JAM_START.z, yaw: 0 },
  // 8 m beyond each blockage, in the free lane.
  { x: 43.4, z: 167, yaw: 0 },
  { x: 40, z: -3, yaw: 0 },
  { x: -23, z: -30, yaw: WEST },
]);
