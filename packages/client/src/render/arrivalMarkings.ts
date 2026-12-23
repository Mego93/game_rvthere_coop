import { PARKING, mulberry32, terrainHeightAt, type Box, type BuiltCourse } from '@lodgy/shared';
import { FLAGS, FOUNTAIN, buildingOf, composedAt, coverPieces, palms, terminalDoors, terminalFront } from './arrivalLayout';
import { groundYAt, walkLines, type PropPlacement } from './dressMap';
import { PROP_THEMES } from './propLibrary';

// The arrival's painted ground, as plain data: rectangles lying flat on the ground, each drawn from a named cell of a texture atlas. The mesh builder turns them into two merged decal meshes (paint, and dirt with the contact shadows); a later texture only has to supply the cells.

export type MarkingKind = 'line' | 'zebra' | 'bay' | 'arrow' | 'text' | 'number' | 'joint' | 'stain' | 'tyre' | 'crack' | 'drain' | 'blob' | 'edge';
// paint: opaque white or yellow lines; dirt: dark, soft-edged marks that blend over the ground.
export type MarkingLayer = 'paint' | 'dirt';

export interface Marking {
  kind: MarkingKind;
  layer: MarkingLayer;
  cell: string;
  // The middle of the rectangle; y is a hair over the ground.
  x: number;
  y: number;
  z: number;
  // Metres along the local x and local z axes, before the turn.
  w: number;
  d: number;
  // Turn about +y, three's way: local (lx, lz) is at (lx cos + lz sin, -lx sin + lz cos). The top of a cell's picture points to local -z.
  yaw: number;
  colour: number;
  alpha: number;
  // The bay a bay's four lines belong to.
  bay?: number;
}

export const PAINT_WHITE = 0xf1efe4;
export const PAINT_YELLOW = 0xe6bf3c;
export const KERB_HEIGHT = 0.15;
export const KERB_WIDTH = 0.3;
export const KERB_COLOUR = 0xcdc9be;
// A marking lies this far over the ground; the material's polygon offset does the rest at a distance.
export const MARKING_LIFT = 0.012;

const LINE = 0.14;
const KIND_LAYER: Record<MarkingKind, MarkingLayer> = { line: 'paint', zebra: 'paint', bay: 'paint', arrow: 'paint', text: 'paint', number: 'paint', joint: 'paint', stain: 'dirt', tyre: 'dirt', crack: 'dirt', drain: 'dirt', blob: 'dirt', edge: 'dirt' };

type Candidate = Omit<Marking, 'y'>;

const candidate = (kind: MarkingKind, cell: string, x: number, z: number, w: number, d: number, yaw = 0, colour = PAINT_WHITE, alpha = 1): Candidate => ({ kind, layer: KIND_LAYER[kind], cell, x, z, w, d, yaw, colour, alpha });

export function markingCorners(m: Pick<Marking, 'x' | 'z' | 'w' | 'd' | 'yaw'>): { x: number; z: number }[] {
  const cos = Math.cos(m.yaw);
  const sin = Math.sin(m.yaw);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
    const lx = (sx! * m.w) / 2;
    const lz = (sz! * m.d) / 2;
    return { x: m.x + lx * cos + lz * sin, z: m.z - lx * sin + lz * cos };
  });
}

const yawOf = (box: Box) => 2 * Math.atan2(box.rot.y, box.rot.w);

// Whether (x, z) is inside a wall box that reaches the height y.
function inWall(course: BuiltCourse, x: number, z: number, y: number): boolean {
  for (const w of course.walls) {
    if (y < w.center.y - w.halfExtents.y - 0.02 || y > w.center.y + w.halfExtents.y) continue;
    const yaw = yawOf(w);
    const dx = x - w.center.x;
    const dz = z - w.center.z;
    const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    if (Math.abs(lx) <= w.halfExtents.x && Math.abs(lz) <= w.halfExtents.z) return true;
  }
  return false;
}

// Points across a rectangle: its corners, its middle and a point every metre along both sides.
function across(c: Pick<Marking, 'x' | 'z' | 'w' | 'd' | 'yaw'>): { x: number; z: number }[] {
  const cos = Math.cos(c.yaw);
  const sin = Math.sin(c.yaw);
  const nx = Math.max(1, Math.ceil(c.w));
  const nz = Math.max(1, Math.ceil(c.d));
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const lx = (i / nx - 0.5) * c.w;
      const lz = (j / nz - 0.5) * c.d;
      out.push({ x: c.x + lx * cos + lz * sin, z: c.z - lx * sin + lz * cos });
    }
  }
  return out;
}

const FLAT = 0.015;

// The marking placed a hair over the ground, or null where the rectangle is not on flat walkable ground or reaches into a wall box.
function placed(course: BuiltCourse, c: Candidate, off = false): Marking | null {
  const base = groundYAt(course, c.x, c.z);
  if (base === null) return null;
  for (const p of across(c)) {
    const ground = groundYAt(course, p.x, p.z);
    if (ground === null || Math.abs(ground - base) > FLAT) return null;
    if (inWall(course, p.x, p.z, base + 0.05)) return null;
    if (composedAt(p.x, p.z, 0.5)) return null;
    // Scattered marks stay off the gravel patches, which are drawn by their own meshes.
    if (off && terrainHeightAt(course, p.x, p.z) !== null) return null;
  }
  return { ...c, y: base + MARKING_LIFT };
}

// A painted line from one point to another.
const stroke = (x0: number, z0: number, x1: number, z1: number, width = LINE, colour = PAINT_WHITE): Candidate =>
  candidate('line', 'solid', (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), width, Math.atan2(-(z1 - z0), x1 - x0), colour);

function dashes(x0: number, z0: number, x1: number, z1: number, dash: number, gap: number, width = LINE, colour = PAINT_WHITE): Candidate[] {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const out: Candidate[] = [];
  for (let at = 0; at + dash <= length + 1e-9; at += dash + gap) {
    const a = at / length;
    const b = (at + dash) / length;
    out.push(stroke(x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b, width, colour));
  }
  return out;
}

// A bay's outline as four lines; `w` along x, `d` along z.
function bay(id: number, x: number, z: number, w: number, d: number): Candidate[] {
  const t = LINE;
  const lines = [
    candidate('bay', 'solid', x, z - d / 2 + t / 2, w, t),
    candidate('bay', 'solid', x, z + d / 2 - t / 2, w, t),
    candidate('bay', 'solid', x - w / 2 + t / 2, z, t, d),
    candidate('bay', 'solid', x + w / 2 - t / 2, z, t, d),
  ];
  return lines.map((l) => ({ ...l, bay: id }));
}

// Cars on the deck lie along x: 4.4 x 1.9. Their bays are 5.6 x 2.5 and are painted in four rows of four, with a bay under each of the two cars in the middle.
const DECK_BAY_ROWS = [-36, -42, -58, -64];
const DECK_BAY_COLUMNS = [64, 72, 80, 88];
const DECK_BAYS: readonly (readonly [number, number])[] = [...DECK_BAY_ROWS.flatMap((z) => DECK_BAY_COLUMNS.map((x) => [x, z] as const)), [72, -47], [82, -55]];
// At the rental stop the bays are 2.5 x 4.6, their noses to the office: two west of the awning and four east of the office's door.
const STOP_BAY_Z = -115;
const STOP_BAYS_X = [79.75, 82.25, 96.5, 99, 101.5, 104];
const RANK_X = [-43.5, -36.5, -29.5, -22.5, -15.8];

const JOINT = 0x26262a;

// Expansion joints across a slab, in pieces, so that one is only missing where something stands.
function joints(x0: number, x1: number, z0: number, z1: number, every: number): Candidate[] {
  const out: Candidate[] = [];
  const piece = 2;
  const line = (x: number, z: number, w: number, d: number) => out.push(candidate('joint', 'solid', x, z, w, d, 0, JOINT, 0.7));
  for (let x = x0 + every; x < x1 - 1; x += every) for (let z = z0; z + piece <= z1; z += piece) line(x, z + piece / 2, 0.08, piece);
  for (let z = z0 + every; z < z1 - 1; z += every) for (let x = x0; x + piece <= x1; x += piece) line(x + piece / 2, z, piece, 0.08);
  return out;
}

const stain = (x: number, z: number, size: number, turn: number): Candidate => candidate('stain', turn % 2 < 1 ? 'stain-a' : 'crack-a', x, z, size, size * 0.8, turn, 0xffffff, 0.75);
const tyre = (x: number, z: number, length: number, yaw: number): Candidate => candidate('tyre', 'tyre', x, z, 0.6, length, yaw, 0xffffff, 0.7);
// A soft dark band where the asphalt has worn along an edge; its darkest is at local -z.
const wornEdge = (x: number, z: number, w: number, yaw: number): Candidate => candidate('edge', 'edge', x, z, w, 1.4, yaw, 0xffffff, 0.45);

function deckWear(): Candidate[] {
  const out = joints(56, 98, -72, -30, 7);
  DECK_BAYS.forEach(([x, z], i) => {
    // The bay's number, in the gap before it, read from the west.
    const digits = String(i + 1).split('');
    digits.forEach((digit, k) => out.push(candidate('number', `d${digit}`, x - 3.45, z + (k - (digits.length - 1) / 2) * 0.55, 0.5, 0.8, -Math.PI / 2)));
    out.push(stain(x + 3.3, z + ((i % 3) - 1) * 0.4, 1.1 + (i % 4) * 0.25, i * 1.3));
  });
  for (const [x, z, length, yaw] of [[66, -50.6, 7, 1.5], [74, -49.2, 9, 1.62], [84, -50.4, 6, 1.45], [68, -46, 5, 0.6], [77, -54, 5, -0.7], [92, -52, 6, 0.4], [60, -48, 5, 1.2]] as const) out.push(tyre(x, z, length, yaw), tyre(x + 0.3, z + 1.3, length, yaw));
  return out;
}

// The goods yard, the strip south of the deck and the rental's ground: asphalt with lanes, loading boxes, joints, stains and worn edges.
function yardWear(): Candidate[] {
  const out = [...joints(44, 96, -28, 12, 9), ...joints(44, 96, -98, -76, 9), ...joints(58, 96, -124, -100, 9)];
  out.push(stroke(46, -17.5, 95, -17.5), stroke(46, -10.5, 95, -10.5), ...dashes(46, -14, 95, -14, 2, 2, LINE, PAINT_YELLOW));
  out.push(stroke(46, -82, 95, -82), stroke(46, -90, 95, -90), ...dashes(46, -86, 95, -86, 2, 2, LINE, PAINT_YELLOW));
  for (const x of [58, 74, 88]) out.push(candidate('arrow', 'arrow', x, -15.8, 1.1, 2.4, -Math.PI / 2), candidate('arrow', 'arrow', x, -84, 1.1, 2.4, Math.PI / 2));
  // Loading boxes, hatched.
  for (const [x, z] of [[64.9, 2], [88, -7], [57, -76]] as const) {
    out.push(...bay(2000 + x, x, z, 5, 6).map((l) => ({ ...l, kind: 'line' as const, colour: PAINT_YELLOW })));
    for (let k = -2; k <= 2; k++) out.push(stroke(x - 2.3, z + k - 0.6, x + 2.3, z + k + 0.6, 0.1, PAINT_YELLOW));
  }
  // The way into the Lodgy's bay.
  out.push(stroke(64, -100.5, 64, -105.5), stroke(72, -100.5, 72, -105.5), candidate('arrow', 'arrow', 68, -102.5, 1.4, 3, 0));
  for (let i = 0; i < 34; i++) out.push(stain(47 + ((i * 17) % 48), [-24, -6, 6, -79, -93, -103, -119][i % 7]! + ((i * 5) % 4), 1 + (i % 5) * 0.35, i * 2.1));
  for (const [x, z, length, yaw] of [[52, -15, 8, 1.55], [70, -12.5, 9, 1.6], [83, -88, 8, 1.5], [66, -101, 6, 0.3], [70, -117, 5, -0.2], [52, -4, 6, 0.7]] as const) out.push(tyre(x, z, length, yaw), tyre(x + 0.4, z + 1.4, length, yaw));
  for (let x = 48; x < 96; x += 4) out.push(wornEdge(x, -27.2, 4, 0), wornEdge(x, 11.2, 4, Math.PI), wornEdge(x, -96.6, 4, 0), wornEdge(x, -76.8, 4, Math.PI));
  return out;
}

function fixed(course: BuiltCourse): Candidate[] {
  const out: Candidate[] = [];
  const front = terminalFront(course)[0]!.center.z;
  // A zebra crossing out of each exit over the drop-off lane: bars 0.5 m wide along the front, a metre apart.
  for (const [from, to] of terminalDoors(course)) {
    for (let i = 0; i < 6; i++) out.push(candidate('zebra', 'solid', (from + to) / 2, front - 5.6 - i, to - from - 0.6, 0.5));
  }
  // The drop-off lane: its edges, in pieces between the crossings, and arrows east.
  for (const [a, b] of [[-54, -35], [-25, -5], [5, 25], [35, 39.5]] as const) out.push(stroke(a, -29.2, b, -29.2, 0.14, PAINT_YELLOW), stroke(a, -35.2, b, -35.2));
  for (const x of [-48, -18, 15, 37]) out.push(candidate('arrow', 'arrow', x, -32.2, 1.4, 3.2, -Math.PI / 2));
  // The rank's box, the edges of the service road and the Lodgy's own bay.
  out.push(stroke(-43.5, -63.9, -15.8, -63.9, 0.18, PAINT_YELLOW), stroke(-43.5, -68.4, -15.8, -68.4, 0.18, PAINT_YELLOW));
  out.push(stroke(58, 15.3, 96, 15.3), stroke(58, 24.6, 96, 24.6), stroke(98.6, 15, 98.6, -92), stroke(103.6, 15, 103.6, -92));
  out.push(...bay(1000, 68, -110, 4, 8).map((l) => ({ ...l, colour: PAINT_YELLOW })));
  PARKING.forEach(({ x, z }, i) => out.push(...bay(1001 + i, x, z, 2.75, 5)));
  // The taxi lane: its edge lines, a yellow stop line at its mouth and arrows down its middle.
  out.push(stroke(-4, -76.6, 44, -76.6), stroke(-4, -83.4, 44, -83.4), candidate('line', 'solid', -4.5, -80, 0.4, 6.6, 0, PAINT_YELLOW));
  for (const x of [10, 22, 34]) out.push(candidate('arrow', 'arrow', x, -80, 1.4, 3.2, -Math.PI / 2));
  // The taxi rank: its slots and its name on the ground.
  for (const x of RANK_X) out.push(candidate('line', 'solid', x, -66, LINE, 5.2));
  out.push(candidate('text', 'taxi', -33, -69.6, 5.6, 1.4));
  // The service roads' centre lines, from the apron past the terminal and down the east edge.
  out.push(...dashes(58, 20, 95, 20, 3, 3, LINE, PAINT_YELLOW), ...dashes(101, 15, 101, -90, 3, 3, LINE, PAINT_YELLOW));
  // The deck: arrows along the aisle and the bays.
  for (const x of [62, 76, 86]) out.push(candidate('arrow', 'arrow', x, -50, 1.4, 3.2, -Math.PI / 2));
  DECK_BAYS.forEach(([x, z], i) => out.push(...bay(i, x, z, 5.6, 2.5)));
  STOP_BAYS_X.forEach((x, i) => out.push(...bay(DECK_BAYS.length + i, x, STOP_BAY_Z, 2.5, 5)));
  out.push(...deckWear(), ...yardWear());
  return out;
}

const STAIN_CELLS = ['stain-a', 'stain-b'];
const CRACK_CELLS = ['crack-a', 'crack-b'];
const SCATTER = { stain: 40, tyre: 16, crack: 26, drain: 12 };

// Stains, tyre marks, cracks and drains scattered by seed beside the walk lines, off the gravel and clear of each other.
function scattered(course: BuiltCourse, seed: number): Marking[] {
  const rand = mulberry32(seed ^ 0x5eed);
  const lines = walkLines(course);
  const segments = lines.flatMap((line) => line.slice(1).map((b, i) => ({ a: line[i]!, b })));
  const lengths = segments.map((s) => Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z));
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const out: Marking[] = [];
  const near = (x: number, z: number, r: number) => out.some((m) => Math.hypot(m.x - x, m.z - z) < r);
  const along = () => {
    let at = rand() * total;
    for (let i = 0; i < segments.length; i++) {
      if (at <= lengths[i]!) {
        const s = segments[i]!;
        const t = at / (lengths[i]! || 1);
        const heading = Math.atan2(-(s.b.z - s.a.z), s.b.x - s.a.x);
        return { x: s.a.x + (s.b.x - s.a.x) * t, z: s.a.z + (s.b.z - s.a.z) * t, heading };
      }
      at -= lengths[i]!;
    }
    const s = segments[0]!;
    return { x: s.a.x, z: s.a.z, heading: 0 };
  };
  const scatter = (count: number, make: (x: number, z: number, heading: number) => Candidate, spacing: number) => {
    let made = 0;
    for (let attempt = 0; attempt < count * 40 && made < count; attempt++) {
      const p = along();
      const x = p.x + (rand() * 2 - 1) * 5;
      const z = p.z + (rand() * 2 - 1) * 5;
      if (near(x, z, spacing)) continue;
      const m = placed(course, make(x, z, p.heading), true);
      if (!m) continue;
      out.push(m);
      made++;
    }
  };
  scatter(SCATTER.stain, (x, z) => {
    const size = 1.1 + rand() * 1.6;
    return candidate('stain', STAIN_CELLS[Math.floor(rand() * STAIN_CELLS.length)]!, x, z, size * (1 + rand() * 0.4), size, rand() * Math.PI * 2, 0xffffff, 0.55 + rand() * 0.35);
  }, 2.5);
  scatter(SCATTER.tyre, (x, z, heading) => candidate('tyre', 'tyre', x, z, 0.5 + rand() * 0.3, 3 + rand() * 2.5, heading + Math.PI / 2 + (rand() - 0.5) * 0.5, 0xffffff, 0.45 + rand() * 0.3), 4);
  scatter(SCATTER.crack, (x, z) => candidate('crack', CRACK_CELLS[Math.floor(rand() * CRACK_CELLS.length)]!, x, z, 1.4 + rand() * 1.8, 1.2 + rand() * 1.2, rand() * Math.PI * 2, 0xffffff, 0.6 + rand() * 0.3), 3);
  scatter(SCATTER.drain, (x, z) => candidate('drain', 'drain', x, z, 0.7, 0.7, Math.floor(rand() * 4) * (Math.PI / 2), 0xffffff, 0.95), 6);
  return out;
}

export function arrivalMarkings(course: BuiltCourse, seed: number): Marking[] {
  const fixedMarks = fixed(course).map((c) => placed(course, c)).filter((m): m is Marking => m !== null);
  return [...fixedMarks, ...scattered(course, seed)];
}

const distanceToWalkLines = (course: BuiltCourse): ((x: number, z: number) => number) => {
  const lines = walkLines(course);
  return (x, z) => {
    let best = Infinity;
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!;
        const b = line[i]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
      }
    }
    return best;
  };
};

// Every plaza and lane edge that carries a kerb: from (x0, z0) to (x1, z1), along x or along z.
const KERB_EDGES: readonly (readonly [number, number, number, number])[] = [
  // The forecourt plaza, between the gravel mounds.
  [-17.85, -35.6, -17.85, -62],
  [15.85, -35.6, 15.85, -62],
  // The planted medians and lawns, and the far side of the drop-off lane.
  [-15.5, -38, -15.5, -54], [-12.5, -38, -12.5, -54], [12, -38, 12, -54], [15, -38, 15, -54],
  [41.5, -5, 41.5, -29], [55, -5, 55, -29],
  [-55, -35.6, 39.5, -35.6],
  // The taxi lane, just inside its pen.
  [-5.5, -75.9, 45.5, -75.9],
  [-5.5, -84.1, 45.5, -84.1],
  // The service road east of the terminal and down the east edge.
  [50, 24.5, 97, 24.5],
  [50, 15.5, 97, 15.5],
  [97, 24.5, 97, -93],
  [105, 24.5, 105, -93],
  // The rental stop's apron.
  [58.15, -100, 58.15, -120],
  [58, -119.85, 77, -119.85],
  [58, -100.15, 77, -100.15],
];

const KERB_STEP = 0.5;
const KERB_GAP = 1.6;

// Kerbs 15 cm high along the plazas and lanes, visual only: they stop short of every walk line and exit, and are left out wherever the ground is not flat or a wall box stands.
export function arrivalKerbs(course: BuiltCourse): Box[] {
  const doors = terminalDoors(course);
  const front = terminalFront(course)[0]!.center.z;
  const frontKerb: readonly (readonly [number, number, number, number])[] = [[-39.5, front - 4.8, 39.5, front - 4.8]];
  const away = distanceToWalkLines(course);
  const boxes: Box[] = [];
  for (const [x0, z0, x1, z1] of [...KERB_EDGES, ...frontKerb]) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const steps = Math.round(length / KERB_STEP);
    let run: { from: number; to: number } | null = null;
    const flush = () => {
      if (!run) return;
      const a = run.from * KERB_STEP;
      const b = (run.to + 1) * KERB_STEP;
      const mid = (a + b) / 2 / length;
      const cx = x0 + (x1 - x0) * mid;
      const cz = z0 + (z1 - z0) * mid;
      const base = groundYAt(course, cx, cz)!;
      const half = (b - a) / 2;
      boxes.push({ center: { x: cx, y: base + KERB_HEIGHT / 2, z: cz }, halfExtents: { x: alongX ? half : KERB_WIDTH / 2, y: KERB_HEIGHT / 2, z: alongX ? KERB_WIDTH / 2 : half }, rot: { x: 0, y: 0, z: 0, w: 1 } });
      run = null;
    };
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const base = groundYAt(course, x, z);
      let keep = base !== null && Math.abs(base) < FLAT && away(x, z) >= KERB_GAP;
      if (keep && (z0 === front - 4.8 || z0 === -35.6) && doors.some(([from, to]) => x > from - 0.3 && x < to + 0.3)) keep = false;
      if (keep) {
        const reach = KERB_STEP / 2;
        for (const [px, pz] of alongX ? [[x - reach, z - KERB_WIDTH / 2], [x + reach, z + KERB_WIDTH / 2]] : [[x - KERB_WIDTH / 2, z - reach], [x + KERB_WIDTH / 2, z + reach]]) {
          const ground = groundYAt(course, px!, pz!);
          if (ground === null || Math.abs(ground - base!) > FLAT || inWall(course, px!, pz!, base! + KERB_HEIGHT / 2)) keep = false;
        }
      }
      if (keep) run = run ? { from: run.from, to: i } : { from: i, to: i };
      else flush();
    }
    flush();
  }
  return boxes;
}

const BLOB_LIFT = 0.008;

// Soft dark shapes on the ground for phones, which cannot afford a shadow map: a blob under every cover box, the landmarks and the dressing, and a soft edge along the feet of the buildings.
export function contactShadows(course: BuiltCourse, placements: readonly PropPlacement[]): Marking[] {
  const out: Marking[] = [];
  const add = (kind: 'blob' | 'edge', x: number, z: number, w: number, d: number, yaw: number, alpha: number, y?: number) => {
    const base = y ?? groundYAt(course, x, z);
    if (base === null) return;
    out.push({ kind, layer: 'dirt', cell: kind, x, y: base + BLOB_LIFT, z, w, d, yaw, colour: 0xffffff, alpha });
  };
  for (const { box } of coverPieces(course)) {
    const h = box.halfExtents;
    add('blob', box.center.x, box.center.z, 2 * h.x + 1.1, 2 * h.z + 1.1, 0, 0.5, box.center.y - h.y);
  }
  add('blob', FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.size * 1.5, FOUNTAIN.size * 1.5, 0, 0.45);
  for (const p of palms()) add('blob', p.x, p.z, 3.4, 3.4, 0, 0.4);
  for (const f of FLAGS) add('blob', f.x, f.z, 1, 1, 0, 0.4);
  const sizes = new Map(PROP_THEMES.airport.map((e) => [e.key, e.size]));
  for (const p of placements) {
    if (p.role === 'wall' || p.role === 'building') continue;
    const size = (sizes.get(p.key) ?? 0) * p.scale;
    if (size < 0.45) continue;
    add('blob', p.x, p.z, size * 1.5, size * 1.5, 0, 0.4, p.y);
  }
  // The feet of the terminal's front (between the exits), the deck's north, east and south sides and the office's front: the cell's top, its darkest, is on the wall's side.
  const strip = 1.8;
  for (const wall of terminalFront(course)) add('edge', wall.center.x, wall.center.z - wall.halfExtents.z - strip / 2, 2 * wall.halfExtents.x, strip, Math.PI, 0.4);
  const park = buildingOf('carPark');
  const px = park.size.x / 2;
  const pz = park.size.z / 2;
  add('edge', park.center.x, park.center.z + pz + strip / 2, park.size.x, strip, 0, 0.4);
  add('edge', park.center.x, park.center.z - pz - strip / 2, park.size.x, strip, Math.PI, 0.4);
  add('edge', park.center.x + px + strip / 2, park.center.z, park.size.z, strip, Math.PI / 2, 0.4);
  const office = buildingOf('rentalOffice');
  add('edge', office.center.x, office.center.z + office.size.z / 2 + strip / 2, office.size.x, strip, 0, 0.4);
  return out;
}
