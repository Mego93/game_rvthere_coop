import type { Box, BuiltCourse } from '@lodgy/shared';
import { DECK_TOP, buildingOf, terminalDoors, terminalFront } from './arrivalLayout';

// The faces of the arrival's buildings, as plain data: coloured boxes and textured panels in world space. The mesh builder merges them; a later texture pass swaps the panels' picture cells.

export type FacePart = 'mullion' | 'transom' | 'pillar' | 'canopy' | 'fascia' | 'strip' | 'rail' | 'post' | 'lamp' | 'arm' | 'bulb' | 'awning' | 'stanchion' | 'belt' | 'pole' | 'frame' | 'plate' | 'foot' | 'beam';

export interface FaceBox {
  part: FacePart;
  // The middle of the box; w, h, d along x, y, z before the turns.
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  // About +y, then pitch about the box's own x axis (positive tips its +z edge down).
  yaw: number;
  pitch: number;
  colour: number;
  // Self-lit: drawn in the lamps mesh, which the light of the scene does not shade.
  glow: boolean;
}

export interface FacePanel {
  atlas: 'signs';
  cell: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  // About +y; the panel faces (sin yaw, cos yaw).
  yaw: number;
}

export interface FaceLight {
  kind: 'lamp' | 'canopy' | 'sign';
  x: number;
  y: number;
  z: number;
  size: number;
  colour: number;
}

export interface Faces {
  boxes: FaceBox[];
  panels: FacePanel[];
  lights: FaceLight[];
}

export const POSTER_CELLS = ['poster-atlas', 'poster-koutoubia', 'poster-majorelle', 'poster-palms', 'poster-desert'] as const;
export const FLAG_CELLS = ['flag-ma', 'flag-fr', 'flag-es', 'flag-it', 'flag-de', 'flag-nl'] as const;
export const WAY_CELLS = ['way-service', 'way-taxi', 'way-parking'] as const;

// The big sign over the centre exit: where it stands, its size, and the two names it carries.
export const AIRPORT_SIGN = {
  latin: 'Aéroport Marrakech Menara',
  arabic: 'مطار مراكش المنارة',
  width: 9.6,
  height: 1.9,
  center: { x: 0, y: 4.55, z: -28.12 },
  yaw: Math.PI,
  background: '#17395f',
  foreground: '#ffffff',
  accent: '#f2c14e',
} as const;

export interface SignLine {
  text: string;
  // Down the sign, 0 at the top and 1 at the bottom, and the font size, both as fractions of the sign's height.
  y: number;
  size: number;
  rtl: boolean;
  colour: string;
  family: string;
}

export interface SignView {
  background: string;
  border: string;
  lines: SignLine[];
}

export function airportSignView(): SignView {
  return {
    background: AIRPORT_SIGN.background,
    border: AIRPORT_SIGN.accent,
    lines: [
      { text: AIRPORT_SIGN.latin, y: 0.36, size: 0.27, rtl: false, colour: AIRPORT_SIGN.foreground, family: '"Segoe UI", system-ui, Arial, sans-serif' },
      { text: AIRPORT_SIGN.arabic, y: 0.72, size: 0.27, rtl: true, colour: AIRPORT_SIGN.accent, family: '"Noto Naskh Arabic", "Segoe UI", Tahoma, Arial, system-ui, sans-serif' },
    ],
  };
}

// Draws the sign: a deep blue board with a gold border and its two lines. No picture, no logo.
export function drawAirportSign(context: CanvasRenderingContext2D, width: number, height: number): void {
  const view = airportSignView();
  context.fillStyle = view.background;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = view.border;
  const border = Math.round(height * 0.045);
  context.lineWidth = border;
  context.strokeRect(border * 1.6, border * 1.6, width - border * 3.2, height - border * 3.2);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const line of view.lines) {
    context.fillStyle = line.colour;
    context.font = `700 ${Math.round(line.size * height)}px ${line.family}`;
    context.direction = line.rtl ? 'rtl' : 'ltr';
    context.fillText(line.text, width / 2, line.y * height, width * 0.82);
  }
  context.direction = 'ltr';
}

const STONE = 0xe4ddcd;
const ALUMINIUM = 0x3b434a;
const STEEL = 0x6b747c;
const TERRACOTTA = 0xa9442f;
const WHITE = 0xf2efe6;
const FRAME = 0x2e3338;
const LAMP_LIGHT = 0xfff0cc;

const box = (part: FacePart, x: number, y: number, z: number, w: number, h: number, d: number, colour: number, extra: Partial<Pick<FaceBox, 'yaw' | 'pitch' | 'glow'>> = {}): FaceBox => ({ part, x, y, z, w, h, d, yaw: extra.yaw ?? 0, pitch: extra.pitch ?? 0, colour, glow: extra.glow ?? false });

interface Wall {
  alongX: boolean;
  // Centre of the wall along its length (x for a wall along x) and across it.
  along: number;
  across: number;
  half: number;
  halfLength: number;
  // The side that faces out of the terminal: +1 or -1 on the across axis.
  out: 1 | -1;
}

// The terminal's own tall walls, with the side that looks outside.
function terminalWalls(course: BuiltCourse): Wall[] {
  const t = buildingOf('terminal');
  const walls: Wall[] = [];
  for (const w of course.walls) {
    if (w.halfExtents.y * 2 < t.size.y - 0.01) continue;
    if (Math.abs(w.center.x - t.center.x) > t.size.x / 2 + 0.3 || Math.abs(w.center.z - t.center.z) > t.size.z / 2 + 0.3) continue;
    const alongX = w.halfExtents.x >= w.halfExtents.z;
    const out = Math.sign(alongX ? w.center.z - t.center.z : w.center.x - t.center.x);
    // The side onto the apron is the terminal scene's: the lounge's glass and its facade.
    if (out === 0 || (alongX && out > 0)) continue;
    walls.push({ alongX, along: alongX ? w.center.x : w.center.z, across: alongX ? w.center.z : w.center.x, half: alongX ? w.halfExtents.z : w.halfExtents.x, halfLength: alongX ? w.halfExtents.x : w.halfExtents.z, out: out as 1 | -1 });
  }
  return walls;
}

// A box on a wall's outer face: `s` along the wall from its middle, `out` metres out from the face (to the box's middle), `length` along the wall and `deep` across it.
function onWall(part: FacePart, wall: Wall, s: number, out: number, y: number, length: number, height: number, deep: number, colour: number, extra: Partial<Pick<FaceBox, 'glow'>> = {}): FaceBox {
  const across = wall.across + wall.out * (wall.half + out);
  const along = wall.along + s;
  return wall.alongX ? box(part, along, y, across, length, height, deep, colour, extra) : box(part, across, y, along, deep, height, length, colour, extra);
}

const yawOut = (wall: Wall) => (wall.alongX ? (wall.out === 1 ? 0 : Math.PI) : wall.out === 1 ? Math.PI / 2 : -Math.PI / 2);

const GLASS_FOOT = 0.9;
const PILLAR_SPACING = 5.5;
const MULLION_SPACING = 2;

function terminalFaces(course: BuiltCourse, faces: Faces): void {
  const t = buildingOf('terminal');
  const walls = terminalWalls(course);
  const doors = terminalDoors(course);
  const front = terminalFront(course)[0]!;
  const glassHead = t.size.y - 0.6;
  const frontOuter = front.center.z - front.halfExtents.z;
  const pillars: { wall: Wall; s: number; x: number; z: number; interior: boolean }[] = [];
  for (const wall of walls) {
    const length = wall.halfLength * 2;
    if (length < 3) continue;
    const n = Math.max(1, Math.round(length / PILLAR_SPACING));
    const spots = [{ s: -wall.halfLength + 0.3, interior: false }, { s: wall.halfLength - 0.3, interior: false }];
    for (let i = 1; i < n; i++) spots.push({ s: -wall.halfLength + (length * i) / n, interior: true });
    for (const spot of spots) {
      const p = onWall('pillar', wall, spot.s, 0.3, t.size.y / 2, 0.5, t.size.y, 0.6, STONE);
      if (pillars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.7)) continue;
      pillars.push({ wall, s: spot.s, x: p.x, z: p.z, interior: spot.interior });
      faces.boxes.push(p);
    }
  }
  // Glass bars: a mullion every two metres between the pillars, and a sill, a middle and a head bar across the glass.
  for (const wall of walls) {
    const glassHalf = wall.halfLength - 0.5;
    if (glassHalf < 1) continue;
    const mine = pillars.filter((p) => p.wall === wall);
    for (let s = -glassHalf; s <= glassHalf + 1e-6; s += MULLION_SPACING) {
      if (mine.some((p) => Math.abs(p.s - s) < 0.55)) continue;
      faces.boxes.push(onWall('mullion', wall, s, 0.13, (GLASS_FOOT + glassHead) / 2, 0.08, glassHead - GLASS_FOOT, 0.14, ALUMINIUM));
    }
    for (const y of [GLASS_FOOT, (GLASS_FOOT + glassHead) / 2, glassHead]) faces.boxes.push(onWall('transom', wall, 0, 0.13, y, glassHalf * 2, 0.09, 0.14, ALUMINIUM));
  }

  // A canopy over each exit, cantilevered from the wall, with a terracotta fascia and a lit strip under it.
  const depth = 4;
  const slabY = 3.1;
  doors.forEach(([from, to], i) => {
    const x = (from + to) / 2;
    const width = to - from + 2;
    faces.boxes.push(box('canopy', x, slabY, frontOuter - depth / 2, width, 0.22, depth, WHITE));
    faces.boxes.push(box('fascia', x, slabY + 0.05, frontOuter - depth - 0.07, width, 0.9, 0.14, TERRACOTTA));
    for (const dz of [0.9, 2.0, 3.1]) faces.boxes.push(box('strip', x, slabY - 0.14, frontOuter - dz, width - 2, 0.04, 0.16, LAMP_LIGHT, { glow: true }));
    faces.lights.push({ kind: 'canopy', x, y: slabY - 0.2, z: frontOuter - depth / 2, size: 3.2, colour: LAMP_LIGHT });
    faces.panels.push({ atlas: 'signs', cell: WAY_CELLS[i % WAY_CELLS.length]!, x, y: slabY + 0.05, z: frontOuter - depth - 0.16, w: 3.6, h: 0.78, yaw: Math.PI });
  });

  // The lattice hangs between two white beams.
  const lattice = latticeScreen(course);
  for (const y of [lattice.y0, lattice.y1]) faces.boxes.push(box('beam', (lattice.x0 + lattice.x1) / 2, y, lattice.z + 0.08, lattice.x1 - lattice.x0 + 0.24, 0.16, 0.3, WHITE));

  // The big sign over the centre exit: a plate on small feet at the canopy's front edge, lit by a row of bulbs on top.
  const sign = AIRPORT_SIGN;
  const plateH = sign.height + 0.2;
  faces.boxes.push(box('plate', sign.center.x, sign.center.y, sign.center.z + 0.17, sign.width + 0.2, plateH, 0.3, FRAME));
  for (const dx of [-1, 1]) faces.boxes.push(box('foot', sign.center.x + dx * (sign.width / 2 - 0.4), sign.center.y - plateH / 2 - 0.15, sign.center.z + 0.17, 0.3, 0.3, 0.3, STEEL));
  const bulbs = 5;
  for (let i = 0; i < bulbs; i++) {
    const x = sign.center.x + (i - (bulbs - 1) / 2) * (sign.width / bulbs);
    faces.boxes.push(box('bulb', x, sign.center.y + plateH / 2 + 0.05, sign.center.z + 0.1, 0.28, 0.1, 0.2, LAMP_LIGHT, { glow: true }));
    faces.lights.push({ kind: 'sign', x, y: sign.center.y + plateH / 2 + 0.1, z: sign.center.z + 0.05, size: 2.6, colour: LAMP_LIGHT });
  }

  // Flags on the pillars of the long front pieces, away from the exits: a pole out along the wall and a flag under it.
  let flag = 0;
  for (const p of pillars) {
    if (!p.interior || p.wall.alongX !== true || p.wall.out !== -1 || Math.abs(p.wall.across - front.center.z) > 0.2) continue;
    faces.boxes.push(box('pole', p.x + 1.0, 3.6, p.z, 1.5, 0.05, 0.05, STEEL));
    faces.panels.push({ atlas: 'signs', cell: FLAG_CELLS[flag++ % FLAG_CELLS.length]!, x: p.x + 1.05, y: 3.15, z: p.z - 0.04, w: 1.2, h: 0.8, yaw: Math.PI });
  }

  // Posters on the front glass, framed, between the mullions and clear of the pillars; one on each short piece and two on each long one.
  const posters: FacePanel[] = [];
  for (const wall of walls) {
    if (!wall.alongX || wall.out !== -1 || Math.abs(wall.across - front.center.z) > 0.2) continue;
    const glassHalf = wall.halfLength - 0.5;
    const bays: number[] = [];
    for (let s = -glassHalf; s + MULLION_SPACING <= glassHalf + 1e-6; s += MULLION_SPACING) bays.push(s + MULLION_SPACING / 2);
    const free = bays.filter((s) => !pillars.some((p) => p.wall === wall && Math.abs(p.s - s) < 1.1));
    const want = wall.halfLength > 5 ? [0.25, 0.75] : [0.2];
    for (const share of want) {
      const s = free[Math.min(free.length - 1, Math.floor(free.length * share))];
      if (s === undefined) continue;
      const at = onWall('frame', wall, s, 0.17, 1.95, 1.3, 1.85, 0.04, FRAME);
      faces.boxes.push(at);
      posters.push({ atlas: 'signs', cell: POSTER_CELLS[posters.length % POSTER_CELLS.length]!, x: at.x, y: at.y, z: at.z - 0.025, w: 1.2, h: 1.75, yaw: yawOut(wall) });
    }
  }
  faces.panels.push(...posters);
}

// The white lattice of diamonds on the front of Marrakech's real terminal: one diamond with a star in it, in metres.
export const LATTICE_TILE = { w: 3.2, h: 2.15 };

export interface Screen {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
}

// Where it hangs: over the exits and the flags, a step in front of the pillars.
export function latticeScreen(course: BuiltCourse): Screen {
  const t = buildingOf('terminal');
  const front = terminalFront(course)[0]!;
  const half = (Math.floor(t.size.x / LATTICE_TILE.w) * LATTICE_TILE.w) / 2;
  return { x0: t.center.x - half, x1: t.center.x + half, y0: t.size.y - 2 * LATTICE_TILE.h, y1: t.size.y, z: front.center.z - front.halfExtents.z - 0.72 };
}

// One tile of it on a clear ground: the diamond's bars meet those of its neighbours at the four corners.
export function drawLattice(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.clearRect(0, 0, width, height);
  const line = (thick: number, colour: string, points: readonly (readonly [number, number])[]) => {
    context.strokeStyle = colour;
    context.lineWidth = thick * width;
    context.lineJoin = 'miter';
    context.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? context.moveTo(x * width, y * height) : context.lineTo(x * width, y * height)));
    context.closePath();
    context.stroke();
  };
  const star = (cx: number, cy: number, r: number) => Array.from({ length: 16 }, (_, i) => [cx + Math.cos((i * Math.PI) / 8) * r * (i % 2 ? 0.62 : 1), cy + (Math.sin((i * Math.PI) / 8) * r * (i % 2 ? 0.62 : 1) * width) / height] as const);
  const spokes = (cx: number, cy: number, r: number) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      line(0.018, '#e9e4d8', [[cx - Math.cos(a) * r, cy - (Math.sin(a) * r * width) / height], [cx + Math.cos(a) * r, cy + (Math.sin(a) * r * width) / height]]);
    }
  };
  // A star in the middle of the diamond, and a quarter of one in each corner, for the diamonds between the rows.
  for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    spokes(x, y, 0.3);
    line(0.026, '#f1ede3', star(x, y, 0.2));
  }
  line(0.085, '#d8d2c4', [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]);
  line(0.06, '#fbf9f3', [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]);
}

const isParapet = (w: Box) => {
  const park = buildingOf('carPark');
  return w.center.y - w.halfExtents.y >= DECK_TOP - 0.05 && w.halfExtents.y * 2 <= 1.2 && Math.abs(w.center.x - park.center.x) < park.size.x / 2 + 0.3;
};

function carParkFaces(course: BuiltCourse, faces: Faces): void {
  const park = buildingOf('carPark');
  const top = DECK_TOP + 1;
  for (const w of course.walls.filter(isParapet)) {
    const alongX = w.halfExtents.x >= w.halfExtents.z;
    const half = alongX ? w.halfExtents.x : w.halfExtents.z;
    const length = half * 2;
    const c = alongX ? w.center.x : w.center.z;
    const fixed = alongX ? w.center.z : w.center.x;
    const at = (s: number, y: number, long: number, tall: number, thick: number, part: FacePart, colour: number, glow = false) =>
      alongX ? box(part, c + s, y, fixed, long, tall, thick, colour, { glow }) : box(part, fixed, y, c + s, thick, tall, long, colour, { glow });
    // A guard rail above the parapet: posts every two metres, a mid rail and a top rail.
    const posts = Math.max(2, Math.round(length / 2) + 1);
    for (let i = 0; i < posts; i++) faces.boxes.push(at(-half + 0.1 + ((length - 0.2) * i) / (posts - 1), top + 0.3, 0.05, 0.6, 0.05, 'rail', STEEL));
    faces.boxes.push(at(0, top + 0.5, length, 0.05, 0.05, 'rail', STEEL), at(0, top + 0.27, length, 0.04, 0.04, 'rail', STEEL));
    // Lamp posts at the ends and every 14 m, with an arm over the deck.
    if (length < 6) continue;
    const spots = [-half + 0.4, half - 0.4];
    const n = Math.round(length / 14);
    for (let i = 1; i < n; i++) spots.push(-half + (length * i) / n);
    const inward = Math.sign((alongX ? park.center.z - w.center.z : park.center.x - w.center.x) || 1);
    for (const s of spots) {
      const pole = at(s, top + 1.6, 0.1, 3.2, 0.1, 'lamp', STEEL);
      faces.boxes.push(pole);
      const reach = 0.5;
      const armY = top + 3.15;
      const arm = alongX ? box('arm', pole.x, armY, pole.z + inward * reach, 0.06, 0.06, 1.0, STEEL) : box('arm', pole.x + inward * reach, armY, pole.z, 1.0, 0.06, 0.06, STEEL);
      faces.boxes.push(arm);
      const bulb = alongX ? box('bulb', pole.x, armY - 0.06, pole.z + inward * 0.95, 0.2, 0.06, 0.4, LAMP_LIGHT, { glow: true }) : box('bulb', pole.x + inward * 0.95, armY - 0.06, pole.z, 0.4, 0.06, 0.2, LAMP_LIGHT, { glow: true });
      faces.boxes.push(bulb);
      faces.lights.push({ kind: 'lamp', x: bulb.x, y: bulb.y, z: bulb.z, size: 3, colour: LAMP_LIGHT });
    }
  }
  // The level sign beside the ramp, on two posts standing on the parapet and facing the forecourt.
  const ramp = course.walls.filter(isParapet).filter((w) => Math.abs(w.center.x - (park.center.x - park.size.x / 2)) < 0.2 && w.halfExtents.z > 3).sort((a, b) => b.center.z - a.center.z)[0];
  if (ramp) {
    const z = ramp.center.z - ramp.halfExtents.z + 4;
    const x = ramp.center.x;
    for (const dz of [-1.1, 1.1]) faces.boxes.push(box('post', x, DECK_TOP + 1 + 0.45, z + dz, 0.08, 0.9, 0.08, STEEL));
    faces.boxes.push(box('frame', x + 0.02, DECK_TOP + 1 + 0.9 + 0.55, z, 0.08, 1.2, 2.8, FRAME));
    faces.panels.push({ atlas: 'signs', cell: 'level', x: x - 0.04, y: DECK_TOP + 1 + 0.9 + 0.55, z, w: 2.6, h: 1.0, yaw: -Math.PI / 2 });
  }
}

function rentalFaces(faces: Faces): void {
  const office = buildingOf('rentalOffice');
  const front = office.center.z + office.size.z / 2;
  const x = office.center.x + 1;
  // A striped awning over the door side, pitched down toward the stop, on two poles.
  const depth = 2.4;
  const pitch = 0.2;
  for (let i = 0; i < 7; i++) faces.boxes.push(box('awning', x - 3.5 + 0.5 + i, 3.0, front + depth / 2, 1.0, 0.08, depth, i % 2 === 0 ? 0xb8322a : WHITE, { pitch }));
  for (const dx of [-3.3, 3.3]) faces.boxes.push(box('post', x + dx, 1.4, front + depth - 0.1, 0.08, 2.8, 0.08, STEEL));
  // A queue barrier under it: two rows of stanchions with belts between them, joined at the west end.
  const rows = [front + 1.4, front + 3.6];
  const posts = [0, 1, 2, 3, 4, 5].map((i) => x - 2.5 + i);
  for (const z of rows) {
    for (const px of posts) {
      faces.boxes.push(box('stanchion', px, 0.48, z, 0.06, 0.96, 0.06, STEEL), box('stanchion', px, 0.02, z, 0.3, 0.04, 0.3, STEEL));
    }
    for (let i = 1; i < posts.length; i++) faces.boxes.push(box('belt', (posts[i]! + posts[i - 1]!) / 2, 0.85, z, 1 - 0.06, 0.04, 0.03, 0xb8322a));
  }
  faces.boxes.push(box('belt', posts[0]!, 0.85, (rows[0]! + rows[1]!) / 2, 0.03, 0.04, rows[1]! - rows[0]! - 0.06, 0xb8322a));
}

export function arrivalFaces(course: BuiltCourse): Faces {
  const faces: Faces = { boxes: [], panels: [], lights: [] };
  terminalFaces(course, faces);
  carParkFaces(course, faces);
  rentalFaces(faces);
  return faces;
}
