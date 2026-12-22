import { ARRIVAL_BUILDINGS, ARRIVAL_ROUTES, ARRIVAL_STAIRS, ARRIVAL_ZONES, type Box, type BuiltCourse } from '@lodgy/shared';
import type { Avoid } from './dressMap';

// The arrival's dressing, in the course's frame (x east, z south, the route runs toward -z). The shared course owns every collision box; the scene draws real models over them, and these are the numbers that tie the two together.

export type BuildingKey = (typeof ARRIVAL_BUILDINGS)[number]['key'];

export function buildingOf(key: BuildingKey) {
  return ARRIVAL_BUILDINGS.find((b) => b.key === key)!;
}

// The car park deck's top, and the height of the garage model's second-floor slab in its own metres: the model is scaled in height until that slab is the deck.
export const DECK_TOP = 3.5;
export const GARAGE_FLOOR = 4.4;
// The model's slab sits this far over the deck, so it is what is seen (its concrete and parking lines) and the deck box under it never shares its plane.
export const GARAGE_LIFT = 0.03;
// Only the slab is drawn: the garage's other floors, its roof and its pillars would stand in the camera's way and in the players'.
export const GARAGE_BAND = { from: DECK_TOP - 0.1, to: DECK_TOP + 0.2 };
export const GARAGE_PARTS = ['Cube_0'];

export function garageFit(): { scaleY: number; offsetY: number } {
  return { scaleY: DECK_TOP / GARAGE_FLOOR, offsetY: GARAGE_LIFT };
}

// The deck's sides drawn as a podium of light concrete, a hair outside the deck box.
export const PODIUM_COLOUR = 0xb9b6ad;
export const PARAPET_COLOUR = 0xc9c6bd;

// The rectangles composed by hand in the shared course (the terminal, the jet bridge, the plane and its stair), where the ground's highest surface is an upper floor.
export const COMPOSED_RECTS: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  ...ARRIVAL_ZONES.filter((z) => z.name !== 'apron'),
  ...ARRIVAL_STAIRS.filter((s) => s.id === 'aircraft-stair').map((s) => ({ x0: s.x0, x1: s.x1, z0: ARRIVAL_ZONES.find((z) => z.floor === s.top && z.name === 'bridge+cabin')!.z1, z1: s.zFoot })),
];

export const composedAt = (x: number, z: number, margin = 0): boolean => COMPOSED_RECTS.some((r) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin);

export function terminalFront(course: BuiltCourse): Box[] {
  const terminal = buildingOf('terminal');
  const frontZ = terminal.center.z - terminal.size.z / 2;
  return course.walls
    .filter((w) => Math.abs(w.center.z - frontZ) < 0.2 && w.halfExtents.y * 2 >= terminal.size.y - 0.01 && w.halfExtents.z < 0.5)
    .sort((a, b) => a.center.x - b.center.x);
}

export function terminalDoors(course: BuiltCourse): [number, number][] {
  const front = terminalFront(course);
  const doors: [number, number][] = [];
  for (let i = 1; i < front.length; i++) doors.push([front[i - 1]!.center.x + front[i - 1]!.halfExtents.x, front[i]!.center.x - front[i]!.halfExtents.x]);
  return doors;
}

// The main terminal: the concourse model's wavy glass roof over the hall's walls. The model is a roof on legs: its height in its own metres, and the height below which only the legs are (they are cut away).
export const CONCOURSE = { height: 5.55, legsTop: 2.3 };
export const ROOF_OVERHANG = 0.8;

// Where the roof goes: its box (a little wider than the walls, stretched to fit), the lift that sets the lowest of the roof on the top of the walls, and the world height of the cut.
export function terminalRoof(): { center: { x: number; z: number }; size: { x: number; y: number; z: number }; lift: number; clipY: number } {
  const t = buildingOf('terminal');
  const lift = t.size.y - CONCOURSE.legsTop;
  return { center: { x: t.center.x, z: t.center.z }, size: { x: t.size.x + 2 * ROOF_OVERHANG, y: CONCOURSE.height, z: t.size.z + 2 * ROOF_OVERHANG }, lift, clipY: t.size.y };
}

// Whether a camera at (x, y, z) is in the hall's footprint and above the roof's underside, where the roof would hide the players from it.
export function roofBlocks(camera: { x: number; y: number; z: number }): boolean {
  const t = buildingOf('terminal');
  return Math.abs(camera.x - t.center.x) < t.size.x / 2 + ROOF_OVERHANG && Math.abs(camera.z - t.center.z) < t.size.z / 2 + ROOF_OVERHANG && camera.y > t.size.y - 0.3;
}

// The light the hall is given: a pale stone floor, ceiling light strips, and (desktop only) three lamps.
export const HALL_FLOOR_COLOUR = 0xd9d4c8;
export const HALL_WALL_COLOUR = 0xf0efe8;
export const HALL_LAMPS: readonly { x: number; z: number }[] = [{ x: -26, z: -7 }, { x: 0, z: -7 }, { x: 26, z: -7 }];

export type CoverKind = 'planter' | 'desk' | 'taxi' | 'sedan' | 'hatch' | 'minibus';

export interface CoverPiece {
  kind: CoverKind;
  box: Box;
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

// Which model a cover box is drawn as, by its size: planters 3 x 1 x 1.2, check-in desks 8 x 1.1 x 1.2, cars 4.4 x 1.5 x 1.9 (a taxi on the ground, a sedan or hatch on the deck) and the minibus 7 x 2.2 x 2.4.
export function coverPieces(course: BuiltCourse): CoverPiece[] {
  const pieces: CoverPiece[] = [];
  let parked = 0;
  for (const box of course.walls) {
    const h = box.halfExtents;
    if (near(h.x, 1.5) && near(h.y, 0.5) && near(h.z, 0.6)) pieces.push({ kind: 'planter', box });
    else if (near(h.x, 4) && near(h.y, 0.55) && near(h.z, 0.6)) pieces.push({ kind: 'desk', box });
    else if (near(h.x, 2.2) && near(h.y, 0.75) && near(h.z, 0.95)) pieces.push({ kind: box.center.y - h.y < 0.5 ? 'taxi' : parked++ % 2 === 0 ? 'sedan' : 'hatch', box });
    else if (near(h.x, 3.5) && near(h.y, 1.1) && near(h.z, 1.2)) pieces.push({ kind: 'minibus', box });
  }
  return pieces;
}

export interface Container {
  x: number;
  y: number;
  z: number;
  size: { x: number; y: number; z: number };
}

// The rental office as a stack of shipping containers over its box: three along its width, three deep and two high, the middle column left out (nobody sees it).
export function officeContainers(): Container[] {
  const office = buildingOf('rentalOffice');
  const cols = 3;
  const rows = 3;
  const levels = 2;
  const size = { x: office.size.x / cols, y: office.size.y / levels, z: office.size.z / rows };
  const out: Container[] = [];
  for (let level = 0; level < levels; level++) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (i === 1 && j === 1) continue;
        out.push({ x: office.center.x - office.size.x / 2 + (i + 0.5) * size.x, y: level * size.y, z: office.center.z - office.size.z / 2 + (j + 0.5) * size.z, size });
      }
    }
  }
  return out;
}

// The sign over the office, facing the stop: on the face toward +z.
export const RENTAL_SIGN = { text: 'Car Rental', width: 7, height: 1.3, y: 4.1 };

// Two buildings far off beyond the district's boundary walls, for a skyline: the concourse beyond the west wall and the shop beyond the east. Nothing can be walked there; the land they stand on is the course's red earth, a little under the district's floor.
export const BACKDROPS: readonly { key: 'airport.concourse' | 'airport.shop'; x: number; z: number; size: { x: number; y: number; z: number } }[] = [
  { key: 'airport.concourse', x: -150, z: -50, size: { x: 70, y: 7, z: 75 } },
  { key: 'airport.shop', x: 140, z: -60, size: { x: 36, y: 8.6, z: 35 } },
];
export const BACKDROP_SINK = 0.4;

export const FOUNTAIN = { x: 20, z: -45, size: 5 };
export const FLAGS: readonly { x: number; z: number }[] = [
  { x: -6.5, z: -28 },
  { x: 6.5, z: -28 },
  { x: 79.5, z: -113 },
  { x: 79.5, z: -108 },
];
const PALM_ROWS = [-28.5, -60];
const PALM_STEP = 8;
const PALM_CLEAR = 3.2;

const lineDistance = (x: number, z: number): number => {
  let best = Infinity;
  for (const route of ARRIVAL_ROUTES) {
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
  }
  return best;
};

const wallDistance = (course: BuiltCourse, x: number, z: number): number => {
  let best = Infinity;
  for (const w of course.walls) {
    const yaw = 2 * Math.atan2(w.rot.y, w.rot.w);
    const dx = x - w.center.x;
    const dz = z - w.center.z;
    const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    best = Math.min(best, Math.hypot(Math.max(Math.abs(lx) - w.halfExtents.x, 0), Math.max(Math.abs(lz) - w.halfExtents.z, 0)));
  }
  return best;
};

// Palms in two rows across the forecourt, left out wherever one would stand on a walk line, close to a wall or a cover box, or on the fountain.
export function palmAvenue(course: BuiltCourse): { x: number; z: number }[] {
  const palms: { x: number; z: number }[] = [];
  for (const z of PALM_ROWS) {
    for (let x = -56; x <= 56; x += PALM_STEP) {
      if (lineDistance(x, z) < PALM_CLEAR || wallDistance(course, x, z) < PALM_CLEAR) continue;
      if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.size / 2 + PALM_CLEAR) continue;
      if (FLAGS.some((f) => Math.hypot(x - f.x, z - f.z) < PALM_CLEAR)) continue;
      palms.push({ x, z });
    }
  }
  return palms;
}

// The circles the dressing keeps clear of: the hand-placed landmarks.
export function landmarkAvoids(course: BuiltCourse): Avoid[] {
  const office = buildingOf('rentalOffice');
  return [
    // The rental office's queue barrier and awning.
    { x: office.center.x + 1, z: office.center.z + office.size.z / 2 + 2.5, r: 4 },
    { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.size / 2 },
    ...FLAGS.map((f) => ({ x: f.x, z: f.z, r: 1.7 })),
    ...palmAvenue(course).map((p) => ({ x: p.x, z: p.z, r: 1.6 })),
  ];
}
