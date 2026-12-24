import type { Box, BuiltCourse } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { PALAIS_BOUNDS, PALAIS_FLOORS, PALAIS_SOLIDS, PALAIS_START, ROOM_BASE, roomGround, roomSolidBox, type RoomFloor, type RoomPlace, type RoomSolid } from './palaisLayout';

// Every world has a vehicle: here it waits on a pad of its own, far outside the walls.
export const ROOM_CAR = deepFreeze({ x: 70, z: 0, half: 8 });

// A place on foot, with no game in it: its floors, its solids and where one comes in.
export function buildRoom(id: string, label: string, floors: readonly RoomFloor[], solids: readonly RoomSolid[], start: RoomPlace, box: Box): BuiltCourse {
  const pad = { center: vec3(ROOM_CAR.x, ROOM_BASE / 2, ROOM_CAR.z), halfExtents: vec3(ROOM_CAR.half, -ROOM_BASE / 2, ROOM_CAR.half), rot: IDENTITY, surface: 'road' as const };
  return deepFreeze({
    id,
    label,
    ground: [...roomGround(floors), pad],
    walls: solids.map(roomSolidBox),
    props: [],
    pickups: [],
    anchors: [],
    stops: [],
    coins: [],
    decor: [],
    ravines: [],
    checkpoints: [{ id: 'cp-0', trigger: box, spawn: { pos: vec3(ROOM_CAR.x, 0, ROOM_CAR.z), rot: quatFromAxisAngle(AXIS_Y, 0) } }],
    route: [
      [start.x, start.z],
      [start.x, start.z - 5],
    ],
    // Out of reach, under the kill plane: a story world is never won.
    finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
    playerStart: { pos: vec3(start.x, start.y, start.z), yaw: start.yaw },
    killPlaneY: -20,
    targetTime: 1,
    parked: true,
  } satisfies BuiltCourse);
}

const { x0, x1, z0, z1 } = PALAIS_BOUNDS;
export const palais: BuiltCourse = buildRoom('palais', 'Palais Jade Mahalle', PALAIS_FLOORS, PALAIS_SOLIDS, PALAIS_START, { center: vec3((x0 + x1) / 2, 2, (z0 + z1) / 2), halfExtents: vec3((x1 - x0) / 2, 4, (z1 - z0) / 2), rot: IDENTITY });
