import { deepFreeze, vec3 } from '../math';
import { EAST, NORTH, SOUTH, WEST, roomFloorAt, roomPlacer, roomSolids, roomWall, type RoomFloor, type RoomLamp, type RoomPlace, type RoomRect, type RoomSolid } from './palaisLayout';

// The Riad Aïe Aïe inside, as data: 22 m east to west, 16 m north to south. A yaw is 0 when the front faces north (-z).

export const RIAD_BOUNDS = deepFreeze({ id: 'bounds', x0: -11, x1: 11, z0: -8, z1: 8 });
// Two floors: the gallery upstairs is scenery, its floor at `gallery`.
export const RIAD_HEIGHTS = deepFreeze({ walls: 7, gallery: 3.5 });
export const RIAD_POOL: RoomRect = deepFreeze({ id: 'pool', x0: -3, x1: 3, z0: -1.75, z1: 1.75 });
const POOL_FLOOR = -0.25;

const floor = (id: string, x0: number, x1: number, z0: number, z1: number, y = 0, surface: RoomFloor['surface'] = 'road'): RoomFloor => ({ id, x0, x1, z0, z1, y, surface });
const P = RIAD_POOL;
const B = RIAD_BOUNDS;
export const RIAD_FLOORS: readonly RoomFloor[] = deepFreeze([
  floor('north', B.x0, B.x1, B.z0, P.z0),
  floor('south', B.x0, B.x1, P.z1, B.z1),
  floor('west', B.x0, P.x0, P.z0, P.z1),
  floor('east', P.x1, B.x1, P.z0, P.z1),
  floor(P.id, P.x0, P.x1, P.z0, P.z1, POOL_FLOOR, 'riverbed'),
]);
export const riadFloorAt = (x: number, z: number): number | null => roomFloorAt(RIAD_FLOORS, x, z);

const solid = roomSolids(riadFloorAt);
const place = roomPlacer(riadFloorAt);

// The door from the street, in the west wall; the group comes in facing the pool.
export const RIAD_DOOR = deepFreeze({ x: B.x0, z: 0, width: 1.6, height: 2.8 });
export const RIAD_START: RoomPlace = deepFreeze(place(-9, 0, EAST));

// Six tables in a curve round the north of the pool, in the order of the friends; heads to the north.
export const RIAD_TABLE_SIZE = deepFreeze({ w: 0.8, d: 2, h: 0.75 });
const TABLES: readonly (readonly [x: number, z: number])[] = [[-7, -2.7], [-4.4, -4.1], [-1.5, -4.8], [1.5, -4.8], [4.4, -4.1], [7, -2.7]];
export const RIAD_TABLES: readonly RoomPlace[] = deepFreeze(TABLES.map(([x, z]) => place(x, z, NORTH)));
// Each table's masseur stands at its west side.
export const RIAD_MASSEURS: readonly RoomPlace[] = deepFreeze(TABLES.map(([x, z]) => place(x - 0.85, z, EAST)));

// The tea: a low round table south-east of the pool and six chairs round it, in the friends' order.
export const RIAD_TEA_TABLE = deepFreeze({ x: 5.6, z: 4.7 });
const TEA_RADIUS = 1.5;
export const RIAD_TEA: readonly RoomPlace[] = deepFreeze(
  Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    const [dx, dz] = [Math.cos(a) * TEA_RADIUS, Math.sin(a) * TEA_RADIUS];
    // Facing the table.
    return place(RIAD_TEA_TABLE.x + dx, RIAD_TEA_TABLE.z + dz, Math.atan2(dx, dz));
  }),
);
const CHAIR = { side: 0.55, high: 0.9 };

const H = RIAD_HEIGHTS.walls;
const walls: RoomSolid[] = [
  roomWall('riad.wall', B.x0 - 1, B.x1 + 1, B.z0 - 1, B.z0, H),
  roomWall('riad.wall', B.x0 - 1, B.x1 + 1, B.z1, B.z1 + 1, H),
  roomWall('riad.wall', B.x0 - 1, B.x0, B.z0, B.z1, H),
  roomWall('riad.wall', B.x1, B.x1 + 1, B.z0, B.z1, H),
];

const goods: RoomSolid[] = [
  // The gallery's columns.
  ...[-8.9, -3.4, 3.4, 8.9].map((x) => solid('riad.column', x, -6.5, 0.4, 0.4, RIAD_HEIGHTS.gallery)),
  ...[-8.9, -3.4, 0.4].map((x) => solid('riad.column', x, 6.5, 0.4, 0.4, RIAD_HEIGHTS.gallery)),
  ...[-2.6, 2.6].map((z) => solid('riad.column', 8.9, z + 0.4, 0.4, 0.4, RIAD_HEIGHTS.gallery)),
  solid('riad.bananaTree', -10.2, -6.6, 1.2, 1.2, 3.6),
  solid('riad.oliveTree', -10.2, 6.6, 1.2, 1.2, 2.8),
  ...([[9.8, -6.8], [10.2, -5.6], [-6.2, 7.3]] as const).map(([x, z]) => solid('riad.cactus', x, z, 0.6, 0.6, 1.6)),
  // Large pierced lanterns, standing.
  ...([[-3.7, -2.4], [3.7, -2.4], [-3.7, 2.4], [3.3, 2.4]] as const).map(([x, z]) => solid('riad.lantern', x, z, 0.45, 0.45, 1.1)),
  ...[-6, 0, 6].map((x) => solid('riad.towelShelf', x, -7.7, 1.8, 0.45, 1.3, SOUTH)),
  solid('riad.teaTable', RIAD_TEA_TABLE.x, RIAD_TEA_TABLE.z, 1.2, 1.2, 0.45),
  solid('riad.divan', -2.5, 7.4, 3, 0.9, 0.7, NORTH),
  solid('riad.sideboard', 10.6, 4.7, 0.5, 2.4, 0.85, WEST),
];

export const RIAD_SOLIDS: readonly RoomSolid[] = deepFreeze([
  ...walls,
  ...RIAD_TABLES.map((t) => solid('riad.table', t.x, t.z, RIAD_TABLE_SIZE.w, RIAD_TABLE_SIZE.d, RIAD_TABLE_SIZE.h)),
  ...RIAD_TEA.map((s) => solid('riad.chair', s.x, s.z, CHAIR.side, CHAIR.side, CHAIR.high, s.yaw)),
  ...goods,
]);

// Lamps by colour and reach: the pool's deep blue against warm gold.
export const RIAD_LAMPS: readonly RoomLamp[] = deepFreeze([
  ...[-1.8, 1.8].map((x) => ({ at: vec3(x, -0.1, 0), colour: 0x2f6bff, radius: 9, strength: 1.4 })),
  ...([[-3.7, -2.4], [3.7, -2.4], [-3.7, 2.4], [3.3, 2.4]] as const).map(([x, z]) => ({ at: vec3(x, 1.2, z), colour: 0xffb45a, radius: 5, strength: 0.9 })),
  ...[-7, 7].flatMap((x) => [-6, 6].map((z) => ({ at: vec3(x, 3, z), colour: 0xffc878, radius: 7, strength: 0.7 }))),
]);
