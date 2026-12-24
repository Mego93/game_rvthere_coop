import { QUARTER_BLOCKS, QUARTER_BOUNDS, QUARTER_DOOR, QUARTER_KERB, QUARTER_LANDMARKS, quarterHeight, type QuarterBlock } from '@lodgy/shared';
import * as THREE from 'three';
import { Face, archBand, archRise, outline, pane, wallAround, type Opening } from './quarterFacade';
import { BOTH, FAR, NEAR, type QuarterKit } from './quarterKit';
import type { QuarterGlow } from './quarterLight';
import { signUv } from './quarterSigns';
import { foliage } from './quarterStreet';
import { seeded } from './soukDressing';

// Every block of the layout as a building drawn out to its box: fronts, roofs and what stands on them.

export interface Halo {
  x: number;
  y: number;
  z: number;
  size: number;
  colour: number;
}

export interface Planting {
  kind: 'palm' | 'slimPalm' | 'olive' | 'broadleaf' | 'poplar' | 'sage';
  x: number;
  y: number;
  z: number;
  height: number;
  yaw: number;
}

export interface QuarterBuild {
  kit: QuarterKit;
  halos: Halo[];
  plants: Planting[];
  glows: QuarterGlow[];
}

export type Side = 'south' | 'north' | 'east' | 'west';
export const SIDES: readonly Side[] = ['south', 'north', 'east', 'west'];

export function faceOf(kit: QuarterKit, b: QuarterBlock, side: Side): { face: Face; length: number } {
  switch (side) {
    case 'south': return { face: new Face(kit, b.x0, b.z1, [1, 0], [0, 1]), length: b.x1 - b.x0 };
    case 'north': return { face: new Face(kit, b.x1, b.z0, [-1, 0], [0, -1]), length: b.x1 - b.x0 };
    case 'east': return { face: new Face(kit, b.x1, b.z1, [0, -1], [1, 0]), length: b.z1 - b.z0 };
    case 'west': return { face: new Face(kit, b.x0, b.z0, [0, 1], [-1, 0]), length: b.z1 - b.z0 };
  }
}

// A stretch of a face; `from` is the height up to which a neighbour covers it (the ground, where nothing does).
export interface Stretch {
  u0: number;
  u1: number;
  from: number;
  open: boolean;
}

const topOf = (b: QuarterBlock): number => b.floor + b.h;

export function stretches(b: QuarterBlock, side: Side, face: Face, length: number, blocks: readonly QuarterBlock[] = QUARTER_BLOCKS): Stretch[] {
  const beyond = (u: number): number | null => {
    const p = face.at(u, 0, 0.3);
    if (p.x <= QUARTER_BOUNDS.x0 || p.x >= QUARTER_BOUNDS.x1 || p.z <= QUARTER_BOUNDS.z0 || p.z >= QUARTER_BOUNDS.z1) return Infinity;
    const over = blocks.find((o) => o !== b && p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1);
    return over ? topOf(over) : null;
  };
  // Cut where any block begins or ends along the face.
  const cuts = new Set([0, length]);
  const [ax, az] = face.along;
  const start = face.at(0, 0);
  for (const o of blocks) {
    for (const [x, z] of [[o.x0, o.z0], [o.x1, o.z1]] as const) {
      const u = (x - start.x) * ax + (z - start.z) * az;
      if (u > 0.01 && u < length - 0.01) cuts.add(u);
    }
  }
  const marks = [...cuts].sort((p, q) => p - q);
  const out: Stretch[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const [u0, u1] = [marks[i]!, marks[i + 1]!];
    const covered = beyond((u0 + u1) / 2);
    const from = covered ?? -Infinity;
    const last = out[out.length - 1];
    if (last && last.from === from) last.u1 = u1;
    else out.push({ u0, u1, from, open: covered === null });
  }
  return out;
}

const RENDER = [0xd98d62, 0xc96f4e, 0xe0a878, 0xb8624a, 0xe8c99a, 0xd4806a, 0xcf9a62, 0xecd9bc];
const TRIM = 0xf3e3c6;
const SHUTTER = [0x2f6b52, 0x6b3f22, 0x23557a, 0x7a2f2a];
const WARM = [0xffffff, 0xffe2b0, 0xfff1d8, 0xf6cf96];
const IRON = 0x1d1a1c;
const WOOD = 0x6e4426;
const LANTERN = 0xffc46a;

const shade = (hex: number, by: number): number => new THREE.Color(hex).multiplyScalar(by).getHex();

// The ground along a face at u, and the least of it over a stretch.
const groundAt = (face: Face, u: number): number => quarterHeight(face.at(u, 0).z);
const footOf = (face: Face, u0: number, u1: number): number => Math.min(groundAt(face, u0), groundAt(face, u1)) - 0.15;

export function lantern(build: QuarterBuild, face: Face, u: number, y: number, colour = LANTERN): void {
  const { kit } = build;
  face.slab('metal', u - 0.1, u + 0.1, y + 0.24, y + 0.3, 0, 0.09, IRON);
  face.slab('glow', u - 0.08, u + 0.08, y - 0.18, y + 0.24, 0.01, 0.08, colour);
  face.slab('metal', u - 0.1, u + 0.1, y - 0.24, y - 0.18, 0, 0.09, IRON);
  const p = face.at(u, y, 0.09);
  kit.detail(BOTH, () => build.halos.push({ x: p.x, y: p.y, z: p.z, size: 1.1, colour }));
}

// Flowers that climb a wall and hang over its head: flat clumps of leaves laid one over another.
export function bougainvillea(build: QuarterBuild, face: Face, u: number, y0: number, y1: number, width: number, random: () => number, lo = -Infinity, hi = Infinity): void {
  const { kit } = build;
  const flower = random() < 0.72 ? [0xd9207f, 0xe8409a, 0xb01464] : random() < 0.5 ? [0xd93a28, 0xf06030, 0xb02818] : [0x9a2fc0, 0xb85ae0, 0x7a2098];
  const green = [0x2f6b2a, 0x3f7a30, 0x23501f];
  const count = Math.round(width * (y1 - y0) * 3.4);
  for (let i = 0; i < count; i++) {
    const t = random();
    // Thick at the top, a trail at the foot.
    const y = y0 + (y1 - y0) * Math.sqrt(t);
    const cu = Math.min(hi - 0.5, Math.max(lo + 0.5, u + (random() - 0.5) * width * (0.25 + 0.75 * t)));
    const r = 0.2 + random() * 0.24;
    const turn = random() * Math.PI;
    const d = 0.02 + random() * 0.07;
    const [dx, dy] = [Math.cos(turn) * r, Math.sin(turn) * r];
    const tints = random() < 0.25 + 0.6 * t ? flower : green;
    face.shape('leaf', [[cu - dx, y - dy], [cu + dy, y - dx], [cu + dx, y + dy], [cu - dy, y + dx]], d, tints[Math.floor(random() * tints.length)]!, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}

// Stepped merlons, each a low block with a smaller one on it, inside the block's edge.
function merlons(build: QuarterBuild, face: Face, u0: number, u1: number, y: number, tint: number, size: number, thick = 0.3): void {
  const gap = size * 1.9;
  const n = Math.floor((u1 - u0) / gap);
  for (let i = 0; i < n; i++) {
    const u = u0 + ((i + 0.5) * (u1 - u0)) / n;
    build.kit.detail(NEAR, () => {
      face.slab('render', u - size / 2, u + size / 2, y, y + size * 0.55, -thick, 0, tint);
      face.slab('render', u - size / 4, u + size / 4, y + size * 0.55, y + size, -thick * 0.8, -0.02, tint);
    });
    // From afar a tooth of the outline is enough.
    build.kit.detail(FAR, () => face.panel('render', u - size / 2, u + size / 2, y, y + size * 0.75, 0, tint));
  }
}

function hotelBay(build: QuarterBuild, face: Face, u0: number, u1: number, y0: number, y1: number, style: number, tint: number, shutter: number, random: () => number): void {
  const u = (u0 + u1) / 2;
  const lit = random() < 0.68;
  const room = lit ? Math.floor(random() * 6) : 6 + Math.floor(random() * 2);
  const warm = lit ? WARM[Math.floor(random() * WARM.length)]! : 0x8fa4c8;
  if (style === 1) {
    // A loggia: a deep arch with columns, a lit door at the back and a lattice rail.
    const o: Opening = { u, w: (u1 - u0) * 0.72, sill: y0 + 0.25, spring: y1 - 1.25, style: 'round' };
    wallAround(face, 'render', tint, u0, u1, y0, y1, o, 0.55, shade(tint, 0.75));
    pane(face, o, -0.55, room, warm);
    archBand(face, 'render', o, 0.14, 0.04, TRIM);
    for (let k = -3; k <= 3; k++) face.slab('metal', u + (k * o.w) / 7.2 - 0.025, u + (k * o.w) / 7.2 + 0.025, o.sill, o.sill + 0.95, -0.07, -0.02, IRON);
    face.slab('wood', o.u - o.w / 2, o.u + o.w / 2, o.sill + 0.95, o.sill + 1.05, -0.09, 0.03, WOOD);
    return;
  }
  const o: Opening = { u, w: 1.15, sill: y0 + (style === 2 ? 0.35 : 0.85), spring: y1 - 1.05, style: style === 2 ? 'horseshoe' : style === 3 ? 'flat' : 'pointed' };
  wallAround(face, 'render', tint, u0, u1, y0, y1, o, 0.24, shade(TRIM, 0.8));
  pane(face, o, -0.24, room, warm);
  archBand(face, 'render', o, 0.16, 0.05, TRIM);
  face.slab('stone', u - o.w / 2 - 0.22, u + o.w / 2 + 0.22, o.sill - 0.14, o.sill, 0, 0.09, TRIM);
  if (style === 0 || (style === 3 && random() < 0.6)) {
    // Shutters folded back against the wall, slat by slat.
    for (const side of [-1, 1]) {
      const a = u + side * (o.w / 2 + 0.19);
      const b = u + side * (o.w / 2 + 0.62);
      const [left, right] = [Math.min(a, b), Math.max(a, b)];
      face.slab('wood', left, right, o.sill, o.spring + 0.25, 0, 0.04, shutter);
      for (let y = o.sill + 0.14; y < o.spring + 0.15; y += 0.17) face.slab('wood', left + 0.05, right - 0.05, y, y + 0.07, 0.04, 0.07, shade(shutter, 1.35));
    }
  } else if (style === 2) {
    for (let k = -2; k <= 2; k++) face.slab('metal', u + k * 0.24 - 0.02, u + k * 0.24 + 0.02, o.sill, o.sill + 0.9, 0.04, 0.08, IRON);
    face.slab('metal', u - 0.62, u + 0.62, o.sill + 0.9, o.sill + 0.97, 0.02, 0.09, IRON);
  }
  // Now and then a window box or a climbing flower.
  if (random() < 0.14) bougainvillea(build, face, u + (random() - 0.5), o.sill - 0.5, o.sill + 0.35, 1.3, random, u - 1.2, u + 1.2);
}

const GROUND_FLOOR = 4.3;
export const BALCONY_DEPTH = 0.75;
const CLOTHS = [0xe8e4da, 0x2f6ca0, 0xc8382f, 0xe8b030, 0x3f8a5a, 0xd87aa8];

// A slab on two corbels with an iron rail, and what people keep on one. It hangs far above head height.
function balcony(build: QuarterBuild, block: QuarterBlock, face: Face, u: number, width: number, y: number, random: () => number): void {
  const { kit } = build;
  const [a, b] = [u - width / 2, u + width / 2];
  const d = BALCONY_DEPTH;
  kit.tagged('over', block.id, () => {
    face.slab('stone', a, b, y - 0.14, y, 0, d, TRIM);
    for (const side of [a + 0.18, b - 0.3]) {
      face.slab('stone', side, side + 0.12, y - 0.34, y - 0.14, 0, d * 0.55, shade(TRIM, 0.8));
      face.slab('stone', side, side + 0.12, y - 0.55, y - 0.34, 0, d * 0.25, shade(TRIM, 0.7));
    }
    const posts = Math.round(width / 0.28);
    for (let i = 0; i <= posts; i++) {
      const x = a + 0.02 + (i * (width - 0.07)) / posts;
      face.panel('metal', x, x + 0.035, y, y + 0.95, d - 0.02, IRON);
    }
    face.slab('wood', a, b, y + 0.95, y + 1.02, d - 0.07, d, WOOD);
    for (const x of [a, b - 0.04]) face.slab('metal', x, x + 0.04, y + 0.5, y + 0.98, 0, d - 0.04, IRON);
    const what = random();
    if (what < 0.3) {
      // Washing over the rail.
      for (let x = a + 0.15; x < b - 0.5; x += 0.55) {
        if (random() < 0.3) continue;
        face.panel('wood', x, x + 0.42, y + 0.25 + random() * 0.25, y + 0.99, d + 0.015, CLOTHS[Math.floor(random() * CLOTHS.length)]!);
      }
    } else if (what < 0.75) {
      for (const x of [a + 0.3, b - 0.3]) {
        face.slab('tile', x - 0.16, x + 0.16, y, y + 0.32, d - 0.4, d - 0.12, 0xc86a4a);
        for (let i = 0; i < 6; i++) {
          const [cx, cy] = [x + (random() - 0.5) * 0.3, y + 0.35 + random() * 0.5];
          face.shape('leaf', [[cx - 0.2, cy], [cx, cy - 0.2], [cx + 0.2, cy], [cx, cy + 0.2]], d - 0.3 + random() * 0.2, [0x3f7a30, 0xd9207f, 0x2f6b2a][i % 3]!, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
      }
    }
  });
}

function airConditioner(face: Face, u: number, y: number): void {
  face.slab('metal', u - 0.4, u + 0.4, y, y + 0.55, 0, 0.09, 0xc9c6bc);
  for (let k = 0; k < 4; k++) face.panel('metal', u - 0.34, u + 0.14, y + 0.08 + k * 0.11, y + 0.13 + k * 0.11, 0.095, 0x4a4844);
}

function hotelStretch(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number, seed: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  // One long wall reads as several houses, each its own colour and its own windows.
  const houses = Math.max(1, Math.round((u1 - u0) / 13));
  const random = seeded(seed);
  for (let h = 0; h < houses; h++) {
    const a = u0 + ((u1 - u0) * h) / houses;
    const b = u0 + ((u1 - u0) * (h + 1)) / houses;
    const tint = RENDER[(seed + h * 3) % RENDER.length]!;
    const shutter = SHUTTER[Math.floor(random() * SHUTTER.length)]!;
    const upper = Math.floor(random() * 4);
    const ground = block.floor + GROUND_FLOOR;
    const floors = Math.max(1, Math.round((top - 0.9 - ground) / 3.1));
    const storey = (top - 0.9 - ground) / floors;
    const bays = Math.max(1, Math.floor((b - a) / 3.3));
    const bay = (b - a) / bays;
    kit.detail(FAR, () => {
      face.panel('render', a, b, foot, top, 0, tint);
      face.panel('stone', a, b, ground - 0.14, ground + 0.12, 0.03, TRIM);
      face.panel('stone', a, b, top - 0.3, top, 0.03, TRIM);
      for (let f = 0; f < floors; f++) {
        const y = ground + f * storey;
        if (f > 0) face.panel('stone', a, b, y - 0.08, y + 0.08, 0.03, shade(tint, 1.25));
        for (let i = 0; i < bays; i++) {
          const u = a + (i + 0.5) * bay;
          // A frame round each window, lit or dark.
          face.panel('render', u - 0.82, u + 0.82, y + 0.45, y + storey - 0.25, 0.02, TRIM);
          const lit = (i * 7 + f * 3 + seed) % 5 !== 0;
          face.panel('window', u - 0.62, u + 0.62, y + 0.6, y + storey - 0.38, 0.045, lit ? WARM[i % WARM.length]! : 0x8fa4c8, lit ? [[0.05, 0.55], [0.2, 0.55], [0.2, 0.95], [0.05, 0.95]] : [[0.55, 0.05], [0.7, 0.05], [0.7, 0.45], [0.55, 0.45]]);
          if ((i + f + seed) % 3 === 0) face.panel('metal', u - 0.95, u + 0.95, y + 0.3, y + 0.55, 0.06, IRON);
        }
      }
      for (let i = 0; i < bays; i++) face.panel('window', a + (i + 0.5) * bay - 1, a + (i + 0.5) * bay + 1, block.floor, block.floor + 2.9, 0.04, 0xffc57a, [[0.3, 0.6], [0.45, 0.6], [0.45, 0.9], [0.3, 0.9]]);
    });
    kit.detail(NEAR, () => {
      // The plinth takes up the slope of the pavement.
      face.panel('render', a, b, foot, block.floor, 0, tint);
      for (let i = 0; i < bays; i++) {
        const left = a + i * bay;
        const u = left + bay / 2;
        const door = i === Math.floor(bays / 2) && bays > 1;
        const o: Opening = { u, w: door ? 2 : Math.min(2.5, bay - 0.8), sill: block.floor + (door ? 0 : 0.6), spring: block.floor + 2.35, style: door ? 'horseshoe' : 'pointed' };
        wallAround(face, 'render', tint, left, left + bay, block.floor, ground, o, 0.09, shade(TRIM, 0.7));
        if (door) {
          face.shape('wood', [[u - 1, block.floor], [u, block.floor], [u, o.spring + archRise(2, 'horseshoe') - 0.06], [u - 1, o.spring]], -0.09, WOOD);
          face.shape('wood', [[u, block.floor], [u + 1, block.floor], [u + 1, o.spring], [u, o.spring + archRise(2, 'horseshoe') - 0.06]], -0.09, shade(WOOD, 0.85));
          pane(face, { u, w: 1.3, sill: o.spring, spring: o.spring + 0.05, style: 'round' }, -0.08, 1, 0xffd08a);
          for (let y = block.floor + 0.35; y < o.spring; y += 0.45) for (const du of [-0.75, -0.25, 0.25, 0.75]) face.slab('metal', u + du - 0.035, u + du + 0.035, y, y + 0.07, -0.09, -0.04, 0xc9a04a);
          // A striped awning over the door, flat to the wall.
          for (let s = -6; s < 6; s++) face.slab('wood', u + s * 0.24, u + (s + 1) * 0.24, ground - 0.55, ground - 0.2, 0, 0.09, s % 2 ? 0xa3242c : TRIM);
        } else {
          pane(face, o, -0.09, Math.floor(random() * 6), WARM[Math.floor(random() * WARM.length)]!);
          for (let k = -2; k <= 2; k++) face.slab('metal', u + (k * o.w) / 5 - 0.02, u + (k * o.w) / 5 + 0.02, o.sill, o.spring + 0.2, -0.05, -0.01, IRON);
        }
        archBand(face, 'tile', o, 0.24, 0.05, 0xffffff);
        lantern(build, face, left + 0.22, block.floor + 2.5);
      }
      face.slab('stone', a, b, foot, block.floor + 0.45, 0, 0.07, shade(tint, 0.62));
      face.slab('stone', a, b, ground - 0.14, ground + 0.12, 0, 0.09, TRIM);
      for (let f = 0; f < floors; f++) {
        const y0 = ground + f * storey;
        if (f > 0) face.slab('stone', a, b, y0 - 0.1, y0 + 0.08, 0, 0.09, shade(tint, 1.25));
        for (let i = 0; i < bays; i++) {
          const kind = f === 0 && upper === 2 ? 1 : f === floors - 1 && upper === 0 ? 1 : upper;
          hotelBay(build, face, a + i * bay, a + (i + 1) * bay, y0, y0 + storey, kind, tint, shutter, random);
          const u = a + (i + 0.5) * bay;
          if (kind !== 1 && (i + f + h) % 2 === 0 && bay > 2.4) balcony(build, block, face, u, Math.min(2.3, bay - 0.5), y0 + 0.25, random);
          else if (random() < 0.3) airConditioner(face, u + (random() - 0.5) * 0.6, y0 + 0.2);
          // A carved head over the upper windows.
          if (kind !== 1) {
            face.slab('stone', u - 0.82, u + 0.82, y0 + storey - 0.22, y0 + storey - 0.1, 0, 0.09, TRIM);
            face.slab('tile', u - 0.18, u + 0.18, y0 + storey - 0.55, y0 + storey - 0.22, 0, 0.07, 0xffffff);
          }
        }
      }
      face.panel('render', a, b, top - 0.9, top, 0, tint);
      face.slab('tile', a, b, top - 0.72, top - 0.42, 0, 0.03, 0xffffff);
      face.slab('stone', a, b, top - 0.14, top, 0, 0.09, TRIM);
      // A pilaster between houses.
      face.slab('render', a, a + 0.28, foot, top, 0, 0.08, shade(tint, 1.12));
    });
    kit.tagged('closed', block.id, () => merlons(build, face, a, b, top, shade(tint, 1.08), 0.55));
  }
  // The name over the door of the hotel the map knows by it.
  for (const mark of QUARTER_LANDMARKS) {
    if (mark.kind !== 'hotel') continue;
    const start = face.at(0, 0);
    const u = (mark.x - start.x) * face.along[0] + (mark.z - start.z) * face.along[1];
    const off = (mark.x - start.x) * face.out[0] + (mark.z - start.z) * face.out[1];
    if (u < u0 + 4 || u > u1 - 4 || Math.abs(off) > 20 || !nearestFace(block, mark, face)) continue;
    face.panel('sign', u - 3.6, u + 3.6, block.floor + 4.35, block.floor + 7.95, 0.095, 0xffffff, signUv(mark.id));
    for (const du of [-3.8, 3.8]) lantern(build, face, u + du, block.floor + 6.2);
  }
}

// Each hotel's sign hangs on the one face nearest the place the map gives it.
const signFaces = new Map<string, { block: string; side: string; off: number }>();
function claimSigns(kit: QuarterKit, blocks: readonly QuarterBlock[]): void {
  signFaces.clear();
  for (const mark of QUARTER_LANDMARKS) {
    if (mark.kind !== 'hotel') continue;
    for (const b of blocks) {
      if (b.kind !== 'hotel') continue;
      for (const side of SIDES) {
        const { face, length } = faceOf(kit, b, side);
        for (const s of stretches(b, side, face, length, blocks)) {
          if (!s.open || s.u1 - s.u0 < 9) continue;
          const u = THREE.MathUtils.clamp((mark.x - face.at(0, 0).x) * face.along[0] + (mark.z - face.at(0, 0).z) * face.along[1], s.u0 + 4.5, s.u1 - 4.5);
          const p = face.at(u, 0);
          const off = Math.hypot(p.x - mark.x, p.z - mark.z);
          if (off < (signFaces.get(mark.id)?.off ?? Infinity)) signFaces.set(mark.id, { block: b.id, side: face.out.join(), off });
        }
      }
    }
  }
}
const nearestFace = (block: QuarterBlock, mark: { id: string }, face: Face): boolean => signFaces.get(mark.id)?.block === block.id && signFaces.get(mark.id)?.side === face.out.join();

// A house's side above its lower neighbour: small windows, a string course, drain pipes and a coping.
function partyWall(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number, from: number, seed: number): void {
  const { kit } = build;
  const top = topOf(block);
  const random = seeded(seed + 97);
  const tint = RENDER[(seed >> 1) % RENDER.length]!;
  face.panel('render', u0, u1, from - 0.05, top, 0, tint);
  if (block.kind !== 'hotel' && block.kind !== 'casino' && block.kind !== 'restaurant') return;
  face.slab('stone', u0, u1, top - 0.14, top, 0, 0.09, TRIM);
  for (let y = top - 2.9; y > from + 0.3; y -= 3.1) {
    kit.detail(NEAR, () => face.slab('stone', u0, u1, y - 0.35, y - 0.22, 0, 0.06, shade(tint, 1.2)));
    for (let u = u0 + 1.6; u < u1 - 1.2; u += 3.4) {
      if (random() < 0.12) continue;
      const o: Opening = { u, w: 1, sill: y, spring: y + 1.15, style: 'pointed' };
      const room = random() < 0.55 ? Math.floor(random() * 6) : 6 + Math.floor(random() * 2);
      const warm = room < 6 ? WARM[room % WARM.length]! : 0x8fa4c8;
      kit.detail(FAR, () => face.panel('window', u - 0.5, u + 0.5, y, y + 1.6, 0.03, warm, room < 6 ? [[0.05, 0.55], [0.2, 0.55], [0.2, 0.95], [0.05, 0.95]] : [[0.55, 0.05], [0.7, 0.05], [0.7, 0.45], [0.55, 0.45]]));
      kit.detail(NEAR, () => {
        pane(face, o, 0.03, room, warm);
        archBand(face, 'render', o, 0.14, 0.05, TRIM);
        face.slab('stone', u - 0.68, u + 0.68, y - 0.1, y, 0, 0.09, TRIM);
        const what = random();
        if (what < 0.28 && y - 0.6 > from) balcony(build, block, face, u, 1.9, y - 0.05, random);
        else if (what < 0.6) {
          for (const side of [-1, 1]) face.slab('wood', u + side * 0.92 - 0.2, u + side * 0.92 + 0.2, y, y + 1.3, 0, 0.05, SHUTTER[seed % SHUTTER.length]!);
        } else if (what < 0.75 && u + 1.85 < u1) airConditioner(face, u + 1.4, y + 0.1);
      });
    }
  }
  kit.detail(NEAR, () => {
    for (let u = u0 + 3.2; u < u1 - 1; u += 10.2) face.slab('metal', u - 0.05, u + 0.05, from, top - 0.14, 0, 0.08, 0x4a3a34);
  });
}

const HEDGE = [0x56964a, 0x6aa850, 0x3f7a3a, 0x86b05a];

// The planting that stands over a garden wall: clumps of leaves of uneven height, inside the block's edge.
function hedge(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number, random: () => number): void {
  const { kit } = build;
  const top = topOf(block);
  kit.tagged('closed', block.id, () => {
    for (const [level, step, cards] of [[NEAR, 0.72, 9], [FAR, 2.2, 3]] as const) {
      kit.detail(level, () => {
        for (let u = u0 + 0.7; u <= u1 - 0.7; u += step * (0.8 + random() * 0.4)) {
          const tall = random() < 0.2 ? 1.7 : 1;
          const r = 0.46 + random() * 0.2 + (level === FAR ? 0.14 : 0);
          const ry = (0.34 + random() * 0.3) * tall;
          // A card reaches this far from the middle of its clump.
          const reach = r * 1.45;
          if (u1 - u0 < reach * 2) continue;
          const p = face.at(Math.min(u1 - reach, Math.max(u0 + reach, u)), 0, -reach);
          foliage(kit, p.x, top + ry * 0.7, p.z, r, ry, cards, HEDGE, random);
        }
      });
    }
  });
}

// Low bushes over the garden behind a wall, as far in as the street can see them.
function shrubs(build: QuarterBuild, block: QuarterBlock, random: () => number): void {
  const { x0, x1, z0, z1 } = block;
  const top = topOf(block);
  const REACH = 7;
  const RIM = 1.8;
  for (let gx = x0 + RIM; gx <= x1 - RIM; gx += 3.6) {
    for (let gz = z0 + RIM; gz <= z1 - RIM; gz += 3.6) {
      const x = Math.min(x1 - RIM, gx + random() * 1.4);
      const z = Math.min(z1 - RIM, gz + random() * 1.4);
      if (Math.min(x - x0, x1 - x, z - z0, z1 - z) > REACH) continue;
      const r = 0.7 + random() * 0.35;
      const ry = 0.3 + random() * 0.45;
      build.kit.detail(NEAR, () => foliage(build.kit, x, top - 0.2 + ry * 0.4, z, r, ry, 5, HEDGE, random));
      build.kit.detail(FAR, () => foliage(build.kit, x, top - 0.2 + ry * 0.4, z, r + 0.15, ry, 1, HEDGE, random));
    }
  }
}

// A garden wall, plastered and coped, with blind arches, lamps, doors and flowers.
function wallStretch(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number, seed: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const random = seeded(seed + 17);
  const tint = [0xc9764f, 0xd99a6c, 0xb8674a, 0xe2b98c][seed % 4]!;
  const bays = Math.max(1, Math.round((u1 - u0) / 4.6));
  const bay = (u1 - u0) / bays;
  kit.detail(FAR, () => face.panel('render', u0, u1, foot, top, 0, tint));
  kit.detail(NEAR, () => {
    face.panel('render', u0, u1, foot, block.floor, 0, tint);
    for (let i = 0; i < bays; i++) {
      const a = u0 + i * bay;
      const u = a + bay / 2;
      const door = (i + seed) % 7 === 3 && bay > 3;
      const o: Opening = { u, w: door ? 1.8 : Math.min(1.9, Math.max(0.8, bay - 1.7)), sill: block.floor + (door ? 0 : 0.75), spring: block.floor + (door ? 1.6 : 1.95), style: door ? 'horseshoe' : 'pointed' };
      wallAround(face, 'render', tint, a, a + bay, block.floor, top - 0.3, o, 0.09, shade(tint, 0.8));
      if (door) {
        face.shape('wood', [[u - 0.9, block.floor], [u + 0.9, block.floor], [u + 0.9, o.spring], [u, o.spring + 1.05], [u - 0.9, o.spring]], -0.09, [0x2d5f7a, 0x6e4426, 0x2f6b52][i % 3]!);
        face.slab('metal', u - 0.02, u + 0.02, block.floor, o.spring + 0.9, -0.09, -0.06, IRON);
        archBand(face, 'tile', o, 0.22, 0.05, 0xffffff);
        lantern(build, face, u - 1.3, block.floor + 2.3);
      } else {
        face.shape((i + seed) % 3 === 0 ? 'tile' : 'render', outline(o, 6), -0.09, (i + seed) % 3 === 0 ? 0xffffff : shade(tint, 0.86));
        archBand(face, 'render', o, 0.12, 0.04, shade(tint, 1.18));
      }
      if (random() < 0.45) bougainvillea(build, face, a + random() * bay * 0.6 + bay * 0.2, block.floor + 0.8 + random() * 1.4, top - 0.62, 1.6 + random() * 2, random, u0, u1);
      face.slab('render', Math.max(u0, a - 0.2), a + 0.2, foot, top, 0, 0.08, shade(tint, 1.08));
      if (i % 2 === 0) lantern(build, face, a, top - 0.85);
    }
    face.panel('render', u0, u1, top - 0.3, top, 0, tint);
    face.slab('tile', u0, u1, top - 0.18, top, 0, 0.09, 0x9fc6b0);
    face.slab('stone', u0, u1, foot, block.floor + 0.35, 0, 0.06, shade(tint, 0.6));
  });
  hedge(build, block, face, u0, u1, seeded(seed + 61));
}

// The old red walls of the city: rammed earth, its putlog holes, buttresses and merlons.
function rampartStretch(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number, seed: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const random = seeded(seed + 41);
  const step = 2.6;
  const columns = Math.max(1, Math.ceil((u1 - u0) / step));
  const rows = 4;
  const tones = [0xb4533a, 0xa94b34, 0xbd5e40, 0xaf5238, 0x9e452f];
  kit.detail(FAR, () => face.panel('render', u0, u1, foot, top, 0, 0xb05039));
  kit.detail(NEAR, () => {
    // The face is never quite flat: each corner of the grid stands a few centimetres out.
    const depth = Array.from({ length: (columns + 1) * (rows + 1) }, () => -random() * 0.085);
    // Damp and dust at the foot, sun-bleached patches above: the colour runs from corner to corner.
    const shades = depth.map((_, k) => shade(tones[Math.floor(random() * tones.length)]!, k <= columns ? 0.74 : 0.94 + random() * 0.14));
    for (let j = 0; j < rows; j++) {
      const y0 = foot + ((top - foot) * j) / rows;
      const y1 = foot + ((top - foot) * (j + 1)) / rows;
      for (let i = 0; i < columns; i++) {
        const a = u0 + ((u1 - u0) * i) / columns;
        const b = u0 + ((u1 - u0) * (i + 1)) / columns;
        const d = (ci: number, cj: number) => depth[cj * (columns + 1) + ci]!;
        const c = (ci: number, cj: number) => shades[cj * (columns + 1) + ci]!;
        kit.polygon('render', [face.at(a, y0, d(i, j)), face.at(b, y0, d(i + 1, j)), face.at(b, y1, d(i + 1, j + 1))], [c(i, j), c(i + 1, j), c(i + 1, j + 1)]);
        kit.polygon('render', [face.at(a, y0, d(i, j)), face.at(b, y1, d(i + 1, j + 1)), face.at(a, y1, d(i, j + 1))], [c(i, j), c(i + 1, j + 1), c(i, j + 1)]);
      }
    }
    for (let y = block.floor + 1.5; y < top - 0.8; y += 1.7) {
      for (let u = u0 + 0.9; u < u1 - 0.5; u += 2.1) if (random() < 0.8) face.panel('wood', u, u + 0.16, y, y + 0.16, 0.012, 0x2a120c);
    }
    for (let u = u0 + 9; u < u1 - 2; u += 18) {
      face.slab('render', u - 1.7, u + 1.7, foot, top, 0, 0.09, 0xb85a3e);
      face.slab('glow', u - 0.12, u + 0.12, top - 2.4, top - 1.6, 0.08, 0.095, 0xffa648);
      kit.detail(BOTH, () => {
        const p = face.at(u, block.floor + 0.3, 1);
        build.glows.push({ x: p.x, z: p.z, radius: 9, colour: [1, 0.5, 0.2], strength: 1.3 });
      });
      face.slab('stone', u - 0.2, u + 0.2, foot, block.floor + 0.3, 0.02, 0.095, 0x8a6a52);
    }
    face.slab('render', u0, u1, top - 0.5, top - 0.3, 0, 0.09, 0x8f3d29);
  });
  kit.tagged('closed', block.id, () => {
    merlons(build, face, u0, u1, top, 0xb4553b, 1, 0.7);
    for (let u = u0 + 9; u < u1 - 2; u += 36) {
      face.slab('render', u - 2, u + 2, top, top + 2.2, -3.5, 0, 0xb4553b);
      for (let k = -1; k <= 1; k++) face.slab('render', u + k * 1.4 - 0.45, u + k * 1.4 + 0.45, top + 2.2, top + 2.9, -0.4, 0, 0xb4553b);
      face.slab('glow', u - 0.3, u + 0.3, top + 0.7, top + 1.5, 0, 0.02, 0xffb14e);
    }
  });
}

// A closed gate of studded doors in a tall arch.
function gateStretch(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const u = (u0 + u1) / 2;
  if (u1 - u0 < 6.5) {
    face.panel('render', u0, u1, foot, top, 0, 0xc9764f);
    lantern(build, face, u, block.floor + 2.6);
    face.slab('tile', u0, u1, top - 0.2, top, 0, 0.09, 0x9fc6b0);
  } else {
    const o: Opening = { u, w: Math.min(7, u1 - u0 - 2), sill: block.floor, spring: top - 2.4, style: 'round' };
    const w = Math.min(o.w, 3.4);
    const narrow: Opening = { ...o, w, spring: top - 2.4 };
    wallAround(face, 'render', 0xc9764f, u0, u1, block.floor, top, narrow, 0.09, 0x9a5538);
    face.panel('render', u0, u1, foot, block.floor, 0, 0xc9764f);
    const head = narrow.spring + archRise(w, 'round');
    face.shape('wood', [[u - w / 2, block.floor], [u + w / 2, block.floor], [u + w / 2, narrow.spring], [u, head], [u - w / 2, narrow.spring]], -0.09, 0x4d2b1a);
    for (let k = -4; k <= 4; k++) face.slab('wood', u + (k * w) / 9 - 0.03, u + (k * w) / 9 + 0.03, block.floor, narrow.spring, -0.09, -0.05, 0x6e4426);
    for (let y = block.floor + 0.4; y < narrow.spring; y += 0.5) for (let k = -4; k <= 3; k++) face.slab('metal', u + ((k + 0.5) * w) / 9 - 0.04, u + ((k + 0.5) * w) / 9 + 0.04, y, y + 0.08, -0.05, -0.02, 0xcfa64e);
    face.slab('metal', u - 0.04, u + 0.04, block.floor, head - 0.1, -0.09, -0.02, IRON);
    archBand(face, 'tile', narrow, 0.45, 0.05, 0xffffff);
    for (const du of [-w / 2 - 1, w / 2 + 1]) lantern(build, face, u + du, block.floor + 2.4);
    face.slab('tile', u0, u1, top - 0.2, top, 0, 0.09, 0x9fc6b0);
  }
  kit.tagged('closed', block.id, () => merlons(build, face, u0, u1, top, 0xc9764f, 0.5));
}

// Hoarding round a building site, with its warning lamps; the frame of what is being built rises behind.
function siteStretch(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const n = Math.max(1, Math.round((u1 - u0) / 2.2));
  for (let i = 0; i < n; i++) {
    const a = u0 + ((u1 - u0) * i) / n;
    const b = u0 + ((u1 - u0) * (i + 1)) / n;
    face.panel('wood', a, b, foot, top, -0.06, [0x2f6c8f, 0x9a7a52, 0x8a6a44, 0x2f6c8f][i % 4]!);
    face.slab('wood', a, a + 0.14, foot, top, -0.06, 0.02, 0x5a4028);
    for (let s = 0; s < 5; s++) face.slab('wood', a + ((b - a) * s) / 5, a + ((b - a) * (s + 0.5)) / 5, block.floor + 1, block.floor + 1.4, -0.06, -0.01, 0xf2b51f);
    if (i % 2 === 0) {
      face.slab('glow', a + 0.02, a + 0.22, block.floor + 2.6, block.floor + 2.8, 0, 0.08, 0xff8c1a);
      const p = face.at(a + 0.12, block.floor + 2.7, 0.1);
      build.halos.push({ x: p.x, y: p.y, z: p.z, size: 0.9, colour: 0xff7a10 });
    }
  }
  face.slab('metal', u0, u1, top - 0.1, top, -0.06, 0.04, 0x55504a);
}

function casinoFront(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const u = (u0 + u1) / 2;
  const wall = 0x5e1420;
  face.panel('render', u0, u1, foot, block.floor, 0, wall);
  const bays = 5;
  const bay = (u1 - u0) / bays;
  for (let i = 0; i < bays; i++) {
    const a = u0 + i * bay;
    const c = a + bay / 2;
    const o: Opening = { u: c, w: bay - 1.4, sill: block.floor + (i === 2 ? 0 : 0.5), spring: block.floor + 3, style: i === 2 ? 'horseshoe' : 'pointed' };
    wallAround(face, 'render', wall, a, a + bay, block.floor, top - 3.3, o, 0.09, 0xd8b25a);
    pane(face, o, -0.09, i % 2 ? 0 : 1, i === 2 ? 0xfff0c8 : [0xff8a7a, 0x8affc0][i % 2]!);
    for (let k = -2; k <= 2; k++) face.slab('metal', c + (k * o.w) / 5 - 0.025, c + (k * o.w) / 5 + 0.025, o.sill, o.spring + 0.6, -0.06, -0.01, 0xd8b25a);
    archBand(face, 'tile', o, 0.35, 0.05, 0xffffff);
    face.slab('stone', Math.max(u0, a - 0.3), a + 0.3, foot, top - 3.3, 0, 0.09, 0xf0d9a8);
    for (let y = block.floor + 0.6; y < top - 3.5; y += 0.5) face.slab('glow', a - 0.06, a + 0.06, y, y + 0.14, 0.085, 0.1, i % 2 ? 0x4cffa0 : 0xff4a5c);
  }
  face.panel('render', u0, u1, top - 3.3, top, 0, wall);
  // The lit name, framed with bulbs.
  const [left, right, low, high] = [u - 9, u + 9, top - 3.05, top - 0.55];
  face.panel('sign', left, right, low, high, 0.06, 0xffffff, signUv('casino'));
  for (let x = left; x <= right + 0.01; x += 0.45) for (const y of [low - 0.12, high + 0.12]) face.slab('glow', x - 0.06, x + 0.06, y - 0.06, y + 0.06, 0.02, 0.09, Math.round(x / 0.45) % 2 ? 0xffe27a : 0xff5a48);
  // A glass of mint tea in light on each side of the name.
  for (const side of [-1, 1]) {
    const c = u + side * Math.min((u1 - u0) / 2 - 1.3, 11);
    const y = top - 2.9;
    face.shape('glow', [[c - 0.45, y], [c + 0.45, y], [c + 0.65, y + 1.5], [c - 0.65, y + 1.5]], 0.04, 0xc8862a);
    face.shape('glow', [[c - 0.6, y + 1.15], [c + 0.6, y + 1.15], [c + 0.65, y + 1.5], [c - 0.65, y + 1.5]], 0.06, 0x7ce8b0);
    for (const [lu, ly, turn] of [[-0.25, 1.75, 0.6], [0.25, 1.85, -0.5], [0, 2.1, 0]] as const) {
      const [s, k] = [Math.sin(turn), Math.cos(turn)];
      face.shape('glow', [[c + lu - 0.2 * k, y + ly - 0.2 * s], [c + lu + 0.1 * s, y + ly - 0.1 * k], [c + lu + 0.2 * k, y + ly + 0.2 * s], [c + lu - 0.1 * s, y + ly + 0.1 * k]], 0.07, 0x2fd060);
    }
  }
  for (let x = u0 + 0.5; x < u1; x += 1.1) {
    face.slab('glow', x - 0.05, x + 0.05, top - 0.22, top - 0.1, 0.03, 0.095, 0xffd27a);
    const p = face.at(x, top - 0.16, 0.12);
    build.halos.push({ x: p.x, y: p.y, z: p.z, size: 0.55, colour: 0xffc050 });
  }
  face.slab('stone', u0, u1, top - 0.1, top, 0, 0.09, 0xf0d9a8);
  kit.tagged('closed', block.id, () => merlons(build, face, u0, u1, top, 0xf0d9a8, 0.6));
}

// The door of the restaurant and the courtyard seen through it, lit blue and red.
export const COURTYARD = { width: 5, height: 4.6, depth: 10 };

function restaurantFront(build: QuarterBuild, block: QuarterBlock, face: Face, u0: number, u1: number): void {
  const { kit } = build;
  const top = topOf(block);
  const foot = footOf(face, u0, u1);
  const u = QUARTER_DOOR.x - face.at(0, 0).x;
  const floor = QUARTER_DOOR.y;
  const wall = 0x2c2038;
  const door: Opening = { u, w: COURTYARD.width, sill: floor, spring: floor + 1.6, style: 'round' };
  const reach = COURTYARD.width / 2 + 0.7;
  face.panel('render', u0, u1, foot, floor, 0, wall);
  wallAround(face, 'render', wall, u - reach, u + reach, floor, top, door, 0.5, 0x6a3a50);
  archBand(face, 'tile', door, 0.4, 0.06, 0xffffff);
  for (const [a, b, tint, glow] of [[u0, u - reach, 0x6a8cff, 'b'], [u + reach, u1, 0xff5a5a, 'r']] as const) {
    const bays = Math.max(1, Math.round((b - a) / 3));
    for (let i = 0; i < bays; i++) {
      const l = a + ((b - a) * i) / bays;
      const r = a + ((b - a) * (i + 1)) / bays;
      const o: Opening = { u: (l + r) / 2, w: Math.min(1.6, r - l - 0.7), sill: floor + 0.9, spring: floor + 2.6, style: 'horseshoe' };
      wallAround(face, 'render', wall, l, r, floor, top, o, 0.09, 0xd8b25a);
      pane(face, o, -0.09, 1, tint);
      archBand(face, 'tile', o, 0.22, 0.05, 0xffffff);
      lantern(build, face, l + 0.15, floor + 3.6, glow === 'b' ? 0x5a86ff : 0xff5040);
    }
  }
  face.panel('sign', u - 2.9, u + 2.9, top - 1.55, top - 0.1, 0.095, 0xffffff, signUv('restaurant'));
  face.slab('tile', u0, u1, top - 0.14, top, 0, 0.09, 0x8aa8e8);
  for (const side of [-1, 1]) lantern(build, face, u + side * (reach + 0.05), floor + 2.3);
  // The maitre's rope across the door, and its brass posts.
  for (let i = 0; i <= 2; i++) {
    const x = u - COURTYARD.width / 2 + 0.15 + (i * (COURTYARD.width - 0.3)) / 2;
    face.slab('metal', x - 0.05, x + 0.05, floor, floor + 1.05, -0.02, 0.08, 0xd8b25a);
    if (i < 2) face.slab('wood', x + 0.05, x + (COURTYARD.width - 0.3) / 2 - 0.05, floor + 0.86, floor + 0.94, 0, 0.06, 0xa3142c);
  }
  courtyard(build, block, face, u, floor);
  kit.tagged('closed', block.id, () => merlons(build, face, u0, u1, top, 0x4a3458, 0.55));
}

function courtyard(build: QuarterBuild, block: QuarterBlock, face: Face, u: number, floor: number): void {
  const { kit } = build;
  const half = COURTYARD.width / 2;
  const back = -COURTYARD.depth;
  const high = floor + COURTYARD.height + 0.4;
  kit.tagged('closed', block.id, () => {
    const v = (du: number, y: number, d: number) => face.at(u + du, y, d);
    // Wet tiles, walls and a night ceiling.
    kit.polygon('tile', [v(-half - 1.4, floor + 0.01, -0.5), v(half + 1.4, floor + 0.01, -0.5), v(half + 1.4, floor + 0.01, back), v(-half - 1.4, floor + 0.01, back)], 0x3a4a78);
    kit.polygon('render', [v(-half - 1.4, floor, back), v(half + 1.4, floor, back), v(half + 1.4, high, back), v(-half - 1.4, high, back)], 0x3a1430);
    kit.polygon('render', [v(-half - 1.4, floor, -0.5), v(-half - 1.4, floor, back), v(-half - 1.4, high, back), v(-half - 1.4, high, -0.5)], 0x14204e);
    kit.polygon('render', [v(half + 1.4, floor, back), v(half + 1.4, floor, -0.5), v(half + 1.4, high, -0.5), v(half + 1.4, high, back)], 0x4e1420);
    kit.polygon('render', [v(-half - 1.4, high, back), v(half + 1.4, high, back), v(half + 1.4, high, -0.5), v(-half - 1.4, high, -0.5)], 0x0c0a18);
    for (const side of [-1, 1]) {
      const light = side < 0 ? 0x2a5cff : 0xff2a30;
      // A pool with its edge of white stone, and flames along it.
      kit.polygon('water', [v(side * 1.1 - 0.85, floor + 0.06, -2), v(side * 1.1 + 0.85, floor + 0.06, -2), v(side * 1.1 + 0.85, floor + 0.06, back + 2), v(side * 1.1 - 0.85, floor + 0.06, back + 2)].map((p) => p.add(new THREE.Vector3(side * 0.9 * face.along[0], 0, side * 0.9 * face.along[1]))), side < 0 ? 0x1438c8 : 0x0a6a9a);
      for (let d = -2; d >= back + 2; d -= 1.2) {
        for (const du of [side * 1.0, side * 3.1]) {
          kit.add('glow', new THREE.ConeGeometry(0.06, 0.2, 5), 0xffa02a, new THREE.Matrix4().setPosition(v(du, floor + 0.22, d)));
          kit.add('metal', new THREE.CylinderGeometry(0.09, 0.11, 0.1, 6), 0xd8b25a, new THREE.Matrix4().setPosition(v(du, floor + 0.07, d)));
          const p = v(du, floor + 0.26, d);
          build.halos.push({ x: p.x, y: p.y, z: p.z, size: 0.55, colour: 0xff9020 });
        }
      }
      // Arches down each side, glowing in the side's colour.
      for (let d = -2.2; d > back + 1; d -= 2.6) {
        const wallU = side * (half + 1.35);
        const at = (dd: number, y: number) => v(wallU, y, d + dd);
        const points = [at(side * 0.7, floor), at(-side * 0.7, floor), at(-side * 0.7, floor + 2.2), at(0, floor + 3.2), at(side * 0.7, floor + 2.2)];
        kit.polygon('glow', points, side < 0 ? 0x2048d0 : 0xc01c30);
        const p = v(side * (half + 1), floor + 2, d);
        build.halos.push({ x: p.x, y: p.y, z: p.z, size: 2, colour: light });
      }
      for (const d of [-1.3, -5, back + 1.2]) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const c = v(side * (half + 0.55), floor + 0.75, d);
          const tip = c.clone().add(new THREE.Vector3(Math.cos(a) * 0.55, 0.35 + (i % 3) * 0.22, Math.sin(a) * 0.55));
          kit.polygon('leaf', [c, tip.clone().add(new THREE.Vector3(0.14, 0, 0)), tip, tip.clone().add(new THREE.Vector3(-0.14, 0, 0))], i % 2 ? 0x2f7a3a : 0x1f5a2c, [[0.5, 0], [1, 0.8], [0.5, 1], [0, 0.8]]);
        }
        kit.add('tile', new THREE.CylinderGeometry(0.3, 0.2, 0.75, 8), 0xc86a4a, new THREE.Matrix4().setPosition(v(side * (half + 0.55), floor + 0.375, d)));
      }
    }
    // The doors at the far end, a golden room behind them.
    const inner: Opening = { u, w: 2.6, sill: floor, spring: floor + 2.3, style: 'horseshoe' };
    pane(face, inner, back + 0.03, 0, 0xffd890);
    archBand(face, 'tile', inner, 0.4, back + 0.05, 0xffffff);
    kit.add('metal', new THREE.IcosahedronGeometry(0.34, 1), 0xf4f6ff, new THREE.Matrix4().setPosition(v(0, floor + 3.9, -4.5)));
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const p = v(Math.cos(a) * (0.6 + (i % 5) * 0.5), floor + 3.2 + Math.sin(i * 1.7) * 1, -4.5 + Math.sin(a) * (0.6 + (i % 4) * 0.6));
      build.halos.push({ x: p.x, y: p.y, z: p.z, size: 0.2, colour: i % 2 ? 0x9ab8ff : 0xffc8d0 });
    }
  });
}

// What stands on a block's roof or in its garden, out of anyone's reach.
function crown(build: QuarterBuild, block: QuarterBlock, seed: number): void {
  const { kit } = build;
  const random = seeded(seed + 7);
  const top = topOf(block);
  const { x0, x1, z0, z1 } = block;
  const [w, d] = [x1 - x0, z1 - z0];
  const flat = (material: 'soil' | 'grass' | 'render', y: number, tint: number) => kit.polygon(material, [new THREE.Vector3(x0, y, z1), new THREE.Vector3(x1, y, z1), new THREE.Vector3(x1, y, z0), new THREE.Vector3(x0, y, z0)], tint);
  kit.tagged('closed', block.id, () => {
    if (block.kind === 'garden' || block.kind === 'wall') {
      flat('grass', top - 0.25, 0x6c8650);
      shrubs(build, block, random);
      const n = Math.floor((w * d) / (block.kind === 'garden' ? 55 : 30));
      for (let i = 0; i < n; i++) {
        const x = x0 + 1.5 + random() * Math.max(0, w - 3);
        const z = z0 + 1.5 + random() * Math.max(0, d - 3);
        const kind = (['palm', 'slimPalm', 'olive', 'sage', 'olive', 'poplar'] as const)[Math.floor(random() * 6)]!;
        build.plants.push({ kind, x, y: kind === 'sage' ? top - 0.4 : top - 2.4, z, height: kind === 'palm' || kind === 'slimPalm' ? 6 + random() * 3 : kind === 'poplar' ? 5 + random() * 2 : kind === 'sage' ? 1.2 : 4 + random() * 1.5, yaw: random() * 6.3 });
      }
      return;
    }
    flat('render', top - 0.05, block.kind === 'rampart' ? 0x8a4a34 : 0xa87a5e);
    if (block.kind === 'site') {
      for (let x = x0 + 1; x < x1; x += 4) {
        for (let z = z0 + 1; z < z1; z += 4) kit.box('stone', x - 0.2, x + 0.2, top, top + 6, z - 0.2, z + 0.2, 0x9a9690);
      }
      for (const y of [top + 3, top + 6]) kit.box('stone', x0 + 0.8, x1 - 0.8, y, y + 0.25, z0 + 0.8, z0 + d * 0.6, 0x8a8680);
      return;
    }
    if (block.kind !== 'hotel' && block.kind !== 'casino') return;
    // Lamps along the terrace's edge.
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]] as const) {
      const n = Math.floor(Math.hypot(bx - ax, bz - az) / 7);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, z] = [THREE.MathUtils.clamp(ax + (bx - ax) * t, x0 + 0.5, x1 - 0.5), THREE.MathUtils.clamp(az + (bz - az) * t, z0 + 0.5, z1 - 0.5)];
        kit.detail(NEAR, () => kit.box('glow', x - 0.1, x + 0.1, top + 0.55, top + 0.8, z - 0.1, z + 0.1, LANTERN, 'b'));
        build.halos.push({ x, y: top + 0.7, z, size: 0.9, colour: 0xffb860 });
      }
    }
    // Roof houses, pergolas and a few pots, well back from the edge.
    const n = Math.max(1, Math.floor((w * d) / 220));
    for (let i = 0; i < n; i++) {
      const pw = 3 + random() * 4;
      const pd = 3 + random() * 3;
      if (w < pw + 4 || d < pd + 4) continue;
      const x = x0 + 2 + random() * (w - pw - 4);
      const z = z0 + 2 + random() * (d - pd - 4);
      const tint = RENDER[Math.floor(random() * RENDER.length)]!;
      kit.box('render', x, x + pw, top - 0.05, top + 2.4, z, z + pd, tint, 'b');
      kit.box('stone', x - 0.15, x + pw + 0.15, top + 2.4, top + 2.6, z - 0.15, z + pd + 0.15, TRIM);
      for (const side of [z - 0.02, z + pd + 0.02]) {
        const out = side > z ? 1 : -1;
        const face = new Face(kit, out > 0 ? x : x + pw, side, [out, 0], [0, out]);
        const room = Math.floor(random() * 3);
        kit.detail(NEAR, () => pane(face, { u: pw / 2, w: 1.3, sill: top + 0.05, spring: top + 1.4, style: 'pointed' }, 0, room, 0xffe2b0));
        kit.detail(FAR, () => face.panel('window', pw / 2 - 0.65, pw / 2 + 0.65, top + 0.05, top + 1.9, 0, 0xffe2b0, [[0.05, 0.55], [0.2, 0.55], [0.2, 0.95], [0.05, 0.95]]));
      }
      if (random() < 0.6) {
        const px = Math.min(x1 - 1, x + pw + 0.5);
        const ex = Math.min(x1 - 0.5, px + 3);
        for (const [a, b] of [[px, z], [ex, z], [px, z + pd], [ex, z + pd]] as const) kit.box('wood', a - 0.07, a + 0.07, top, top + 2.3, b - 0.07, b + 0.07, WOOD);
        for (let k = 0; k <= 5; k++) kit.box('wood', px - 0.2, ex + 0.2, top + 2.3, top + 2.4, z + (k * pd) / 5 - 0.05, z + (k * pd) / 5 + 0.05, WOOD);
        build.halos.push({ x: (px + ex) / 2, y: top + 2, z: z + pd / 2, size: 1.3, colour: 0xffb860 });
      }
    }
    if (block.kind === 'casino') {
      const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      for (const [dx, dz, r] of [[0, 0, 5], [6, -8, 2.5], [6, 8, 2.5]] as const) {
        kit.add('render', new THREE.CylinderGeometry(r, r, 1.6, 12), 0xf0d9a8, new THREE.Matrix4().setPosition(cx + dx, top + 0.8, cz + dz));
        kit.add('tile', new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0x2f8a6a, new THREE.Matrix4().setPosition(cx + dx, top + 1.6, cz + dz));
        kit.add('metal', new THREE.ConeGeometry(0.15, 1.6, 6), 0xd8b25a, new THREE.Matrix4().setPosition(cx + dx, top + 1.6 + r + 0.6, cz + dz));
        build.halos.push({ x: cx + dx, y: top + 3 + r, z: cz + dz, size: 2.5, colour: 0x6affb0 });
      }
    }
  });
}

export function buildBlocks(build: QuarterBuild, blocks: readonly QuarterBlock[] = QUARTER_BLOCKS): void {
  const { kit } = build;
  claimSigns(kit, blocks);
  blocks.forEach((block, index) => {
    for (const side of SIDES) {
      const { face, length } = faceOf(kit, block, side);
      stretches(block, side, face, length, blocks).forEach((s, k) => {
        const seed = index * 13 + SIDES.indexOf(side) * 5 + k;
        kit.tagged('solid', block.id, () => {
          if (!s.open) {
            // Above a lower neighbour only the bare wall shows.
            if (s.from < topOf(block) - 0.05) partyWall(build, block, face, s.u0, s.u1, s.from, seed);
            return;
          }
          if (block.kind === 'hotel') hotelStretch(build, block, face, s.u0, s.u1, seed);
          else if (block.kind === 'rampart') rampartStretch(build, block, face, s.u0, s.u1, seed);
          else if (block.kind === 'gate') gateStretch(build, block, face, s.u0, s.u1);
          else if (block.kind === 'site') siteStretch(build, block, face, s.u0, s.u1);
          else if (block.kind === 'casino') {
            if (side === 'east') casinoFront(build, block, face, s.u0, s.u1);
            else hotelStretch(build, block, face, s.u0, s.u1, seed);
          } else if (block.kind === 'restaurant') {
            if (side === 'south') restaurantFront(build, block, face, s.u0, s.u1);
            else hotelStretch(build, block, face, s.u0, s.u1, seed);
          } else wallStretch(build, block, face, s.u0, s.u1, seed);
        });
      });
    }
    crown(build, block, index);
  });
}

export const blockTop = (b: QuarterBlock): number => topOf(b);
export const pavedFloor = (z: number): number => quarterHeight(z) + QUARTER_KERB;
