import type { Box, GroundBox } from '../course';
import type { Surface } from '../constants';
import { IDENTITY, deepFreeze, vec3, type Vec3 } from '../math';

// The restaurant Palais Jade Mahalle as data: x east, z south, the street door in the south, the great room in the north.
// A yaw is 0 when the front faces north (-z), turning about +y.

export interface RoomRect {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

// An open part of a place: its floor is flat at `y`.
export interface RoomFloor extends RoomRect {
  y: number;
  surface: Surface;
}

// Every solid thing, walls included, with the key of what the client draws on it: `w` and `d` along x and z, `h` above `floor`.
export interface RoomSolid {
  key: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floor: number;
  // Which way its front looks.
  yaw: number;
}

export interface RoomPlace {
  x: number;
  z: number;
  y: number;
  yaw: number;
}

// Somewhere to sit: `seat` is the middle of the chair on the floor, `stand` where one gets up to.
export interface RoomSeat {
  id: string;
  seat: RoomPlace;
  stand: RoomPlace;
}

export const NORTH = 0;
export const WEST = Math.PI / 2;
export const SOUTH = Math.PI;
export const EAST = -Math.PI / 2;
export const roomFront = (yaw: number): { x: number; z: number } => ({ x: -Math.sin(yaw) || 0, z: -Math.cos(yaw) || 0 });

const floor = (id: string, x0: number, x1: number, z0: number, z1: number, y: number, surface: Surface = 'road'): RoomFloor => ({ id, x0, x1, z0, z1, y, surface });
const inside = (r: RoomRect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

// The floor under a point, or null in the walls; where two parts meet, the higher.
export function roomFloorAt(floors: readonly RoomFloor[], x: number, z: number): number | null {
  let y: number | null = null;
  for (const f of floors) if (inside(f, x, z)) y = Math.max(y ?? f.y, f.y);
  return y;
}

export const roomSolidBox = (s: RoomSolid): Box => ({ center: vec3(s.x, s.floor + s.h / 2, s.z), halfExtents: vec3(s.w / 2, s.h / 2, s.d / 2), rot: IDENTITY });

// The bottom of every floor and wall.
export const ROOM_BASE = -1.5;
export const roomGround = (floors: readonly RoomFloor[]): GroundBox[] =>
  floors.map((f) => ({ center: vec3((f.x0 + f.x1) / 2, (f.y + ROOM_BASE) / 2, (f.z0 + f.z1) / 2), halfExtents: vec3((f.x1 - f.x0) / 2, (f.y - ROOM_BASE) / 2, (f.z1 - f.z0) / 2), rot: IDENTITY, surface: f.surface }));

// A wall between two corners, from under the floor to `top`.
export const roomWall = (key: string, x0: number, x1: number, z0: number, z1: number, top: number): RoomSolid => ({ key, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: top - ROOM_BASE, floor: ROOM_BASE, yaw: 0 });

export const PALAIS_BOUNDS = deepFreeze({ id: 'bounds', x0: -13, x1: 13, z0: -21, z1: 28 });
// Heights of the walls over the courtyard's paving.
export const PALAIS_HEIGHTS = deepFreeze({ courtyard: 5.6, dining: 5.2, hall: 6.4 });
export const PALAIS_FLOOR = deepFreeze({ courtyard: 0, water: -0.06, pool: -0.25, dining: 0.3, hall: 0, terrace: 0.3 });
// The clear height of the two ways through.
export const PALAIS_DOOR = deepFreeze({ x: 1.2, height: 2.9 });
export const PALAIS_ARCH = deepFreeze({ x: 2.7, height: 4.3 });

export const PALAIS_ROOMS = deepFreeze({
  courtyard: { id: 'courtyard', x0: -8, x1: 8, z0: 9, z1: 27 },
  dining: { id: 'dining', x0: -7, x1: 7, z0: -5, z1: 8 },
  hall: { id: 'hall', x0: -12, x1: 12, z0: -20, z1: -5.6 },
});
export const PALAIS_POOLS: readonly RoomRect[] = deepFreeze([
  { id: 'pool-west', x0: -6.1, x1: -1.8, z0: 11.6, z1: 23.6 },
  { id: 'pool-east', x0: 1.8, x1: 6.1, z0: 11.6, z1: 23.6 },
]);

const F = PALAIS_FLOOR;
export const PALAIS_FLOORS: readonly RoomFloor[] = deepFreeze([
  // The courtyard is its paving round the pools.
  floor('yard-south', -8, 8, 23.6, 27, 0),
  floor('yard-west', -8, -6.1, 11.6, 23.6, 0),
  floor('path', -1.8, 1.8, 11.6, 23.6, 0),
  floor('yard-east', 6.1, 8, 11.6, 23.6, 0),
  floor('yard-north', -8, 8, 9, 11.6, 0),
  ...PALAIS_POOLS.map((p) => floor(p.id, p.x0, p.x1, p.z0, p.z1, F.pool, 'riverbed')),
  floor('door-step', -1.6, 1.6, 9, 9.5, 0.15),
  floor('door', -1.2, 1.2, 8, 9, F.dining),
  floor('dining', -7, 7, -5, 8, F.dining),
  // The musicians' dais.
  floor('dais', -7, -4.6, -4.4, 0.6, F.dining + 0.15),
  floor('arch', -2.7, 2.7, -5.6, -5, F.dining),
  floor('hall-step', -3.1, 3.1, -6.1, -5.6, 0.15),
  floor('hall', -12, 12, -20, -5.6, F.hall),
  floor('terrace-step', -12, 12, -17.4, -17, 0.15),
  floor('terrace', -12, 12, -20, -17.4, F.terrace),
]);
export const palaisFloorAt = (x: number, z: number): number | null => roomFloorAt(PALAIS_FLOORS, x, z);

// Things stand on the lowest floor under them.
const solidOn = (floorAt: (x: number, z: number) => number | null) => (key: string, x: number, z: number, w: number, d: number, h: number, yaw = 0): RoomSolid => {
  const under = [-0.49, 0, 0.49].flatMap((i) => [-0.49, 0, 0.49].map((j) => floorAt(x + i * w, z + j * d))).filter((y) => y !== null);
  return { key, x, z, w, d, h, floor: Math.min(...under), yaw };
};
export const roomSolids = solidOn;
const solid = solidOn(palaisFloorAt);
export const roomPlacer = (floorAt: (x: number, z: number) => number | null) => (x: number, z: number, yaw: number): RoomPlace => ({ x, z, y: floorAt(x, z) ?? 0, yaw });
const place = roomPlacer(palaisFloorAt);

const H = PALAIS_HEIGHTS;
const walls: RoomSolid[] = [
  roomWall('palais.wall.courtyard', -9, 9, 27, 28, H.courtyard),
  roomWall('palais.wall.courtyard', -9, -8, 9, 27, H.courtyard),
  roomWall('palais.wall.courtyard', 8, 9, 9, 27, H.courtyard),
  roomWall('palais.wall.facade', -9, -PALAIS_DOOR.x, 8, 9, H.courtyard),
  roomWall('palais.wall.facade', PALAIS_DOOR.x, 9, 8, 9, H.courtyard),
  roomWall('palais.wall.dining', -8, -7, -5, 8, H.dining),
  roomWall('palais.wall.dining', 7, 8, -5, 8, H.dining),
  roomWall('palais.wall.arch', -13, -PALAIS_ARCH.x, -5.6, -5, H.hall),
  roomWall('palais.wall.arch', PALAIS_ARCH.x, 13, -5.6, -5, H.hall),
  roomWall('palais.wall.hall', -13, -12, -20, -5.6, H.hall),
  roomWall('palais.wall.hall', 12, 13, -20, -5.6, H.hall),
  roomWall('palais.wall.hall', -13, 13, -21, -20, H.hall),
];

// The birthday table and its six chairs: four along the south side and one at each end, so that everyone sees the curtains.
export const PALAIS_TABLE = deepFreeze(solid('palais.table', 0, 3, 4.2, 1.1, 0.62));
const CHAIR = { side: 0.5, high: 1.02 };
const seatOf = (id: string, x: number, z: number, yaw: number, sx: number, sz: number): RoomSeat => ({ id, seat: place(x, z, yaw), stand: place(sx, sz, yaw) });
export const PALAIS_SEATS: readonly RoomSeat[] = deepFreeze([
  seatOf('seat-0', -1.5, 3.86, NORTH, -1.5, 4.5),
  seatOf('seat-1', -0.5, 3.86, NORTH, -0.5, 4.5),
  seatOf('seat-2', 0.5, 3.86, NORTH, 0.5, 4.5),
  seatOf('seat-3', 1.5, 3.86, NORTH, 1.5, 4.5),
  seatOf('seat-4', -2.42, 3, EAST, -3.05, 3),
  seatOf('seat-5', 2.42, 3, WEST, 3.05, 3),
]);

// A guest table with a chair on each side of it, along x.
const guestTable = (x: number, z: number): RoomSolid[] => [solid('palais.guestTable', x, z, 0.8, 0.8, 0.6), solid('palais.guestChair', x - 0.72, z, 0.48, 0.48, 0.95, EAST), solid('palais.guestChair', x + 0.72, z, 0.48, 0.48, 0.95, WEST)];
const GUEST_TABLES = [[-3.4, -8.6], [3.4, -8.6], [-3.4, -12.2], [3.4, -12.2], [-9.4, -8.6], [-9.4, -12.2], [-9.4, -15.2]] as const;

const goods: RoomSolid[] = [
  // The courtyard.
  ...[-2.25, 2.25].flatMap((x) => [12.8, 15.7, 18.6, 21.4].map((z) => solid('palais.fireBowl', x, z, 0.52, 0.52, 0.95))),
  ...[-7.45, 7.45].flatMap((x) => [12.6, 15.6, 18.6, 21.6].map((z) => solid('palais.planter', x, z, 0.8, 0.8, 0.62))),
  ...[-2, 2].map((x) => solid('palais.torch', x, 9.45, 0.4, 0.4, 1.7)),
  solid('palais.desk', 3.6, 10.1, 1.1, 0.5, 0.88, SOUTH),
  ...[-4.6, 4.6].map((x) => solid('palais.bench', x, 26.55, 2, 0.62, 0.42, NORTH)),
  ...[-7.4, 7.4].map((x) => solid('palais.urn', x, 26.4, 0.8, 0.8, 1.05)),
  ...[-6.8, 6.8].map((x) => solid('palais.urn', x, 9.6, 0.8, 0.8, 1.05)),
  // The dining room.
  ...[-4, 4].map((x) => solid('palais.candelabra', x, -4.3, 0.42, 0.42, 1.55)),
  solid('palais.sideboard', 6.7, 1.4, 0.55, 2.2, 0.8, WEST),
  solid('palais.cakeTrolley', 6.1, -3.9, 0.6, 0.9, 0.72),
  ...[-6.45, 6.45].map((x) => solid('palais.planter', x, 7.45, 0.8, 0.8, 0.62)),
  solid('palais.banquette', -6.6, 4.4, 0.7, 2.6, 0.85, EAST),
  solid('palais.guestTable', -5.6, 4.4, 0.8, 0.8, 0.6),
  solid('palais.banquette', 6.6, 5, 0.7, 2.2, 0.85, WEST),
  solid('palais.guestTable', 5.6, 5, 0.8, 0.8, 0.6),
  // The musicians' stools.
  ...([[-6.3, -3.5], [-6.3, -2.3], [-6.3, -1.1], [-6.3, 0.1]] as const).map(([x, z]) => solid('palais.stool', x, z, 0.4, 0.4, 0.38, EAST)),
  // The great room.
  ...[-6.4, 6.4].flatMap((x) => [-7.4, -11, -14.6].map((z) => solid('palais.column', x, z, 0.52, 0.52, H.hall - F.hall))),
  ...GUEST_TABLES.flatMap(([x, z]) => guestTable(x, z)),
  solid('palais.bar', 9.9, -11, 0.7, 5.6, 0.92, WEST),
  solid('palais.barShelf', 11.78, -11, 0.44, 5.6, 2.5, WEST),
  ...[-9, -10.3, -11.6, -12.9].map((z) => solid('palais.barStool', 9.15, z, 0.36, 0.36, 0.62, EAST)),
  ...[-5, 5].map((x) => solid('palais.divan', x, -19.55, 3.4, 0.86, 0.72, SOUTH)),
  ...[-5, 5].map((x) => solid('palais.trayTable', x, -18.35, 0.7, 0.7, 0.42)),
  solid('palais.fountain', 0, -19.2, 1.7, 1.5, 0.75, SOUTH),
  ...[-11.4, 11.4].map((x) => solid('palais.planter', x, -19.4, 0.8, 0.8, 0.62)),
  ...[-11.5, 11.5].map((x) => solid('palais.urn', x, -6.2, 0.8, 0.8, 1.05)),
];

export const PALAIS_SOLIDS: readonly RoomSolid[] = deepFreeze([...walls, PALAIS_TABLE as RoomSolid, ...PALAIS_SEATS.map((s) => solid('palais.chair', s.seat.x, s.seat.z, CHAIR.side, CHAIR.side, CHAIR.high, s.seat.yaw)), ...goods]);

// Where the group comes in, facing the doors.
export const PALAIS_START = deepFreeze(place(0, 24.9, NORTH));

// Two couples dance at a time, hand in hand, between the table and the curtains.
export interface PalaisDance {
  id: string;
  friend: RoomPlace;
  dancer: RoomPlace;
}
const dance = (id: string, x: number, z: number): PalaisDance => ({ id, friend: place(x - 0.36, z, EAST), dancer: place(x + 0.36, z, WEST) });
export const PALAIS_DANCES: readonly PalaisDance[] = deepFreeze([dance('dance-west', -2.5, -0.7), dance('dance-east', 2.5, -0.7)]);

// Luiz's three places: his chair, where he is pulled to in the finale, and where the cake stops before him.
export const PALAIS_LUIZ = deepFreeze({ seat: 'seat-1', finale: place(0, -2.6, SOUTH), cake: place(0, 1.75, SOUTH) });

// Those who come to the table stand here to ask; the photographer needs the whole table in view.
export const PALAIS_ASK = deepFreeze({ waiter: place(1.1, 1.95, SOUTH), fire: place(0, -1.1, SOUTH), photographer: place(0, 0.2, SOUTH) });
// The candle dancers' way round the table and its chairs, closed.
export const PALAIS_ROUND: readonly (readonly [number, number])[] = deepFreeze([[-3.1, 1.7], [0, 1.4], [3.1, 1.7], [3.7, 3.1], [3.2, 4.7], [0, 5.2], [-3.2, 4.7], [-3.7, 3.1]]);
// The waiter's way from the sideboard to the table and back.
export const PALAIS_SERVICE: readonly (readonly [number, number])[] = deepFreeze([[5.7, 1.4], [3.6, 1.2], [1.1, 1.95], [3.6, 1.2]]);

export type PalaisRole = 'dancer' | 'candle' | 'fire' | 'oud' | 'violin' | 'drum' | 'tambourine' | 'waiter' | 'photographer' | 'host' | 'barman' | 'guest';
export interface RoomPerson<Role extends string = string> {
  id: string;
  role: Role;
  at: RoomPlace;
  // On a chair, a stool or a divan of the solids.
  seated: boolean;
}
const person = (id: string, role: PalaisRole, x: number, z: number, yaw: number, seated = false): RoomPerson<PalaisRole> => ({ id, role, at: place(x, z, yaw), seated });

export const PALAIS_PEOPLE: readonly RoomPerson<PalaisRole>[] = deepFreeze([
  person('dancer-0', 'dancer', -3.3, -3.2, SOUTH),
  person('dancer-1', 'dancer', 3.3, -3.2, SOUTH),
  person('dancer-2', 'dancer', -2.4, -4.3, SOUTH),
  person('dancer-3', 'dancer', 2.4, -4.3, SOUTH),
  person('candle-0', 'candle', -1.2, -6.9, SOUTH),
  person('candle-1', 'candle', 0, -7.4, SOUTH),
  person('candle-2', 'candle', 1.2, -6.9, SOUTH),
  person('fire-0', 'fire', 4.9, -3.4, SOUTH),
  person('band-0', 'oud', -6.3, -3.5, EAST, true),
  person('band-1', 'violin', -6.3, -2.3, EAST, true),
  person('band-2', 'drum', -6.3, -1.1, EAST, true),
  person('band-3', 'tambourine', -6.3, 0.1, EAST, true),
  person('waiter-0', 'waiter', 5.7, 1.4, WEST),
  person('photographer-0', 'photographer', 5.6, -1.6, WEST),
  person('host-0', 'host', 3.6, 9.55, SOUTH),
  person('barman-0', 'barman', 10.95, -10.4, WEST),
  person('guest-0', 'guest', -4.12, -8.6, EAST, true),
  person('guest-1', 'guest', -2.68, -8.6, WEST, true),
  person('guest-2', 'guest', 2.68, -8.6, EAST, true),
  person('guest-3', 'guest', 4.12, -8.6, WEST, true),
  person('guest-4', 'guest', 4.12, -12.2, WEST, true),
  person('guest-5', 'guest', -4.12, -12.2, EAST, true),
  person('guest-6', 'guest', -2.68, -12.2, WEST, true),
  person('guest-7', 'guest', -10.12, -8.6, EAST, true),
  person('guest-8', 'guest', -8.68, -8.6, WEST, true),
  person('guest-9', 'guest', 8.75, -7.6, EAST),
  person('guest-10', 'guest', 9.4, -7.45, WEST),
  person('guest-11', 'guest', -5.4, -19.5, SOUTH, true),
  person('guest-12', 'guest', -4.5, -19.5, SOUTH, true),
  person('guest-13', 'guest', -6.55, 4.1, EAST, true),
  person('guest-14', 'guest', 6.55, 5.2, WEST, true),
]);

// Lamps by colour and reach; the client bakes the light of the place from them.
export interface RoomLamp {
  at: Vec3;
  colour: number;
  radius: number;
  strength: number;
}
