import { ARRIVAL_OPENINGS, ARRIVAL_WALL_BOXES, LOUNGE_FLOOR, ROOM_HEIGHT, TERMINAL, TERMINAL_GROUND, type ArrivalOpening, type Box, type ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import type { GroupName, Surface, TerminalBatch } from './terminalBatch';
import { LATTICE_CELL, LATTICE_DEPTH, lattice, type LatticeHole, type LatticeRect } from './terminalLattice';
import { LAMPS } from './terminalLight';
import { at, block, panel, slab, tube, type Brush } from './terminalShapes';
import type { Surfaces } from './terminalSurfaces';
import { zoneAt } from './terminalZones';

// The building itself: floors, ceilings, a face over every solid box of the shared layout, the glass and its lattice, the doorways and the columns. It reads the boxes, so a box added to the layout is drawn without a word here.

export const CEILING = TERMINAL.height - 0.06;
const PLINTH = 0.42;
const REVEAL = 0.14;
// The glass of the front wall, and of the lounge's wall onto the apron.
export const FRONT_GLASS = { from: 0.9, to: 7.2 };
export const LOUNGE_GLASS = { from: LOUNGE_FLOOR + 0.75, to: 7.1 };

export const PALETTE = {
  wall: { hall: 0xeeede8, passport: 0xe6eaec, baggage: 0xe8e7e1, 'duty-free': 0xf0ebe0, lounge: 0xece9e3 } as Partial<Record<ZoneName, number>>,
  // Upstairs-high white is a touch warm.
  upper: 0xf6f0e2,
  white: 0xf2f1ec,
  shade: 0xc9cccd,
  stone: 0xbab6ae,
  steel: 0x9aa3aa,
  clay: 0x9c6c50,
  slate: 0x2f3e4c,
  terracotta: 0xc47f5e,
  inlay: 0xb4bfc6,
  brass: 0xb98a3c,
  cedar: 0x7a4c2b,
  teal: 0x1f6f6d,
  cream: 0xefe3c6,
  frame: 0x3b332b,
  night: 0x46687f,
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
  const tints: Partial<Record<ZoneName, number>> = { hall: 0xffffff, passport: 0xe6ebef, baggage: 0xf3f1ec, 'duty-free': 0xfbf4e8 };
  for (const r of ROOMS) slab(brush(b, r.zone), s.stone, r.x0, r.x1, r.z0, r.z1, 0.012, tints[r.zone]);
  const line = (zone: ZoneName, x0: number, x1: number, z0: number, z1: number, colour: number) => slab(brush(b, zone), { ...s.plain, key: 'inlay', layer: 2 }, x0, x1, z0, z1, 0.026, colour);
  // The hall's quiet lines: two down the middle to the centre exit, one round the walls, and the big diamond.
  for (const x of [-5.4, 5.16]) line('hall', x, x + 0.24, TERMINAL.z1 + 1.2, 2.4, PALETTE.inlay);
  for (const [z0, z1] of [[2.4, 2.64], [TERMINAL.z1 + 0.96, TERMINAL.z1 + 1.2]] as const) line('hall', TERMINAL.x0 + 0.96, TERMINAL.x1 - 0.96, z0, z1, PALETTE.inlay);
  for (const x of [TERMINAL.x0 + 0.96, TERMINAL.x1 - 1.2]) line('hall', x, x + 0.24, TERMINAL.z1 + 1.2, 2.4, PALETTE.inlay);
  slab(brush(b, 'hall'), s.medallion, MEDALLION.x - MEDALLION.radius, MEDALLION.x + MEDALLION.radius, MEDALLION.z - MEDALLION.radius, MEDALLION.z + MEDALLION.radius, 0.034, undefined, false, 0.9);
  // The café's own warm floor.
  slab(brush(b, 'hall'), s.stone, 14.6, 30, -16, -3.6, 0.022, 0xe2c7a0);
  for (const [x0, x1, z0, z1] of [[14.4, 30.2, -16.2, -16], [14.4, 30.2, -3.6, -3.4], [14.4, 14.6, -16, -3.6], [30, 30.2, -16, -3.6]] as const) line('hall', x0, x1, z0, z1, 0x9d8a70);
  // Passport: the queue lanes' lines, the yellow line to wait behind, and the one band of zellige.
  for (const x of [-10, -5, 0, 5, 10]) line('passport', x - 0.05, x + 0.05, 14.6, 19, PALETTE.slate);
  line('passport', -10, 10, 15.2, 15.34, 0xe2b134);
  slab(brush(b, 'passport'), s.zellige, -11.8, 11.8, 5.2, 5.8, 0.022);
  line('passport', -11.8, 11.8, 24.9, 25.2, PALETTE.inlay);
  // Baggage: dark rubber round the belts, edged.
  slab(brush(b, 'baggage'), s.rubber, -26.4, -15.6, 7.8, 17.9, 0.022);
  for (const [x0, x1, z0, z1] of [[-26.5, -15.5, 7.65, 7.8], [-26.5, -15.5, 17.9, 18.05], [-26.5, -26.4, 7.8, 17.9], [-15.6, -15.5, 7.8, 17.9]] as const) line('baggage', x0, x1, z0, z1, 0xe2b134);
  // Duty-free: a warm way from the door to the back.
  line('duty-free', 24.6, 27.4, 4.2, 25.8, 0xe3d6c0);
  for (const x of [24.45, 27.4]) line('duty-free', x, x + 0.15, 4.2, 25.8, PALETTE.steel);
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
    if (z0 < GALLERY) slab(brush(b, 'lounge'), s.stone, x0, x1, z0, Math.min(z1, GALLERY), LOUNGE_FLOOR + 0.012);
    if (z1 > GALLERY) slab(brush(b, 'lounge'), s.carpet, x0, x1, Math.max(z0, GALLERY), z1, LOUNGE_FLOOR + 0.012);
    // Underneath: the rooms' ceiling.
    for (const [zone, a, c] of [['baggage', TERMINAL.x0, -12], ['passport', -12, 12], ['duty-free', 12, TERMINAL.x1]] as const) {
      const left = Math.max(x0, a);
      const right = Math.min(x1, c);
      if (right > left) slab(brush(b, zone), s.plain, left, right, z0, z1, ROOM_HEIGHT - 0.008, zone === 'baggage' ? 0xdcdfdd : zone === 'passport' ? 0xdfe2e4 : 0xe6e0d4, true);
    }
    // Its edges: white with a dark line, seen from the hall and in the stairwell.
    const edge = (zone: ZoneName, x: number, z: number, length: number, yaw: number) => {
      panel(brush(b, zone), s.plain, x, LOUNGE_FLOOR - 0.15, z, length, 0.3, yaw, { colour: PALETTE.white });
    };
    if (z0 <= 4.01) {
      edge('hall', box.center.x, z0 - 0.02, x1 - x0, Math.PI);
      panel(brush(b, 'hall'), s.plain, box.center.x, LOUNGE_FLOOR - 0.24, z0 - 0.03, x1 - x0, 0.07, Math.PI, { colour: PALETTE.slate });
    } else edge('baggage', box.center.x, z0 - 0.01, x1 - x0, Math.PI);
    if (z1 < TERMINAL.z0 - 0.5) edge('baggage', box.center.x, z1 + 0.01, x1 - x0, 0);
    if (x0 > TERMINAL.x0 + 0.5) edge('baggage', x0 - 0.01, box.center.z, z1 - z0, -Math.PI / 2);
    if (x1 < TERMINAL.x1 - 0.5) edge('baggage', x1 + 0.01, box.center.z, z1 - z0, Math.PI / 2);
  }
  // The gallery's line and the carpet's border.
  for (const [z0, z1] of [[4.3, 4.5], [GALLERY - 0.3, GALLERY]] as const) slab(brush(b, 'lounge'), { ...s.plain, key: 'inlay', layer: 2 }, TERMINAL.x0 + 0.15, TERMINAL.x1 - 0.15, z0, z1, LOUNGE_FLOOR + 0.022, PALETTE.inlay);
}

// A diamond lying flat, facing down.
function diamond(pen: Brush, surface: Surface, x: number, y: number, z: number, rx: number, rz: number, colour: number, gain?: number): void {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-rx, 0, 0, 0, 0, -rz, rx, 0, 0, 0, 0, rz], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.5, 0.5, 0, 1, 0.5, 0.5, 1], 2));
  // Wound to face down.
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const matrix = at(x, y, z);
  pen.batch.add(pen.group, pen.zone, surface, geometry, { matrix, colour, gain });
  geometry.dispose();
}

// A coffer shaped as a diamond with daylight in it: a white frame stepping in to the sky.
function coffer(pen: Brush, s: Surfaces, x: number, y: number, z: number, rx: number, rz: number): void {
  diamond(pen, s.plain, x, y, z, rx, rz, PALETTE.shade);
  diamond(pen, s.plain, x, y - 0.006, z, rx * 0.86, rz * 0.86, 0xffffff, 1.2);
  diamond(pen, s.glow, x, y - 0.012, z, rx * 0.62, rz * 0.62, 0xcfe4f4);
  diamond(pen, s.glow, x, y - 0.018, z, rx * 0.34, rz * 0.34, 0xf4f9ff);
}

function ceilings(b: Build): void {
  const { s } = b;
  const hall = brush(b, 'hall', 'roof');
  const upstairs = brush(b, 'lounge', 'roof');
  slab(hall, s.plain, TERMINAL.x0, TERMINAL.x1, TERMINAL.z1, 4, CEILING, 0xd8dadb, true, 2);
  slab(upstairs, s.plain, TERMINAL.x0, TERMINAL.x1, 4, TERMINAL.z0, CEILING, 0xd8dadb, true, 2);
  // White beams, with diamond coffers full of daylight between them.
  for (let x = -32; x <= 32; x += 8) {
    block(hall, s.plain, x, CEILING - 0.14, (TERMINAL.z1 + 4) / 2, 0.3, 0.28, 4 - TERMINAL.z1, PALETTE.white);
    block(upstairs, s.plain, x, CEILING - 0.14, (4 + TERMINAL.z0) / 2, 0.3, 0.28, TERMINAL.z0 - 4, PALETTE.white);
  }
  for (let x = -36; x <= 36; x += 8) {
    for (const z of [-19, -10, -1]) coffer(hall, s, x, CEILING - 0.012, z, 3.1, 4.1);
    for (const z of [9.5, 20]) coffer(upstairs, s, x, CEILING - 0.012, z, 3.1, 4.6);
  }
  // The rooms under the lounge: light lines and white beams.
  for (const lamp of LAMPS) {
    if (Math.abs(lamp.y - 3.4) > 0.01) continue;
    slab(brush(b, lamp.zone), s.glow, lamp.x - 0.9, lamp.x + 0.9, lamp.z - 0.14, lamp.z + 0.14, ROOM_HEIGHT - 0.02, 0xfffaf0, true);
  }
  // White beams across the passport and baggage halls.
  for (const x of [-33, -26, -19, -6, 0, 6]) {
    const zone = zoneAt(x, 2, 12);
    const [z0, z1] = x < -32 ? [4.3, 14] : [4.3, TERMINAL.z0 - 0.3];
    block(brush(b, zone), s.plain, x, ROOM_HEIGHT - 0.09, (z0 + z1) / 2, 0.3, 0.16, z1 - z0, PALETTE.white);
  }
  // Their ceilings: panel joints, air vents and round lamps.
  for (const [zone, x0, x1] of [['baggage', TERMINAL.x0, -12], ['passport', -12, 12]] as const) {
    const pen = brush(b, zone);
    const z0 = zone === 'baggage' ? 14.2 : 4.3;
    const left = zone === 'baggage' ? -31.8 : x0 + 0.2;
    const under = ROOM_HEIGHT - 0.014;
    for (let x = left + 1.4; x < x1; x += 2.4) slab(pen, s.plain, x - 0.014, x + 0.014, 4.3, TERMINAL.z0 - 0.3, under, 0xc6c9ca, true, 8);
    for (let z = 5.5; z < 25.6; z += 2.4) slab(pen, s.plain, zone === 'baggage' && z > z0 ? left : x0 + 0.2, x1 - 0.2, z - 0.014, z + 0.014, under, 0xc6c9ca, true, 8);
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
  // The duty free's ceiling in white coffers, a diamond lamp in every other one.
  const shop = brush(b, 'duty-free');
  for (let x = 16; x <= 36; x += 4) block(shop, s.plain, x, ROOM_HEIGHT - 0.11, 15, 0.16, 0.2, TERMINAL.z0 - 4.3, PALETTE.white);
  for (let z = 7.5; z <= 24; z += 3.6) block(shop, s.plain, 26, ROOM_HEIGHT - 0.1, z, 27.6, 0.17, 0.14, PALETTE.white);
  for (let x = 14; x <= 38; x += 4) {
    for (let k = 0; k < 4; k++) if ((x / 2 + k) % 2 === 1) diamond(shop, s.glow, x, ROOM_HEIGHT - 0.03, 8.9 + k * 3.6, 1.2, 1.2, 0xfffaf0);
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

function interiorStyle(s: Surfaces, zone: ZoneName, x: number, y: number, z: number): Style {
  const floor = zone === 'lounge' ? LOUNGE_FLOOR : 0;
  const top = zone === 'hall' || zone === 'lounge' ? CEILING : ROOM_HEIGHT;
  if (y - floor < PLINTH) return { surface: s.plain, colour: PALETTE.stone };
  if (y > top - REVEAL) return { surface: s.plain, colour: PALETTE.shade };
  // The hall's one warm wall, either side of the passport doors.
  if (zone === 'hall' && y < 3.45 && Math.abs(z - 3.85) < 0.3 && Math.abs(x) > 4 && Math.abs(x) < 11.85) return { surface: s.panel, colour: PALETTE.terracotta };
  const colour = zone === 'hall' && y > 3.45 ? PALETTE.upper : (PALETTE.wall[zone] ?? PALETTE.white);
  // And one at the far end of the passport hall and of the duty free.
  if (Math.abs(z - (TERMINAL.z0 - 0.15)) < 0.3 && y < 3.55 && ((zone === 'passport' && Math.abs(x) < 4.6) || (zone === 'duty-free' && x > 21 && x < 31))) return { surface: s.panel, colour: PALETTE.terracotta };
  return { surface: s.panel, colour };
}

function exteriorStyle(s: Surfaces, box: Box, y: number): Style {
  const fullHeight = box.halfExtents.y * 2 >= TERMINAL.height - 0.01 || box.center.y + box.halfExtents.y >= TERMINAL.height - 0.01;
  if (fullHeight && !isFront(box) && y > 1 && y < 3.2) return { surface: s.lit, colour: PALETTE.night };
  if (y < 0.9) return { surface: s.lit, colour: PALETTE.stone };
  return { surface: s.lit, colour: PALETTE.white };
}

const MARKS = [0, PLINTH, 0.9, 1, 3.2, 3.45, ROOM_HEIGHT - REVEAL, ROOM_HEIGHT, LOUNGE_FLOOR, LOUNGE_FLOOR + PLINTH, FRONT_GLASS.from, FRONT_GLASS.to, LOUNGE_GLASS.from, LOUNGE_GLASS.to, CEILING - REVEAL, TERMINAL.height - 0.5, CEILING];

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
            const style = inside ? interiorStyle(s, zone, alongX ? u : face.plane, y, alongX ? face.plane : u) : exteriorStyle(s, box, y);
            const pen = brush(b, zone, inside ? zone : 'shell');
            panel(pen, style.surface, alongX ? u : face.plane, y, alongX ? face.plane : u, across[k]! - across[k - 1]!, up[l]! - up[l - 1]!, yaw, { colour: style.colour });
          }
        }
      }
    }
  }
  const inside = inBuilding(c.x + (Math.abs(c.x) > 39 ? -Math.sign(c.x) : 0), c.z + (c.z < -23 ? 1 : c.z > 25.9 ? -1 : 0));
  const zoneUnder = zoneAt(c.x, Math.max(0, bottom - 0.5), c.z);
  if (top < CEILING - 0.05 && inside && Math.abs(top - ROOM_HEIGHT) > 0.02) slab(brush(b, zoneAt(c.x, top, c.z)), s.plain, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, top, PALETTE.white);
  if (bottom > 0.5 && inside && Math.abs(bottom - LOUNGE_FLOOR) > 0.02) slab(brush(b, zoneUnder), s.plain, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, bottom, PALETTE.white, true);
  if (glass) glazing(b, box, glass);
}

// The two walls of glass, each with the doors its lattice leaves clear. The lounge's faces into the lounge, so its u runs the other way.
export function glassLattices(): readonly { zone: ZoneName; rect: LatticeRect; holes: LatticeHole[] }[] {
  const x = (TERMINAL.x0 + TERMINAL.x1) / 2;
  const w = TERMINAL.x1 - TERMINAL.x0;
  return ([['hall', TERMINAL.z1, FRONT_GLASS, 0], ['lounge', TERMINAL.z0, LOUNGE_GLASS, Math.PI]] as const).map(([zone, z, glass, yaw]) => {
    const rect = { x, y: (glass.from + glass.to) / 2, z, w, h: glass.to - glass.from, yaw };
    const holes = ARRIVAL_OPENINGS.filter((o) => o.axis === 'x' && Math.abs(o.at - z) < 0.05 && o.y1 > glass.from).map((o) => {
      const [u0, u1] = yaw === 0 ? [o.from - x, o.to - x] : [x - o.to, x - o.from];
      return { u0, u1, y0: o.y0, y1: o.y1 };
    });
    return { zone, rect, holes };
  });
}

// The pane in a wall of glass, with its stars laid out by the lattice's diamonds: the front's in the upper half of the map, the lounge's in the lower.
function glazing(b: Build, box: Box, glass: { from: number; to: number }): void {
  const { s } = b;
  const { center: c, halfExtents: h } = box;
  const from = Math.max(glass.from, c.y - h.y);
  const to = Math.min(glass.to, c.y + h.y);
  if (to - from < 0.1) return;
  const front = isFront(box);
  const pen = brush(b, front ? 'hall' : 'lounge', 'shell');
  const u = (x: number) => (x - TERMINAL.x0) / LATTICE_CELL;
  const v = (y: number) => (front ? 0.5 : 0) + (0.5 * (y - glass.from)) / (glass.to - glass.from);
  panel(pen, s.glazing, c.x, (from + to) / 2, c.z, h.x * 2, to - from, 0, { cell: [u(c.x - h.x), v(from), u(c.x + h.x), v(to)] });
  block(pen, s.plain, c.x, from - 0.04, c.z, h.x * 2, 0.08, 0.3, PALETTE.stone);
}

// The sun through the lattice: soft bright diamonds slanting away from the glass, laid on a floor or up a wall.
function sunPatch(pen: Brush, s: Surfaces, corner: (along: number, out: number) => [number, number, number], length: number, reach: number): void {
  const geometry = new THREE.PlaneGeometry(1, 1, Math.ceil(length / 4), 4);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const along = (position.getX(i) + 0.5) * length;
    const out = 0.5 - position.getY(i);
    position.setXYZ(i, ...corner(along, out * reach));
    uv.setXY(i, along / LATTICE_CELL, 1 - out);
  }
  pen.batch.add(pen.group, pen.zone, s.sun, geometry);
  geometry.dispose();
}

function sunlight(b: Build): void {
  const { s } = b;
  const reach = 11;
  const slant = 0.32;
  const width = TERMINAL.x1 - TERMINAL.x0 - 0.4 - reach * slant;
  sunPatch(brush(b, 'hall'), s, (a, d) => [TERMINAL.x0 + 0.2 + a + d * slant, 0.04, TERMINAL.z1 + 0.2 + d], width, reach);
  sunPatch(brush(b, 'lounge'), s, (a, d) => [TERMINAL.x0 + 0.2 + a + d * slant, LOUNGE_FLOOR + 0.04, TERMINAL.z0 - 0.2 - d], width, 8);
  // And up the foot of the hall's side walls.
  for (const x of [TERMINAL.x0 + 0.17, TERMINAL.x1 - 0.17]) sunPatch(brush(b, 'hall'), s, (a, d) => [x, 4.2 - d, TERMINAL.z1 + 0.2 + a + d * 0.6], 9, 4);
}

// ---------- Rails ----------

const straight = (box: Box) => Math.abs(box.rot.x) < 1e-6 && Math.abs(box.rot.y) < 1e-6;

// The balustrades indoors: glass between steel posts under a white handrail. The tilted ones belong to the stair models.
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
    run(s.plain, top - 0.04, 0.09, 0.16, PALETTE.white);
    run(s.plain, bottom + 0.06, 0.12, 0.14, PALETTE.slate);
    panel(brush(b, 'lounge', 'shell'), s.glass, c.x, (bottom + top) / 2, c.z, length, top - bottom - 0.14, alongX ? 0 : Math.PI / 2, { colour: 0xbfe0e8 });
    const posts = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= posts; i++) {
      const u = -length / 2 + 0.04 + ((length - 0.08) * i) / posts;
      block(pen, s.plain, c.x + (alongX ? u : 0), (bottom + top) / 2, c.z + (alongX ? 0 : u), 0.07, top - bottom - 0.04, 0.07, PALETTE.steel);
    }
  }
}

// ---------- Columns and doorways ----------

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
    tube(pen, s.plain, p.x, p.from + height / 2, p.z, PILASTER * 0.7, height, 0xfaf9f5, 16);
    for (const [y, r] of [[p.from + 0.06, PILASTER], [p.to - 0.06, PILASTER]] as const) tube(pen, s.plain, p.x, y, p.z, r, 0.12, PALETTE.steel, 16);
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

export const DOORWAYS = ['hall-baggage', 'hall-passport', 'hall-duty-free', 'passport-baggage', 'passport-duty-free', 'staff-door', 'gate-door'];

// A slim white frame beside and over a doorway, with a dark line round it; nothing inside the opening.
function doorways(b: Build): void {
  const { s } = b;
  for (const o of ARRIVAL_OPENINGS) {
    if (!DOORWAYS.includes(o.id)) continue;
    const pen = brush(b, o.between[0]);
    const head = headOf(o);
    const yaw = o.axis === 'x' ? 0 : Math.PI / 2;
    const put = (along: number, y: number, w: number, h: number, d: number, colour: number) => block(pen, s.plain, o.axis === 'x' ? along : o.at, y, o.axis === 'x' ? o.at : along, w, h, d, colour, yaw);
    for (const [edge, side] of [[o.from, -1], [o.to, 1]] as const) {
      put(edge + side * 0.09, (o.y0 + head) / 2, 0.18, head - o.y0, 0.36, 0xfbfaf6);
      put(edge + side * 0.205, (o.y0 + head) / 2, 0.05, head - o.y0, 0.33, PALETTE.slate);
    }
    put((o.from + o.to) / 2, head + 0.09, o.to - o.from + 0.36, 0.18, 0.36, 0xfbfaf6);
    put((o.from + o.to) / 2, head + 0.205, o.to - o.from + 0.46, 0.05, 0.33, PALETTE.slate);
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
  doorways(b);
  for (const g of glassLattices()) lattice(brush(b, g.zone, 'shell'), s.plain, g.rect, g.holes, LATTICE_DEPTH, { colour: 0xfbfaf6, outer: 1.2 });
  sunlight(b);
}
