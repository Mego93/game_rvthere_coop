import type { GolfSolid } from '@lodgy/shared';
import { noise, type Kit } from './golfKit';
import { FRONT_WINDOW } from './golfLayout';

export const PAINT = {
  green: 0x14543a, greenDark: 0x0d3526, gold: 0xf2b134, cream: 0xeadfc6, plaster: 0xc9744a, plasterDark: 0x9c5236,
  wood: 0x9a6a3c, woodDark: 0x6b4526, metal: 0x8d949c, dark: 0x262a2e, white: 0xf3f1ea, slab: 0x4a4440, leaf: 0x3f7a35, leafLight: 0x548f3c, leafDark: 0x2c5c2d,
  soil: 0x4a3626, red: 0xb8392e, navy: 0x1f3a5f, terracotta: 0x76432f, steel: 0x15161a, concrete: 0xa59e91, paleWood: 0xd8bb8a,
} as const;

type Draw = (kit: Kit, solid: GolfSolid) => void;

// A frame of the piece: `u` to its right and `v` toward its front, turned by its yaw.
const local = (s: GolfSolid) => {
  const sin = Math.round(Math.sin(s.yaw));
  const cos = Math.round(Math.cos(s.yaw));
  return {
    // Width and depth as the piece itself sees them.
    w: sin === 0 ? s.w : s.d,
    d: sin === 0 ? s.d : s.w,
    at: (u: number, y: number, v: number): [number, number, number] => [s.x + u * cos + v * sin, s.y + y, s.z - u * sin + v * cos],
  };
};

const block = (kit: Kit, s: GolfSolid, w: number, h: number, d: number, u: number, y: number, v: number, colour: number) => {
  const [x, py, z] = local(s).at(u, y, v);
  kit.box(w, h, d, x, py, z, colour, s.yaw);
};

const CLUB_HEADS = [0x2f353b, 0xb9c0c7, 0xb9c0c7, 0x8a2f2a, 0x2f353b, 0xc9a24a];

// One club standing on its head: shaft, black grip and the head itself.
const club = (kit: Kit, foot: [number, number, number], top: [number, number, number], head: number) => {
  kit.rod(foot, top, 0.012, PAINT.metal, 5);
  const grip: [number, number, number] = [top[0] + (foot[0] - top[0]) * 0.25, top[1] + (foot[1] - top[1]) * 0.25, top[2] + (foot[2] - top[2]) * 0.25];
  kit.rod(grip, top, 0.022, PAINT.dark, 6);
  kit.blob(0.07, 0.035, 0.05, foot[0], foot[1] + 0.02, foot[2], head);
};

const dispenser: Draw = (kit, s) => {
  const { w, d, at } = local(s);
  block(kit, s, w, 0.1, d, 0, 0.05, 0, PAINT.dark);
  block(kit, s, w - 0.06, 0.68, d - 0.06, 0, 0.44, 0, PAINT.green);
  block(kit, s, w, 0.05, d, 0, 0.8, 0, PAINT.gold);
  // The hopper: four posts round a heap of balls, under a lid.
  for (const u of [-1, 1]) for (const v of [-1, 1]) kit.rod(at((u * (w - 0.08)) / 2, 0.8, (v * (d - 0.08)) / 2), at((u * (w - 0.08)) / 2, 1.1, (v * (d - 0.08)) / 2), 0.02, PAINT.metal);
  for (let i = 0; i < 40; i++) {
    const [x, y, z] = at((noise(i) - 0.5) * (w - 0.2), 0.86 + (i % 4) * 0.05, (noise(i + 50) - 0.5) * (d - 0.2));
    kit.blob(0.045, 0.045, 0.045, x, y, z, PAINT.white);
  }
  block(kit, s, w, 0.07, d, 0, 1.115, 0, PAINT.greenDark);
  // Chute, tray of balls and the token slot.
  block(kit, s, 0.18, 0.12, 0.04, 0, 0.42, d / 2 - 0.02, PAINT.dark);
  block(kit, s, 0.28, 0.03, 0.1, 0, 0.3, d / 2 - 0.04, PAINT.metal);
  block(kit, s, 0.1, 0.14, 0.02, -w / 4, 0.62, d / 2 - 0.02, PAINT.gold);
};

const rack: Draw = (kit, s) => {
  const { w, d, at } = local(s);
  for (const u of [-1, 1]) {
    block(kit, s, 0.07, 1.1, 0.09, u * (w / 2 - 0.035), 0.55, -d / 2 + 0.05, PAINT.woodDark);
    block(kit, s, 0.09, 0.07, d, u * (w / 2 - 0.045), 0.035, 0, PAINT.woodDark);
  }
  block(kit, s, w, 0.07, 0.14, 0, 0.82, -d / 2 + 0.08, PAINT.wood);
  block(kit, s, w, 0.09, d - 0.1, 0, 0.09, 0.05, PAINT.wood);
  const count = 6;
  for (let i = 0; i < count; i++) {
    const u = -w / 2 + 0.17 + (i * (w - 0.34)) / (count - 1);
    club(kit, at(u, 0.13, d / 2 - 0.12), at(u, 1.04 - (i % 3) * 0.05, -d / 2 + 0.14), CLUB_HEADS[i]!);
  }
};

const bag: Draw = (kit, s) => {
  kit.cylinder(0.17, 0.15, 0.06, s.x, s.y + 0.03, s.z, PAINT.dark, 10);
  kit.cylinder(0.19, 0.16, 0.8, s.x, s.y + 0.46, s.z, PAINT.navy, 10);
  kit.cylinder(0.2, 0.2, 0.07, s.x, s.y + 0.88, s.z, PAINT.white, 10);
  kit.box(0.22, 0.34, 0.06, s.x, s.y + 0.36, s.z + 0.17, PAINT.red);
  kit.rod([s.x - 0.17, s.y + 0.8, s.z + 0.08], [s.x - 0.17, s.y + 0.25, s.z + 0.12], 0.02, PAINT.dark);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const top: [number, number, number] = [s.x + Math.cos(a) * 0.14, s.y + 1.19 + (i % 2) * 0.03, s.z + Math.sin(a) * 0.14];
    kit.rod([s.x + Math.cos(a) * 0.06, s.y + 0.85, s.z + Math.sin(a) * 0.06], top, 0.011, PAINT.metal, 5);
    kit.blob(0.055, 0.04, 0.05, top[0], top[1], top[2], CLUB_HEADS[i]!);
  }
};

const shelf: Draw = (kit, s) => {
  const { w, d } = local(s);
  block(kit, s, w, s.h, 0.08, 0, s.h / 2, -d / 2 + 0.04, PAINT.greenDark);
  for (const u of [-1, 0, 1]) block(kit, s, 0.08, s.h, d, u * (w / 2 - 0.04), s.h / 2, 0, PAINT.woodDark);
  block(kit, s, w, 0.9, d, 0, 0.45, 0, PAINT.wood);
  for (const y of [1.2, 1.65, 2.1]) {
    block(kit, s, w, 0.05, d, 0, y, 0, PAINT.wood);
    for (let i = 0; i < 18; i++) {
      const u = -w / 2 + 0.22 + i * ((w - 0.44) / 17);
      if (Math.abs(u) < 0.1 || noise(i * 3 + y) < 0.2) continue;
      const [x, py, z] = local(s).at(u, y, 0);
      const tall = 0.2 + noise(i + y * 7) * 0.12;
      const glass = [0x2f7d4f, 0x9a5a22, 0xc8d8dc, 0x7a2630][Math.floor(noise(i * 11 + y) * 4)]!;
      kit.cylinder(0.05, 0.055, tall, x, py + 0.025 + tall / 2, z, glass, 6);
      kit.cylinder(0.018, 0.018, 0.08, x, py + 0.06 + tall, z, PAINT.gold, 5);
    }
  }
  block(kit, s, w, 0.1, d, 0, s.h - 0.05, 0, PAINT.woodDark);
};

const bench: Draw = (kit, s) => {
  const { w, d } = local(s);
  for (const u of [-1, 1]) block(kit, s, 0.1, 0.42, d, u * (w / 2 - 0.1), 0.21, 0, PAINT.dark);
  for (let i = 0; i < 3; i++) block(kit, s, w, 0.07, d / 3 - 0.02, 0, 0.45, -d / 3 + (i * d) / 3, PAINT.wood);
  block(kit, s, w, 0.34, 0.08, 0, 0.73, -d / 2 + 0.04, PAINT.wood);
  // Cushions and a folded towel.
  for (const u of [-0.55, 0.1]) block(kit, s, 0.55, 0.08, d - 0.12, u * (w / 2), 0.52, 0.03, u < 0 ? PAINT.green : PAINT.navy);
  block(kit, s, 0.34, 0.06, 0.26, w / 4, 0.51, 0, PAINT.white);
};

const column: Draw = (kit, s) => {
  kit.box(s.w, 0.3, s.d, s.x, s.y + 0.15, s.z, PAINT.slab);
  kit.box(s.w - 0.08, s.h - 0.3, s.d - 0.08, s.x, s.y + 0.3 + (s.h - 0.3) / 2, s.z, PAINT.green);
};

// Half a wall of boards with posts above it; the netting over it is drawn with the other nets.
const divider: Draw = (kit, s) => {
  const boards = Math.ceil(s.d / 0.5);
  for (let i = 0; i < boards; i++) {
    const z = s.z - s.d / 2 + ((i + 0.5) * s.d) / boards;
    kit.box(s.w - 0.04, 1.05, s.d / boards - 0.02, s.x, s.y + 0.55, z, i % 2 === 0 ? PAINT.wood : PAINT.woodDark);
  }
  kit.box(s.w, 0.09, s.d, s.x, s.y + 1.14, s.z, PAINT.green);
  const posts = Math.ceil(s.d / 4);
  for (let i = 0; i <= posts; i++) kit.box(s.w - 0.08, s.h, 0.12, s.x, s.y + s.h / 2, s.z - s.d / 2 + 0.06 + (i * (s.d - 0.12)) / posts, PAINT.green);
};

// The wall by the door: plaster inside, dark terracotta outside, with the glazed opening cut out of the west one.
const facade: Draw = (kit, s) => {
  const west = s.x - s.w / 2;
  const east = s.x + s.w / 2;
  const { x0, x1, y1 } = FRONT_WINDOW;
  const half = s.d / 2;
  const piece = (from: number, to: number, y: number, top: number) => {
    for (const [face, colour] of [[-1, PAINT.plaster], [1, PAINT.terracotta]] as const) kit.box(to - from, top - y, half, (from + to) / 2, (y + top) / 2, s.z + (face * half) / 2, colour);
  };
  if (x0 < west || x1 > east) return piece(west, east, s.y, s.y + s.h);
  piece(west, x0, s.y, s.y + s.h);
  piece(x1, east, s.y, s.y + s.h);
  piece(x0, x1, y1, s.y + s.h);
};

// The reception desk: pale boards under a thick top, with a laptop and a bell on it.
const desk: Draw = (kit, s) => {
  const { w, d } = local(s);
  block(kit, s, w, 0.07, d, 0, s.h - 0.035, 0, PAINT.paleWood);
  block(kit, s, w - 0.06, s.h - 0.07, 0.05, 0, (s.h - 0.07) / 2, d / 2 - 0.05, PAINT.paleWood);
  for (let i = 0; i < 9; i++) block(kit, s, 0.07, s.h - 0.15, 0.03, -w / 2 + 0.14 + (i * (w - 0.28)) / 8, (s.h - 0.07) / 2, d / 2 - 0.015, PAINT.wood);
  for (const u of [-1, 1]) block(kit, s, 0.06, s.h - 0.07, d - 0.04, u * (w / 2 - 0.03), (s.h - 0.07) / 2, 0, PAINT.paleWood);
  block(kit, s, 0.42, 0.04, 0.3, -w / 5, s.h + 0.02, -0.05, PAINT.dark);
  block(kit, s, 0.12, 0.05, 0.12, w / 4, s.h + 0.02, 0.05, PAINT.gold);
};

const chair: Draw = (kit, s) => {
  const { w, d, at } = local(s);
  for (const u of [-1, 1]) for (const v of [-1, 1]) kit.rod(at(u * (w / 2 - 0.04), 0, v * (d / 2 - 0.04)), at(u * (w / 2 - 0.07), 0.44, v * (d / 2 - 0.07)), 0.025, PAINT.paleWood);
  block(kit, s, w, 0.06, d, 0, 0.47, 0, PAINT.paleWood);
  for (const u of [-1, 1]) block(kit, s, 0.05, s.h - 0.47, 0.05, u * (w / 2 - 0.05), 0.47 + (s.h - 0.47) / 2, -d / 2 + 0.03, PAINT.paleWood);
  for (const y of [0.72, s.h - 0.07]) block(kit, s, w - 0.08, 0.13, 0.04, 0, y, -d / 2 + 0.03, PAINT.paleWood);
};

const plant: Draw = (kit, s) => {
  kit.cylinder(s.w / 2, s.w / 2 - 0.07, 0.45, s.x, s.y + 0.225, s.z, PAINT.cream, 12);
  kit.cylinder(s.w / 2 - 0.04, s.w / 2 - 0.04, 0.02, s.x, s.y + 0.46, s.z, PAINT.soil, 10);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const r = 0.05 + noise(i + 3) * 0.12;
    const y = s.y + 0.65 + (i / 16) * (s.h - 0.8);
    kit.rod([s.x, s.y + 0.45, s.z], [s.x + Math.cos(a) * r * 0.6, y, s.z + Math.sin(a) * r * 0.6], 0.012, PAINT.leafDark, 4);
    kit.blob(0.12, 0.09, 0.12, s.x + Math.cos(a) * r, y + 0.04, s.z + Math.sin(a) * r, i % 3 === 0 ? PAINT.leafLight : PAINT.leaf);
  }
};

const deck: Draw = (kit, s) => {
  kit.box(s.w, s.h - 0.06, s.d, s.x, s.y + (s.h - 0.06) / 2, s.z, PAINT.cream);
  kit.box(s.w, 0.06, s.d, s.x, s.y + s.h - 0.03, s.z, PAINT.wood);
  // Joists under the floor, so the ceiling of the bay is not one plain sheet.
  for (let x = s.x - s.w / 2 + 0.8; x < s.x + s.w / 2; x += 1.6) kit.box(0.14, 0.09, s.d, x, s.y - 0.02, s.z, PAINT.woodDark);
};

const planter: Draw = (kit, s) => {
  kit.box(s.w, s.h - 0.08, s.d, s.x, s.y + (s.h - 0.08) / 2, s.z, PAINT.plasterDark);
  kit.box(s.w, 0.08, s.d, s.x, s.y + s.h - 0.04, s.z, PAINT.cream);
  const bushes = Math.floor(s.w / 0.55);
  for (let i = 0; i < bushes; i++) {
    const x = s.x - s.w / 2 + ((i + 0.5) * s.w) / bushes;
    const r = 0.25 + noise(i + s.x) * 0.1;
    kit.blob(r, r * (0.9 + noise(i + s.z) * 0.5), r, x, s.y + s.h + r * 0.45, s.z, noise(i * 5 + s.x) < 0.5 ? PAINT.leaf : PAINT.leafDark);
    if (i % 2 === 0) kit.blob(0.07, 0.07, 0.07, x + 0.1, s.y + s.h + r * 1.2, s.z + 0.1, i % 4 === 0 ? PAINT.red : PAINT.gold);
  }
};

const lampPost: Draw = (kit, s) => {
  kit.box(s.w, 0.2, s.d, s.x, s.y + 0.1, s.z, PAINT.slab);
  kit.cylinder(0.07, 0.1, s.h - 0.4, s.x, s.y + 0.2 + (s.h - 0.4) / 2, s.z, PAINT.dark, 8);
  kit.box(s.w, 0.2, s.d, s.x, s.y + s.h - 0.1, s.z, PAINT.dark);
};

// The rails of a frameless glass door; its pane is drawn with the other glass.
const doorLeaf: Draw = (kit, s) => {
  for (const y of [0.05, s.h - 0.05]) kit.box(s.w, 0.1, s.d, s.x, s.y + y, s.z, PAINT.metal);
};

// The pieces drawn by code; the others are models, named in GOLF_MODELS.
export const GOLF_DRAW: Partial<Record<GolfSolid['kind'], Draw>> = { dispenser, rack, bag, bench, shelf, column, divider, facade, deck, planter, lampPost, desk, chair, plant, doorLeaf };

export const GOLF_MODELS = {
  sofa: 'decor.golf.sofa',
  bar: 'decor.golf.bar',
  stool: 'decor.golf.stool',
  highTable: 'decor.golf.highTable',
  lamp: 'decor.golf.lamp',
} as const;
