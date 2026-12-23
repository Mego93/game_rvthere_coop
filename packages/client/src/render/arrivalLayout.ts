import { ARRIVAL_BUILDINGS, ARRIVAL_STAIRS, ARRIVAL_STREET, ARRIVAL_ZONES, type Box, type BuiltCourse, type StreetItem } from '@lodgy/shared';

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

export const HALL_WALL_COLOUR = 0xf0efe8;

export type CoverKind = 'planter' | 'desk' | 'taxi' | 'sedan' | 'hatch' | 'minibus';

export interface CoverPiece {
  kind: CoverKind;
  box: Box;
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

// Which model a cover box is drawn as, by its size: planters 3 x 1 x 1.2, check-in desks 8 x 1.1 x 1.2, taxis 4.4 x 1.5 x 1.9, sedans 3.4 x 1.5 x 1.6, hatches 2.75 x 1.5 x 1.5 and the minibus 7 x 2.2 x 2.4.
export function coverPieces(course: BuiltCourse): CoverPiece[] {
  const pieces: CoverPiece[] = [];
  // The street's own boxes are drawn from its list.
  const street = new Set(course.walls.slice(course.walls.length - ARRIVAL_STREET.length));
  for (const box of course.walls) {
    if (street.has(box)) continue;
    const h = box.halfExtents;
    if (near(h.x, 1.5) && near(h.y, 0.5) && near(h.z, 0.6)) pieces.push({ kind: 'planter', box });
    else if (near(h.x, 4) && near(h.y, 0.55) && near(h.z, 0.6)) pieces.push({ kind: 'desk', box });
    else if (near(h.x, 2.2) && near(h.y, 0.75) && near(h.z, 0.95)) pieces.push({ kind: 'taxi', box });
    else if (near(h.x, 1.7) && near(h.y, 0.75) && near(h.z, 0.8)) pieces.push({ kind: 'sedan', box });
    else if (near(h.x, 1.375) && near(h.y, 0.75) && near(h.z, 0.75)) pieces.push({ kind: 'hatch', box });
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

const streetOf = (kind: StreetItem['kind']) => ARRIVAL_STREET.filter((s) => s.kind === kind).map((s) => ({ x: s.x, z: s.z }));
export const FOUNTAIN = { ...streetOf('fountain')[0]!, size: 3.75 };
export const FLAGS: readonly { x: number; z: number }[] = streetOf('flag');
export const palms = (): { x: number; z: number }[] => streetOf('palm');
