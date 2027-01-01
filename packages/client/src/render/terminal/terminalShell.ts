import { ARRIVAL_OPENINGS, ARRIVAL_WALL_BOXES, LOUNGE_FLOOR, ROOM_HEIGHT, TERMINAL, TERMINAL_GROUND, type ArrivalOpening, type Box, type ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import type { GroupName, Surface, TerminalBatch } from './terminalBatch';
import { LAMPS } from './terminalLight';
import { at, block, panel, shape, slab, tube, type Brush } from './terminalShapes';
import type { Surfaces } from './terminalSurfaces';
import { zoneAt } from './terminalZones';

// The building itself: floors, ceilings, a face over every solid box of the shared layout, the glass, the arches and the pilasters. It reads the boxes, so a box added to the layout is drawn without a word here.

export const CEILING = TERMINAL.height - 0.06;
const DADO = 1.05;
const DADO_TRIM = 1.17;
const FRIEZE = 0.62;
// The glass of the front wall, and of the lounge's wall onto the apron.
export const FRONT_GLASS = { from: 0.9, to: 7.2 };
export const LOUNGE_GLASS = { from: LOUNGE_FLOOR + 0.75, to: 7.1 };

export const PALETTE = {
  wall: { hall: 0xf0dfbd, passport: 0xe6dcc4, baggage: 0xe3d2b4, 'duty-free': 0xeed3b2, lounge: 0xdfa983 } as Partial<Record<ZoneName, number>>,
  brass: 0xb98a3c,
  cedar: 0x7a4c2b,
  teal: 0x1f6f6d,
  cream: 0xefe3c6,
  ochre: 0xd39a70,
  clay: 0x9c6c50,
  frame: 0x3b332b,
  night: 0x34566c,
} as const;

interface Build {
  batch: TerminalBatch;
  s: Surfaces;
}

// Every group of wall boxes but the ones drawn by their own models and rails, so that walls added to the layout are faced too.
const DRAWN_ELSEWHERE = ['rails', 'bridge', 'plane', 'furniture'];
export const WALLS: readonly Box[] = Object.entries(ARRIVAL_WALL_BOXES)
  .filter(([name]) => !DRAWN_ELSEWHERE.includes(name))
  .flatMap(([, boxes]) => boxes);

const brush = (b: Build, zone: ZoneName, group: GroupName = zone): Brush => ({ batch: b.batch, group, zone });

// ---------- Floors and ceilings ----------

const ROOMS: readonly { zone: ZoneName; x0: number; x1: number; z0: number; z1: number }[] = [
  { zone: 'hall', x0: TERMINAL.x0, x1: TERMINAL.x1, z0: TERMINAL.z1, z1: 4 },
  { zone: 'baggage', x0: TERMINAL.x0, x1: -12, z0: 4, z1: TERMINAL.z0 },
  { zone: 'passport', x0: -12, x1: 12, z0: 4, z1: TERMINAL.z0 },
  { zone: 'duty-free', x0: 12, x1: TERMINAL.x1, z0: 4, z1: TERMINAL.z0 },
];

export const MEDALLION = { x: 0, z: -15, radius: 5.4 };

function floors(b: Build): void {
  const { s } = b;
  const tints: Partial<Record<ZoneName, number>> = { hall: 0xffffff, passport: 0xe9eaea, baggage: 0xe6e0d4, 'duty-free': 0xfff0e0 };
  for (const r of ROOMS) slab(brush(b, r.zone), s.stone, r.x0, r.x1, r.z0, r.z1, 0.012, tints[r.zone]);
  const band = (zone: ZoneName, x0: number, x1: number, z0: number, z1: number, y = 0.022) => slab(brush(b, zone), s.zellige, x0, x1, z0, z1, y);
  const line = (zone: ZoneName, x0: number, x1: number, z0: number, z1: number, colour: number) => slab(brush(b, zone), { ...s.plain, key: 'inlay', layer: 2 }, x0, x1, z0, z1, 0.026, colour);
  // The hall's zellige: a band round the walls, two down the middle to the centre exit and one across before the rooms.
  for (const x of [-5.4, 4.4]) {
    band('hall', x, x + 1, TERMINAL.z1 + 1.2, 1.4);
    line('hall', x - 0.12, x, TERMINAL.z1 + 1.2, 1.4, PALETTE.brass);
    line('hall', x + 1, x + 1.12, TERMINAL.z1 + 1.2, 1.4, PALETTE.brass);
  }
  for (const [z0, z1] of [[1.5, 2.7], [TERMINAL.z1 + 0.15, TERMINAL.z1 + 1.2]] as const) band('hall', TERMINAL.x0 + 0.15, TERMINAL.x1 - 0.15, z0, z1);
  for (const x of [TERMINAL.x0 + 0.15, TERMINAL.x1 - 1.15]) band('hall', x, x + 1, TERMINAL.z1 + 1.2, 1.5);
  slab(brush(b, 'hall'), s.medallion, MEDALLION.x - MEDALLION.radius, MEDALLION.x + MEDALLION.radius, MEDALLION.z - MEDALLION.radius, MEDALLION.z + MEDALLION.radius, 0.034, undefined, false, 0.9);
  // The café's own tiled floor in a wooden frame.
  band('hall', 14.6, 30, -16, -3.6);
  for (const [x0, x1, z0, z1] of [[14.4, 30.2, -16.2, -16], [14.4, 30.2, -3.6, -3.4], [14.4, 14.6, -16, -3.6], [30, 30.2, -16, -3.6]] as const) line('hall', x0, x1, z0, z1, PALETTE.cedar);
  // Passport: the queue lanes' lines and the yellow line to wait behind.
  for (const x of [-10, -5, 0, 5, 10]) line('passport', x - 0.05, x + 0.05, 14.6, 19, PALETTE.teal);
  line('passport', -10, 10, 15.2, 15.34, 0xe2b134);
  band('passport', -11.8, 11.8, 24.6, 25.8);
  band('passport', -11.8, 11.8, 5.2, 6);
  // Baggage: dark rubber round the belts, edged.
  slab(brush(b, 'baggage'), s.rubber, -26.4, -15.6, 7.8, 17.9, 0.022);
  for (const [x0, x1, z0, z1] of [[-26.5, -15.5, 7.65, 7.8], [-26.5, -15.5, 17.9, 18.05], [-26.5, -26.4, 7.8, 17.9], [-15.6, -15.5, 7.8, 17.9]] as const) line('baggage', x0, x1, z0, z1, 0xe2b134);
  // Duty-free: a tiled way from the door to the back.
  band('duty-free', 24.6, 27.4, 4.2, 25.8);
  for (const x of [24.45, 27.4]) line('duty-free', x, x + 0.15, 4.2, 25.8, PALETTE.brass);
}

// The lounge's floor slab, as the shared ground has it: its boxes between the rooms' ceiling and the lounge.
export const loungeSlabs = (): readonly Box[] => TERMINAL_GROUND.filter((g) => Math.abs(g.center.y + g.halfExtents.y - LOUNGE_FLOOR) < 0.01 && Math.abs(g.center.y - g.halfExtents.y - ROOM_HEIGHT) < 0.01);

const GALLERY = 7.6;

function lounge(b: Build): void {
  const { s } = b;
  for (const box of loungeSlabs()) {
    const x0 = box.center.x - box.halfExtents.x;
    const x1 = box.center.x + box.halfExtents.x;
    const z0 = box.center.z - box.halfExtents.z;
    const z1 = box.center.z + box.halfExtents.z;
    // Top: stone along the gallery, carpet behind it.
    if (z0 < GALLERY) slab(brush(b, 'lounge'), s.stone, x0, x1, z0, Math.min(z1, GALLERY), LOUNGE_FLOOR + 0.012, 0xf6e6d0);
    if (z1 > GALLERY) slab(brush(b, 'lounge'), s.carpet, x0, x1, Math.max(z0, GALLERY), z1, LOUNGE_FLOOR + 0.012);
    // Underneath: the rooms' cedar ceiling.
    for (const [zone, a, c] of [['baggage', TERMINAL.x0, -12], ['passport', -12, 12], ['duty-free', 12, TERMINAL.x1]] as const) {
      const left = Math.max(x0, a);
      const right = Math.min(x1, c);
      if (right > left) slab(brush(b, zone), s.plain, left, right, z0, z1, ROOM_HEIGHT - 0.008, zone === 'baggage' ? 0xdfe2dc : zone === 'passport' ? 0xeae4d4 : 0xf1e2c6, true);
    }
    // Its edges: plaster with a tiled band, seen from the hall and in the stairwell.
    const edge = (zone: ZoneName, x: number, z: number, length: number, yaw: number) => {
      panel(brush(b, zone), s.plaster, x, LOUNGE_FLOOR - 0.15, z, length, 0.3, yaw, { colour: PALETTE.cream });
    };
    if (z0 <= 4.01) {
      edge('hall', box.center.x, z0 - 0.02, x1 - x0, Math.PI);
      panel(brush(b, 'hall'), s.zellige, box.center.x, LOUNGE_FLOOR - 0.15, z0 - 0.03, x1 - x0, 0.14, Math.PI);
    } else edge('baggage', box.center.x, z0 - 0.01, x1 - x0, Math.PI);
    if (z1 < TERMINAL.z0 - 0.5) edge('baggage', box.center.x, z1 + 0.01, x1 - x0, 0);
    if (x0 > TERMINAL.x0 + 0.5) edge('baggage', x0 - 0.01, box.center.z, z1 - z0, -Math.PI / 2);
    if (x1 < TERMINAL.x1 - 0.5) edge('baggage', x1 + 0.01, box.center.z, z1 - z0, Math.PI / 2);
  }
  // The gallery's tiled strip and the carpet's border.
  slab(brush(b, 'lounge'), s.zellige, -33.8, 33.8, 4.3, 4.9, LOUNGE_FLOOR + 0.022);
  slab(brush(b, 'lounge'), s.zellige, TERMINAL.x0 + 0.15, TERMINAL.x1 - 0.15, GALLERY - 0.3, GALLERY, LOUNGE_FLOOR + 0.022);
}

function ceilings(b: Build): void {
  const { s } = b;
  const hall = brush(b, 'hall', 'roof');
  const upstairs = brush(b, 'lounge', 'roof');
  slab(hall, s.wood, TERMINAL.x0, TERMINAL.x1, TERMINAL.z1, 4, CEILING, 0xf4ede4, true, 2);
  slab(upstairs, s.wood, TERMINAL.x0, TERMINAL.x1, 4, TERMINAL.z0, CEILING, 0xf4ede4, true, 2);
  // Carved plaster coffers between cedar beams, with a lit strip down each bay.
  for (let x = -32; x <= 32; x += 8) {
    block(hall, s.wood, x, CEILING - 0.18, (TERMINAL.z1 + 4) / 2, 0.45, 0.36, 4 - TERMINAL.z1, 0xe2c29c);
    block(upstairs, s.wood, x, CEILING - 0.18, (4 + TERMINAL.z0) / 2, 0.45, 0.36, TERMINAL.z0 - 4, 0xe2c29c);
  }
  for (const z of [-17, -7]) block(hall, s.wood, 0, CEILING - 0.24, z, TERMINAL.x1 - TERMINAL.x0, 0.22, 0.3, 0xd4b08a);
  for (let x = -36; x <= 36; x += 8) {
    for (const z of [-20, -12, -2]) {
      slab(hall, s.plaster, x - 2, x + 2, z - 1.7, z + 1.7, CEILING - 0.015, PALETTE.cream, true, 1);
      slab(hall, s.glow, x - 1.2, x + 1.2, z - 0.16, z + 0.16, CEILING - 0.03, 0xfff1cf, true);
    }
    for (const z of [9, 21]) slab(upstairs, s.glow, x - 1.2, x + 1.2, z - 0.16, z + 0.16, CEILING - 0.03, 0xffe9bd, true);
  }
  // The rooms under the lounge: light strips and plaster beams.
  for (const lamp of LAMPS) {
    if (Math.abs(lamp.y - 3.4) > 0.01) continue;
    slab(brush(b, lamp.zone), s.glow, lamp.x - 0.9, lamp.x + 0.9, lamp.z - 0.14, lamp.z + 0.14, ROOM_HEIGHT - 0.02, 0xfff1cf, true);
  }
  // Carved bands and beams across the passport and baggage halls.
  for (const x of [-33, -26, -19, -6, 0, 6]) {
    const zone = zoneAt(x, 2, 12);
    const [z0, z1] = x < -32 ? [4.3, 14] : [4.3, TERMINAL.z0 - 0.3];
    block(brush(b, zone), s.plaster, x, ROOM_HEIGHT - 0.09, (z0 + z1) / 2, 0.42, 0.16, z1 - z0, PALETTE.cream);
    for (const side of [-0.23, 0.23]) block(brush(b, zone), s.zellige, x + side, ROOM_HEIGHT - 0.05, (z0 + z1) / 2, 0.06, 0.08, z1 - z0);
  }
  // Their ceilings: panel joints, air vents and round lamps.
  for (const [zone, x0, x1] of [['baggage', TERMINAL.x0, -12], ['passport', -12, 12]] as const) {
    const pen = brush(b, zone);
    const z0 = zone === 'baggage' ? 14.2 : 4.3;
    const left = zone === 'baggage' ? -31.8 : x0 + 0.2;
    const under = ROOM_HEIGHT - 0.014;
    for (let x = left + 1.4; x < x1; x += 2.4) slab(pen, s.plain, x - 0.014, x + 0.014, 4.3, TERMINAL.z0 - 0.3, under, 0x9a9890, true, 8);
    for (let z = 5.5; z < 25.6; z += 2.4) slab(pen, s.plain, zone === 'baggage' && z > z0 ? left : x0 + 0.2, x1 - 0.2, z - 0.014, z + 0.014, under, 0x9a9890, true, 8);
    const cool = ROOM_HEIGHT - 0.03;
    for (let x = left + 2.6; x < x1 - 1; x += 4.8) {
      for (const z of [7.9, 12.7, 17.5, 22.3]) {
        tube(pen, s.plain, x, cool + 0.012, z, 0.33, 0.02, 0xb9bdbf, 18);
        tube(pen, s.glow, x, cool, z, 0.25, 0.02, 0xe4f1ff, 18);
      }
      for (const z of [10.3, 19.9]) {
        slab(pen, s.plain, x + 1.9, x + 2.7, z - 0.4, z + 0.4, cool + 0.005, 0x84888a, true);
        for (let k = 0; k < 6; k++) slab(pen, s.plain, x + 1.96, x + 2.64, z - 0.32 + k * 0.12, z - 0.27 + k * 0.12, cool, 0xd9dcda, true);
      }
    }
  }
  // The duty free's ceiling in coffers, a lamp in every other one.
  const shop = brush(b, 'duty-free');
  for (let x = 16; x <= 36; x += 4) block(shop, s.wood, x, ROOM_HEIGHT - 0.11, 15, 0.22, 0.2, TERMINAL.z0 - 4.3, 0xe2c29c);
  for (let z = 7.5; z <= 24; z += 3.6) block(shop, s.wood, 26, ROOM_HEIGHT - 0.1, z, 27.6, 0.17, 0.2, 0xe2c29c);
  for (let x = 14; x <= 38; x += 4) {
    for (let k = 0; k < 4; k++) if ((x / 2 + k) % 2 === 1) slab(shop, s.glow, x - 0.55, x + 0.55, 8.9 + k * 3.6 - 0.55, 8.9 + k * 3.6 + 0.55, ROOM_HEIGHT - 0.03, 0xfff1cf, true);
  }
}

// ---------- Walls ----------

const inBuilding = (x: number, z: number) => x > TERMINAL.x0 + 0.02 && x < TERMINAL.x1 - 0.02 && z > TERMINAL.z1 + 0.02 && z < TERMINAL.z0 - 0.02;

const isFront = (box: Box) => Math.abs(box.center.z - TERMINAL.z1) < 0.05 && box.halfExtents.z < 0.3;
const isBack = (box: Box) => Math.abs(box.center.z - TERMINAL.z0) < 0.05 && box.halfExtents.z < 0.3;

const glassOf = (box: Box) => (isFront(box) ? FRONT_GLASS : isBack(box) ? LOUNGE_GLASS : null);

// The points along [from, to] that cut it at most `step` apart, with the given marks kept.
function cuts(from: number, to: number, marks: readonly number[], step: number): number[] {
  const fixed = [from, ...marks.filter((m) => m > from + 0.01 && m < to - 0.01).sort((a, b) => a - b), to];
  const out = [from];
  for (let i = 1; i < fixed.length; i++) {
    const a = fixed[i - 1]!;
    const c = fixed[i]!;
    const n = Math.max(1, Math.ceil((c - a) / step));
    for (let k = 1; k <= n; k++) out.push(a + ((c - a) * k) / n);
  }
  return out;
}

interface Style {
  surface: Surface;
  colour: number;
}

function interiorStyle(s: Surfaces, zone: ZoneName, y: number): Style {
  const floor = zone === 'lounge' ? LOUNGE_FLOOR : 0;
  const top = zone === 'hall' || zone === 'lounge' ? CEILING : ROOM_HEIGHT;
  const h = y - floor;
  if (h < DADO) return { surface: s.zellige, colour: 0xffffff };
  if (h < DADO_TRIM) return { surface: s.plain, colour: PALETTE.brass };
  if (y > top - FRIEZE) return { surface: s.plaster, colour: 0xfff4de };
  if (y > top - FRIEZE - 0.1) return { surface: s.wood, colour: 0xc9ab8c };
  // Upstairs-high walls get a second carved band half way.
  if ((zone === 'hall' || zone === 'lounge') && y > 3.45 && y < 4.15) return { surface: s.plaster, colour: 0xfff4de };
  return { surface: s.plain, colour: PALETTE.wall[zone] ?? 0xe8dcc4 };
}

function exteriorStyle(s: Surfaces, box: Box, y: number): Style {
  const fullHeight = box.halfExtents.y * 2 >= TERMINAL.height - 0.01 || box.center.y + box.halfExtents.y >= TERMINAL.height - 0.01;
  if (fullHeight && !isFront(box) && y > 1 && y < 3.2) return { surface: s.lit, colour: PALETTE.night };
  if (y < 0.9) return { surface: s.lit, colour: PALETTE.clay };
  if (y > TERMINAL.height - 0.5) return { surface: s.lit, colour: PALETTE.cream };
  return { surface: s.lit, colour: PALETTE.ochre };
}

const MARKS = [0, DADO, DADO_TRIM, 0.9, 1, 3.2, 3.45, ROOM_HEIGHT - FRIEZE - 0.1, ROOM_HEIGHT - FRIEZE, ROOM_HEIGHT, LOUNGE_FLOOR, 4.15, LOUNGE_FLOOR + DADO, LOUNGE_FLOOR + DADO_TRIM, FRONT_GLASS.from, FRONT_GLASS.to, LOUNGE_GLASS.from, LOUNGE_GLASS.to, CEILING - FRIEZE - 0.1, CEILING - FRIEZE, TERMINAL.height - 0.5, CEILING];

// The four sides, the top and the underside of one solid box of the layout.
export function wallFaces(b: { batch: TerminalBatch; s: Surfaces }, box: Box): void {
  const { s } = b;
  const { center: c, halfExtents: h } = box;
  const bottom = c.y - h.y;
  const top = c.y + h.y;
  const glass = glassOf(box);
  const faces = [
    { nx: 0, nz: 1, from: c.x - h.x, to: c.x + h.x, plane: c.z + h.z },
    { nx: 0, nz: -1, from: c.x - h.x, to: c.x + h.x, plane: c.z - h.z },
    { nx: 1, nz: 0, from: c.z - h.z, to: c.z + h.z, plane: c.x + h.x },
    { nx: -1, nz: 0, from: c.z - h.z, to: c.z + h.z, plane: c.x - h.x },
  ];
  for (const face of faces) {
    const alongX = face.nx === 0;
    const us = cuts(face.from, face.to, alongX ? [-40, -39.85, -12.15, -11.85, 11.85, 12.15, 39.85, 40] : [-24, -23.85, 3.85, 4.15, 25.85, 26], Infinity);
    const ys = cuts(bottom, Math.min(top, CEILING), MARKS, Infinity);
    const yaw = Math.atan2(face.nx, face.nz);
    for (let i = 1; i < us.length; i++) {
      for (let j = 1; j < ys.length; j++) {
        const [u0, u1, y0, y1] = [us[i - 1]!, us[i]!, ys[j - 1]!, ys[j]!];
        const middle = (y0 + y1) / 2;
        if (glass && middle > glass.from && middle < glass.to) continue;
        const out = (u: number) => [(alongX ? u : face.plane) + face.nx * 0.3, (alongX ? face.plane : u) + face.nz * 0.3] as const;
        const inside = inBuilding(...out((u0 + u1) / 2));
        // The lamps' light is baked into the corners, which takes small panels; the sun lights the outside point by point.
        const across = inside ? cuts(u0, u1, [], 1.6) : [u0, u1];
        const up = inside ? cuts(y0, y1, [], 1.3) : [y0, y1];
        for (let k = 1; k < across.length; k++) {
          for (let l = 1; l < up.length; l++) {
            const u = (across[k]! + across[k - 1]!) / 2;
            const y = (up[l]! + up[l - 1]!) / 2;
            const [sx, sz] = out(u);
            const zone: ZoneName = inside ? zoneAt(sx, y, sz) : sz > TERMINAL.z0 ? 'apron' : 'outside';
            const style = inside ? interiorStyle(s, zone, y) : exteriorStyle(s, box, y);
            const pen = brush(b, zone, inside ? zone : 'shell');
            panel(pen, style.surface, alongX ? u : face.plane, y, alongX ? face.plane : u, across[k]! - across[k - 1]!, up[l]! - up[l - 1]!, yaw, { colour: style.colour });
          }
        }
      }
    }
  }
  const inside = inBuilding(c.x + (Math.abs(c.x) > 39 ? -Math.sign(c.x) : 0), c.z + (c.z < -23 ? 1 : c.z > 25.9 ? -1 : 0));
  const zoneUnder = zoneAt(c.x, Math.max(0, bottom - 0.5), c.z);
  if (top < CEILING - 0.05 && inside && Math.abs(top - ROOM_HEIGHT) > 0.02) slab(brush(b, zoneAt(c.x, top, c.z)), s.plain, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, top, PALETTE.cream);
  if (bottom > 0.5 && inside && Math.abs(bottom - LOUNGE_FLOOR) > 0.02) slab(brush(b, zoneUnder), s.plaster, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, bottom, PALETTE.cream, true);
  if (glass) glazing(b, box, glass);
}

// The pane in a wall of glass and the frames on both its sides.
function glazing(b: Build, box: Box, glass: { from: number; to: number }): void {
  const { s } = b;
  const { center: c, halfExtents: h } = box;
  const from = Math.max(glass.from, c.y - h.y);
  const to = Math.min(glass.to, c.y + h.y);
  if (to - from < 0.1) return;
  const zone: ZoneName = isFront(box) ? 'hall' : 'lounge';
  const pen = brush(b, zone, 'shell');
  panel(pen, s.glass, c.x, (from + to) / 2, c.z, h.x * 2, to - from, 0, { colour: 0x9fc6d8 });
  const bays = Math.max(1, Math.round((h.x * 2) / 2));
  for (let i = 0; i <= bays; i++) block(pen, s.plain, c.x - h.x + (h.x * 2 * i) / bays, (from + to) / 2, c.z, 0.09, to - from, 0.34, PALETTE.frame);
  for (const y of [from, (from + to) / 2 + 0.6, to]) block(pen, s.plain, c.x, y, c.z, h.x * 2, 0.1, 0.34, PALETTE.frame);
  // Sill and head in stone and brass.
  block(pen, s.plain, c.x, from - 0.04, c.z, h.x * 2, 0.08, 0.36, PALETTE.brass);
}

// ---------- Rails ----------

const straight = (box: Box) => Math.abs(box.rot.x) < 1e-6 && Math.abs(box.rot.y) < 1e-6;

// The balustrades indoors: glass between brass posts under a cedar handrail. The tilted ones belong to the stair models.
function rails(b: Build): void {
  const { s } = b;
  for (const box of ARRIVAL_WALL_BOXES.rails) {
    if (!straight(box) || box.center.z > TERMINAL.z0) continue;
    const { center: c, halfExtents: h } = box;
    const alongX = h.x >= h.z;
    const length = (alongX ? h.x : h.z) * 2;
    const bottom = c.y - h.y;
    const top = c.y + h.y;
    const pen = brush(b, 'lounge');
    const run = (surface: Surface, y: number, tall: number, thick: number, colour: number) => block(pen, surface, c.x, y, c.z, alongX ? length : thick, tall, alongX ? thick : length, colour);
    run(s.wood, top - 0.04, 0.09, 0.16, 0xb08a68);
    run(s.plain, bottom + 0.06, 0.12, 0.14, PALETTE.brass);
    panel(brush(b, 'lounge', 'shell'), s.glass, c.x, (bottom + top) / 2, c.z, length, top - bottom - 0.14, alongX ? 0 : Math.PI / 2, { colour: 0xbfe0e8 });
    const posts = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= posts; i++) {
      const u = -length / 2 + 0.04 + ((length - 0.08) * i) / posts;
      block(pen, s.plain, c.x + (alongX ? u : 0), (bottom + top) / 2, c.z + (alongX ? 0 : u), 0.07, top - bottom - 0.04, 0.07, PALETTE.brass);
    }
  }
}

// ---------- Pilasters and arches ----------

// Engaged columns: shallower than a player's radius, so nobody walks into one.
export const PILASTER = 0.2;
export const PILASTERS: readonly { x: number; z: number; from: number; to: number; zone: ZoneName }[] = [
  ...[-38.6, -36, -22, -15.5, -8.5, 8.5, 15.5, 22, 36, 38.6].map((x) => ({ x, z: TERMINAL.z1 + 0.15, from: 0, to: CEILING, zone: 'hall' as const })),
  ...[-18, -8, 2].flatMap((z) => [TERMINAL.x0 + 0.15, TERMINAL.x1 - 0.15].map((x) => ({ x, z, from: 0, to: CEILING, zone: 'hall' as const }))),
  ...[-31.5, -21, -7, 7, 17, 21, 31.5].map((x) => ({ x, z: 3.85, from: 0, to: ROOM_HEIGHT - 0.3, zone: 'hall' as const })),
  ...[-31, -21, -11, 2, 15, 25, 35].map((x) => ({ x, z: TERMINAL.z0 - 0.15, from: LOUNGE_FLOOR, to: CEILING, zone: 'lounge' as const })),
];

function pilasters(b: Build): void {
  const { s } = b;
  for (const p of PILASTERS) {
    const pen = brush(b, p.zone);
    const height = p.to - p.from;
    tube(pen, s.plaster, p.x, p.from + height / 2, p.z, PILASTER * 0.82, height, 0xf6ead0, 12);
    tube(pen, s.zellige, p.x, p.from + 0.55, p.z, PILASTER * 0.9, 1.1, 0xffffff, 12);
    for (const [y, r] of [[p.from + 0.07, PILASTER], [p.from + 1.14, PILASTER * 0.95], [p.to - 0.36, PILASTER * 0.95]] as const) tube(pen, s.plain, p.x, y, p.z, r, 0.1, PALETTE.brass, 12);
    tube(pen, s.plaster, p.x, p.to - 0.17, p.z, PILASTER * 0.85, 0.32, 0xfff4de, 12, PILASTER * 1.25);
  }
}

// The bottom of the lowest solid box over an opening, or the opening's own top.
export function headOf(opening: ArrivalOpening): number {
  let head = opening.y1;
  const mid = (opening.from + opening.to) / 2;
  for (const box of WALLS) {
    const across = opening.axis === 'x' ? box.center.z : box.center.x;
    const along = opening.axis === 'x' ? box.center.x : box.center.z;
    const half = opening.axis === 'x' ? box.halfExtents.x : box.halfExtents.z;
    const bottom = box.center.y - box.halfExtents.y;
    if (Math.abs(across - opening.at) < 0.2 && Math.abs(along - mid) < half && bottom > opening.y0 + 1) head = Math.min(head, bottom);
  }
  return head;
}

export const ARCHED = ['hall-baggage', 'hall-passport', 'hall-duty-free', 'passport-baggage', 'passport-duty-free', 'staff-door', 'gate-door'];

// A pointed arch filling the top corners of an opening, with a tiled rim.
export function arch(b: { batch: TerminalBatch; s: Surfaces }, zone: ZoneName, axis: 'x' | 'z', at_: number, from: number, to: number, spring: number, head: number, depth: number, group: GroupName = zone): void {
  const { s } = b;
  const half = (to - from) / 2;
  const apex = head - 0.1;
  const curve = (path: THREE.Path, lift: number) => {
    path.quadraticCurveTo(-half, apex - 0.12 + lift, 0, apex + lift);
    path.quadraticCurveTo(half, apex - 0.12 + lift, half, spring + lift);
  };
  const spandrel = new THREE.Shape();
  spandrel.moveTo(-half, spring);
  curve(spandrel, 0);
  spandrel.lineTo(half, head);
  spandrel.lineTo(-half, head);
  const mid = (from + to) / 2;
  const matrix = axis === 'x' ? at(mid, 0, at_) : at(at_, 0, mid, Math.PI / 2);
  shape(brush(b, zone, group), s.plaster, spandrel, depth, matrix, 0xf8ecd2);
  const rim = new THREE.Shape();
  rim.moveTo(-half, spring - 0.14);
  curve(rim, -0.14);
  rim.lineTo(half, spring);
  rim.quadraticCurveTo(half, apex - 0.12, 0, apex);
  rim.quadraticCurveTo(-half, apex - 0.12, -half, spring);
  shape(brush(b, zone, group), s.zellige, rim, depth + 0.04, matrix);
}

function arches(b: Build): void {
  for (const o of ARRIVAL_OPENINGS) {
    if (!ARCHED.includes(o.id)) continue;
    const head = headOf(o) - o.y0;
    const top = o.y0 + head;
    const spring = top - Math.min(1.1, Math.max(0.5, (o.to - o.from) * 0.28));
    arch(b, o.between[0], o.axis, o.at, o.from, o.to, spring, top, 0.34);
  }
  // The exits: an arch in the glass front over each, under the wall's head where the layout closes it lower.
  for (const o of ARRIVAL_OPENINGS) {
    if (!o.id.startsWith('exit-')) continue;
    const head = Math.min(6.4, headOf(o));
    arch(b, 'hall', 'x', TERMINAL.z1, o.from, o.to, head - (head > 5 ? 2.1 : 0.9), head, 0.34, 'shell');
    block(brush(b, 'hall', 'shell'), b.s.plaster, (o.from + o.to) / 2, head + 0.15, TERMINAL.z1, o.to - o.from, 0.3, 0.36, 0xf8ecd2);
  }
}

export function buildShell(batch: TerminalBatch, s: Surfaces): void {
  const b = { batch, s };
  floors(b);
  lounge(b);
  ceilings(b);
  for (const box of WALLS) wallFaces(b, box);
  rails(b);
  pilasters(b);
  arches(b);
}
