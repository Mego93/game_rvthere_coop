import type { Box, BuiltCourse, GroundBox } from '../course';
import { IDENTITY, deepFreeze, vec3 } from '../math';
import { makePatch, withTerrain } from '../terrain';
import {
  SOUK_AREAS, SOUK_BASE, SOUK_BOUNDS, SOUK_BUILDINGS, SOUK_LOOPS, SOUK_PARKING, SOUK_PERIMETER_HEIGHT, SOUK_POSTS, SOUK_ROOF, SOUK_SHOP, SOUK_SOLIDS, SOUK_SPOTS, SOUK_WALL_HEIGHT, soukFloor, soukSolidBox,
} from './soukLayout';

const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Box => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
});
const floorBox = (x0: number, x1: number, z0: number, z1: number, top: number): GroundBox => ({ ...box(x0, x1, z0, z1, SOUK_BASE, top), surface: 'road' });

const { deck, height, stairs } = SOUK_ROOF;
const roof: GroundBox[] = [
  floorBox(deck.x0, deck.x1, deck.z0, deck.z1, height),
  ...stairs.flatMap((s) => {
    const tread = (s.x1 - s.x0) / s.steps;
    const rise = Math.abs(s.to - s.from) / s.steps;
    // Each step's top is one rise further from the paving than the one before, from the low end.
    return Array.from({ length: s.steps }, (_, k) => floorBox(s.x0 + k * tread, s.x0 + (k + 1) * tread, s.z0, s.z1, s.to > s.from ? s.from + (k + 1) * rise : s.from - k * rise));
  }),
];

const { x0, x1, z0, z1 } = SOUK_BOUNDS;
const EDGE = 0.3;
const walls: Box[] = [
  ...SOUK_BUILDINGS.map((r) => box(r.x0, r.x1, r.z0, r.z1, SOUK_BASE, SOUK_WALL_HEIGHT)),
  box(x0 - EDGE, x1 + EDGE, z0 - EDGE, z0, SOUK_BASE, SOUK_PERIMETER_HEIGHT),
  box(x0 - EDGE, x1 + EDGE, z1, z1 + EDGE, SOUK_BASE, SOUK_PERIMETER_HEIGHT),
  box(x0 - EDGE, x0, z0, z1, SOUK_BASE, SOUK_PERIMETER_HEIGHT),
  box(x1, x1 + EDGE, z0, z1, SOUK_BASE, SOUK_PERIMETER_HEIGHT),
  ...SOUK_SOLIDS.map(soukSolidBox),
];

const start = { pos: SOUK_PARKING.pos, rot: IDENTITY };

const flat: BuiltCourse = {
  id: 'souk',
  label: 'The souk',
  ground: roof,
  walls,
  props: [],
  pickups: [],
  anchors: [],
  stops: [],
  coins: [],
  decor: [],
  ravines: [],
  checkpoints: [{ id: 'cp-0', trigger: box(start.pos.x - 6, start.pos.x + 6, start.pos.z - 6, start.pos.z + 6, 0, 4), spawn: start }],
  route: [
    [start.pos.x, start.pos.z],
    [start.pos.x, start.pos.z - 10],
  ],
  // Out of reach, under the kill plane: a story world is never won.
  finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY },
  killPlaneY: -20,
  targetTime: 1,
  spots: [...SOUK_SPOTS],
  areas: SOUK_AREAS.map((a) => ({ id: a.id, box: box(a.x0, a.x1, a.z0, a.z1, SOUK_BASE, SOUK_WALL_HEIGHT) })),
  market: { posts: [...SOUK_POSTS], loops: SOUK_LOOPS, quiet: [box(SOUK_SHOP.x0 - 1, SOUK_SHOP.x1 + 1, SOUK_SHOP.z0, SOUK_SHOP.z1, SOUK_BASE, SOUK_WALL_HEIGHT)] },
  parked: true,
};

export const souk: BuiltCourse = deepFreeze(withTerrain(flat, [makePatch('souk-paving', x0, z0, 1, x1 - x0, z1 - z0, soukFloor, 'road')]));
