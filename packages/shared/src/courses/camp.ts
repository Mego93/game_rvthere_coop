import type { Surface } from '../constants';
import type { Box, BuiltCourse, GroundBox, GroundPatch, Spot } from '../course';
import { AXIS_Y, IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';
import { makePatch, terrainHeightAt, withTerrain } from '../terrain';
import { CAMP_SOLIDS } from './campProps';

// x east, z south: a clearing x -20 to 20 and z -15 to 15. The tent stands in the north (z -13 to -3) with its door in the south wall, the table inside it, and the buggy is parked south of the tent facing it.
const HALF_X = 20;
const NORTH = -15;
const SOUTH = 15;
// Far above the cloth and the low wall drawn: a player on a dune or a small tent must not jump over.
const WALL_HEIGHT = 7;
const WALL_HALF_THICKNESS = 0.15;
const TENT = { x0: -8, x1: 8, z0: -13, z1: -3 };
const DOOR = { x0: -2, x1: 2 };
const FLOOR = 0.05;
// The dunes lie in a strip along the west and the east fence; the middle, where the tent stands and the buggy rests, is flat.
const FLAT_HALF_X = 12;

const ground = (x0: number, x1: number, z0: number, z1: number, top: number, bottom: number, surface: Surface): GroundBox => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
  surface,
});

// A wall box from one end to the other along x or z, leaving the gap [from, to] open when given.
function wall(along: 'x' | 'z', at: number, from: number, to: number, gap?: readonly [number, number]): Box[] {
  const spans = gap ? [[from, gap[0]], [gap[1], to]] : [[from, to]];
  return spans.map(([a, b]) => {
    const mid = (a! + b!) / 2;
    const half = (b! - a!) / 2;
    return {
      center: along === 'x' ? vec3(mid, WALL_HEIGHT / 2, at) : vec3(at, WALL_HEIGHT / 2, mid),
      halfExtents: along === 'x' ? vec3(half, WALL_HEIGHT / 2, WALL_HALF_THICKNESS) : vec3(WALL_HALF_THICKNESS, WALL_HEIGHT / 2, half),
      rot: IDENTITY,
    };
  });
}

// Smooth mounds: each [x, z, height, radius] is a cosine bump, zero beyond its radius.
const mounds = (list: readonly (readonly [number, number, number, number])[]) => (x: number, z: number): number =>
  list.reduce((sum, [mx, mz, h, r]) => {
    const d = Math.hypot(x - mx, z - mz);
    return d >= r ? sum : sum + (h * (1 + Math.cos((Math.PI * d) / r))) / 2;
  }, 0);

const dunes = (id: string, x0: number, list: readonly (readonly [number, number, number, number])[]): GroundPatch =>
  makePatch(id, x0, NORTH, 1, HALF_X - FLAT_HALF_X, SOUTH - NORTH, mounds(list), 'sand');

const patches: GroundPatch[] = [
  dunes('dunes-west', -HALF_X, [[-19, -11, 1.5, 6.5], [-18, 3, 1.1, 6], [-18.5, 13, 0.9, 5]]),
  dunes('dunes-east', FLAT_HALF_X, [[19, -12, 1.2, 6], [18.5, 1, 1.5, 6.5], [18, 12, 0.9, 5]]),
];

const groundBoxes: GroundBox[] = [ground(-FLAT_HALF_X, FLAT_HALF_X, NORTH, SOUTH, 0, -1, 'sand'), ground(TENT.x0, TENT.x1, TENT.z0, TENT.z1, FLOOR, 0, 'dirt')];

const walls: Box[] = [
  // The fence round the clearing.
  ...wall('x', NORTH, -HALF_X, HALF_X),
  ...wall('x', SOUTH, -HALF_X, HALF_X),
  ...wall('z', -HALF_X, NORTH, SOUTH),
  ...wall('z', HALF_X, NORTH, SOUTH),
  // The tent: four walls, the door in the south one.
  ...wall('x', TENT.z0, TENT.x0, TENT.x1),
  ...wall('x', TENT.z1, TENT.x0, TENT.x1, [DOOR.x0, DOOR.x1]),
  ...wall('z', TENT.x0, TENT.z0, TENT.z1),
  ...wall('z', TENT.x1, TENT.z0, TENT.z1),
];

const spots: Spot[] = [{ id: 'camp-table', kind: 'kitchen', pos: vec3(0, FLOOR, -8), radius: 2.2 }];

const course: BuiltCourse = {
  id: 'camp',
  label: 'Desert camp',
  ground: groundBoxes,
  walls,
  props: [],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  checkpoints: [
    {
      id: 'cp-0',
      trigger: { center: vec3(0, 2, 8), halfExtents: vec3(6, 2, 6), rot: IDENTITY },
      spawn: { pos: vec3(0, 0, 8), rot: IDENTITY },
    },
  ],
  route: [
    [0, 8],
    [0, -8],
  ],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  killPlaneY: -20,
  targetTime: 1,
  spots,
};

const terrained = withTerrain(course, patches);
const solids: Box[] = CAMP_SOLIDS.map((s) => {
  const base = (s.lift ?? 0) + (terrainHeightAt(terrained, s.x, s.z) ?? (s.x > TENT.x0 && s.x < TENT.x1 && s.z > TENT.z0 && s.z < TENT.z1 ? FLOOR : 0));
  return { center: vec3(s.x, base + s.h / 2, s.z), halfExtents: vec3(s.w / 2, s.h / 2, s.d / 2), rot: quatFromAxisAngle(AXIS_Y, s.yaw) };
});

// The solid things' boxes are the last of the walls.
export const camp: BuiltCourse = deepFreeze({ ...terrained, walls: [...terrained.walls, ...solids] });
