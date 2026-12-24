import { deepFreeze } from '../math';
import {
  EAST, NORTH, SOUTH, WEST, roomFloorAt, roomPlacer, roomSolids, roomWall, type RoomFloor, type RoomPerson, type RoomPlace, type RoomSolid,
} from './palaisLayout';

// The Casino Thé à la Menthe as data: x east, z south, the door in the south, the slot machines on a gallery in the west.

export const CASINO_BOUNDS = deepFreeze({ id: 'bounds', x0: -10, x1: 10, z0: -8, z1: 8 });
export const CASINO_ROOM = deepFreeze({ id: 'room', x0: -9, x1: 9, z0: -7, z1: 7 });
export const CASINO_HEIGHT = 4.9;
export const CASINO_GALLERY = 0.3;

const floor = (id: string, x0: number, x1: number, z0: number, z1: number, y: number): RoomFloor => ({ id, x0, x1, z0, z1, y, surface: 'road' });
export const CASINO_FLOORS: readonly RoomFloor[] = deepFreeze([
  floor('gallery', -9, -5.6, -7, 7, CASINO_GALLERY),
  floor('gallery-step', -5.6, -5.2, -7, 7, CASINO_GALLERY / 2),
  floor('room', -5.2, 9, -7, 7, 0),
]);
export const casinoFloorAt = (x: number, z: number): number | null => roomFloorAt(CASINO_FLOORS, x, z);
const solid = roomSolids(casinoFloorAt);
const place = roomPlacer(casinoFloorAt);

// The roulette table: the wheel at its west end, the cloth at its east.
export const CASINO_TABLE = deepFreeze(solid('casino.roulette', 0.9, -0.5, 3.6, 1.5, 0.68));
export const CASINO_WHEEL = deepFreeze({ x: -0.15, z: -0.5, y: 0.68, radius: 0.42 });
// The pockets of a single-zero wheel, clockwise.
export const CASINO_WHEEL_ORDER: readonly number[] = deepFreeze([0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]);
export const CASINO_RED: readonly number[] = deepFreeze([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type CasinoCell = number | 'dozen-1' | 'dozen-2' | 'dozen-3' | 'even' | 'odd' | 'red' | 'black';
export interface ClothCell {
  cell: CasinoCell;
  x: number;
  z: number;
  w: number;
  d: number;
}
const CELL = { w: 0.145, d: 0.2, x: 0.68, z: -0.92 };
// The cloth as painted, so that a chip can be put on any bet: three rows of twelve, the zero before them, the dozens and the even chances on the south side.
export const CASINO_CLOTH: readonly ClothCell[] = deepFreeze([
  { cell: 0, x: CELL.x - CELL.w / 2, z: CELL.z + CELL.d * 1.5, w: CELL.w, d: CELL.d * 3 },
  ...Array.from({ length: 36 }, (_, i): ClothCell => ({ cell: i + 1, x: CELL.x + CELL.w * (Math.floor(i / 3) + 0.5), z: CELL.z + CELL.d * (2.5 - (i % 3)), w: CELL.w, d: CELL.d })),
  ...(['dozen-1', 'dozen-2', 'dozen-3'] as const).map((cell, i): ClothCell => ({ cell, x: CELL.x + CELL.w * (i * 4 + 2), z: CELL.z + CELL.d * 3.4, w: CELL.w * 4, d: CELL.d * 0.8 })),
  ...(['even', 'red', 'black', 'odd'] as const).map((cell, i): ClothCell => ({ cell, x: CELL.x + CELL.w * (i * 3 + 1.5), z: CELL.z + CELL.d * 4.2, w: CELL.w * 3, d: CELL.d * 0.8 })),
]);

const H = CASINO_HEIGHT;
const walls: RoomSolid[] = [
  roomWall('casino.wall', -10, 10, 7, 8, H),
  roomWall('casino.wall', -10, 10, -8, -7, H),
  roomWall('casino.wall', -10, -9, -7, 7, H),
  roomWall('casino.wall', 9, 10, -7, 7, H),
];

const SLOTS = [-5.7, -4.6, -3.5, -2.4, -1.3, 1.3, 2.4, 3.5, 4.6, 5.7] as const;
const goods: RoomSolid[] = [
  ...SLOTS.flatMap((z) => [solid('casino.slot', -8.62, z, 0.68, 0.72, 1.62, EAST), solid('casino.stool', -7.85, z, 0.36, 0.36, 0.46, WEST)]),
  solid('casino.teapot', -8.35, 0, 1.1, 1.1, 1.9, EAST),
  ...([[-4.2, -3.6], [-4.2, 3.6], [5.6, 3.6]] as const).map(([x, z]) => solid('casino.column', x, z, 0.5, 0.5, H)),
  solid('casino.bar', 4.6, -4.9, 4.8, 0.7, 0.92, SOUTH),
  solid('casino.barShelf', 4.6, -6.78, 4.8, 0.44, 2.6, SOUTH),
  ...[2.9, 4.1, 5.3, 6.5].map((x) => solid('casino.barStool', x, -4.2, 0.36, 0.36, 0.62, NORTH)),
  solid('casino.cage', -1.9, -6.35, 2.8, 1.3, 2.7, SOUTH),
  solid('casino.sofa', 8.5, 0.4, 0.86, 2.6, 0.74, WEST),
  solid('casino.lowTable', 7.35, 0.4, 0.62, 1.1, 0.4),
  solid('casino.sofa', 7.4, 6.5, 2.4, 0.86, 0.74, NORTH),
  solid('casino.trayTable', 7.4, 5.4, 0.7, 0.7, 0.42),
  ...[-3.3, 3.3].map((x) => solid('casino.planter', x, 6.5, 0.8, 0.8, 0.62)),
  solid('casino.planter', 8.5, -2.4, 0.8, 0.8, 0.62),
  solid('casino.planter', -4.7, -6.5, 0.8, 0.8, 0.62),
  // The velvet ropes before the cashier's window.
  ...[-3.3, -0.5].map((x) => solid('casino.rope', x, -4.85, 0.3, 1.6, 0.76)),
];

export const CASINO_SOLIDS: readonly RoomSolid[] = deepFreeze([...walls, CASINO_TABLE as RoomSolid, ...goods]);

export const CASINO_START = deepFreeze(place(0, 4.3, NORTH));
// The friends' six places at the table, and Luiz's beside it when he came by taxi.
export const CASINO_PLACES: readonly (RoomPlace & { id: string })[] = deepFreeze([
  { id: 'place-0', ...place(-0.3, 0.62, NORTH) },
  { id: 'place-1', ...place(0.5, 0.62, NORTH) },
  { id: 'place-2', ...place(1.3, 0.62, NORTH) },
  { id: 'place-3', ...place(2.1, 0.62, NORTH) },
  { id: 'place-4', ...place(3.08, -0.15, WEST) },
  { id: 'place-5', ...place(2.3, -1.62, SOUTH) },
]);
export const CASINO_LUIZ = deepFreeze(place(3.15, -1.35, WEST + 0.6));

export type CasinoRole = 'croupier' | 'barman' | 'cashier' | 'doorman' | 'waiter' | 'player' | 'guest';
const person = (id: string, role: CasinoRole, x: number, z: number, yaw: number, seated = false): RoomPerson<CasinoRole> => ({ id, role, at: place(x, z, yaw), seated });
export const CASINO_PEOPLE: readonly RoomPerson<CasinoRole>[] = deepFreeze([
  person('croupier-0', 'croupier', 0.6, -1.65, SOUTH),
  person('barman-0', 'barman', 4.2, -5.9, SOUTH),
  person('cashier-0', 'cashier', -1.9, -6.45, SOUTH),
  person('doorman-0', 'doorman', 1.7, 6.55, NORTH),
  person('waiter-0', 'waiter', 6.4, -1.6, WEST),
  person('player-0', 'player', -7.85, -4.6, WEST, true),
  person('player-1', 'player', -7.85, -1.3, WEST, true),
  person('player-2', 'player', -7.85, 2.4, WEST, true),
  person('player-3', 'player', -7.85, 4.6, WEST, true),
  person('guest-0', 'guest', 4.1, -4.2, NORTH, true),
  person('guest-1', 'guest', 5.3, -4.2, NORTH, true),
  person('guest-2', 'guest', 8.45, -0.1, WEST, true),
  person('guest-3', 'guest', 8.45, 0.9, WEST, true),
  person('guest-4', 'guest', 7, 6.45, NORTH, true),
  person('guest-5', 'guest', -6.6, 0.4, WEST),
]);
