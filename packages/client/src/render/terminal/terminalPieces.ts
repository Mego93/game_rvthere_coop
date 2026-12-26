import type { Furniture } from '@lodgy/shared';
import * as THREE from 'three';
import { board, type BoardName } from './terminalBoards';
import { suitcase } from './terminalGoods';
import { at, ball, block, panel, tube, type Brush } from './terminalShapes';
import { PALETTE } from './terminalShell';
import type { SignSurfaces } from './terminalSigns';
import type { Surfaces } from './terminalSurfaces';

// The furniture built in code that fills the rooms: each fills its own box of the layout.

interface Piece {
  pen: Brush;
  s: Surfaces;
  signs: SignSurfaces;
  w: number;
  h: number;
  d: number;
  yaw: number;
  // A point of the box's frame (x across, y from the floor, z toward its front) in the world.
  put(x: number, y: number, z: number): [number, number, number];
  box(surface: Surfaces['plain'], x: number, y: number, z: number, w: number, h: number, d: number, colour?: number): void;
  poster(x: number, y: number, z: number, w: number, h: number, turn: number, n: number): void;
}

const LEAF = [0x4f7a3a, 0x3e6b34, 0x6b8f45];
const PANELS = ['poster-atlas', 'poster-koutoubia', 'poster-desert', 'poster-majorelle', 'poster-palms'];

export type PosterCell = (name: string) => [number, number, number, number];

// Only the café's counter keeps its zellige.
function counterFront(p: Piece, h: number, body: number, tiled = false): void {
  p.box(p.s.plain, 0, 0.05, 0, p.w - 0.12, 0.1, p.d - 0.16, PALETTE.frame);
  p.box(p.s.wood, 0, h / 2, 0, p.w - 0.04, h - 0.16, p.d - 0.1, body);
  p.box(p.s.plain, 0, h - 0.04, 0, p.w, 0.08, p.d, PALETTE.white);
  p.box(p.s.plain, 0, h - 0.11, 0, p.w - 0.02, 0.04, p.d - 0.04, PALETTE.steel);
  for (const side of [-1, 1]) p.box(tiled ? p.s.zellige : p.s.plain, 0, h * 0.45, side * (p.d / 2 - 0.045), p.w - 0.16, 0.34, 0.02, tiled ? undefined : PALETTE.white);
}

function headed(p: Piece, name: BoardName, colour: number): void {
  counterFront(p, 1.1, colour);
  for (const side of [-1, 1]) p.box(p.s.plain, side * (p.w / 2 - 0.08), p.h / 2, -p.d / 2 + 0.1, 0.1, p.h, 0.1, PALETTE.steel);
  p.box(p.s.plain, 0, p.h - 0.3, -p.d / 2 + 0.1, p.w, 0.6, 0.12, PALETTE.slate);
  for (const side of [1, -1]) board(p.pen, name, ...p.put(0, p.h - 0.3, -p.d / 2 + 0.1 + side * 0.07), p.w - 0.2, 0.5, p.yaw + (side > 0 ? 0 : Math.PI));
  for (const x of [-p.w / 4, p.w / 4]) {
    p.box(p.s.plain, x, 1.3, -0.1, 0.46, 0.32, 0.05, PALETTE.frame);
    panel(p.pen, p.s.glow, ...p.put(x, 1.3, -0.13), 0.4, 0.26, p.yaw + Math.PI, { colour: 0x7fc4d8 });
    p.box(p.s.plain, x, 1.12, -0.1, 0.06, 0.1, 0.06, PALETTE.frame);
  }
}

const BUILDERS: Record<string, (p: Piece, n: number) => void> = {
  kiosk(p) {
    p.box(p.s.plain, 0, 0.03, 0, p.w, 0.06, p.d, PALETTE.frame);
    p.box(p.s.plain, 0, 0.55, -0.04, p.w - 0.14, 1, p.d - 0.22, PALETTE.teal);
    p.box(p.s.plain, 0, 1.3, -0.06, p.w - 0.04, 0.54, 0.2, PALETTE.white);
    panel(p.pen, p.s.glow, ...p.put(0, 1.31, 0.045), p.w - 0.14, 0.38, p.yaw, { colour: 0x8fd0e0 });
    p.box(p.s.plain, 0, 1.0, 0.14, p.w - 0.1, 0.05, 0.2, PALETTE.steel);
    p.box(p.s.glow, 0, p.h - 0.05, -0.06, p.w - 0.1, 0.09, 0.22, 0xffd27a);
    p.box(p.s.plain, 0, 0.7, p.d / 2 - 0.14, 0.2, 0.06, 0.03, PALETTE.frame);
  },
  planter(p, n) {
    p.box(p.s.plain, 0, 0.04, 0, p.w - 0.14, 0.08, p.d - 0.14, PALETTE.slate);
    p.box(p.s.plain, 0, 0.29, 0, p.w - 0.04, 0.42, p.d - 0.04, PALETTE.white);
    p.box(p.s.plain, 0, 0.53, 0, p.w, 0.08, p.d, PALETTE.white);
    p.box(p.s.plain, 0, 0.575, 0, p.w - 0.2, 0.02, p.d - 0.2, 0x4a3424);
    for (let i = 0; i < 18; i++) {
      const x = -p.w / 2 + 0.25 + ((p.w - 0.5) * (i % 9)) / 8;
      const z = i < 9 ? -p.d * 0.18 : p.d * 0.18;
      ball(p.pen, p.s.plain, ...p.put(x, 0.68 + ((i + n) % 3) * 0.08, z), 0.14 + ((i * 7) % 4) * 0.015, LEAF[(i + n) % 3]);
    }
    // Two clumps of broad leaves standing over the rest.
    for (const x of [-p.w * 0.22, p.w * 0.24]) {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + n;
        const geometry = new THREE.ConeGeometry(0.05, 0.7, 4);
        geometry.scale(1, 1, 0.25);
        geometry.translate(0, 0.35, 0);
        const [wx, wy, wz] = p.put(x, 0.6, 0);
        const matrix = at(wx, wy, wz, a).multiply(new THREE.Matrix4().makeRotationZ(0.25 + (i % 3) * 0.28));
        p.pen.batch.add(p.pen.group, p.pen.zone, p.s.plain, geometry, { matrix, colour: LEAF[i % 3] });
        geometry.dispose();
      }
    }
  },
  'ad-pillar'(p, n) {
    p.box(p.s.plain, 0, 0.08, 0, p.w, 0.16, p.d, PALETTE.slate);
    p.box(p.s.plain, 0, 0.4, 0, p.w - 0.08, 0.48, p.d - 0.08, PALETTE.white);
    p.box(p.s.plain, 0, 1.6, 0, p.w - 0.16, 1.96, p.d - 0.16, PALETTE.frame);
    for (let i = 0; i < 4; i++) {
      const turn = (i * Math.PI) / 2;
      p.poster(Math.sin(turn) * (p.w / 2 - 0.07), 1.6, Math.cos(turn) * (p.d / 2 - 0.07), p.w - 0.24, 1.75, turn, n + i);
    }
    p.box(p.s.plain, 0, 2.64, 0, p.w - 0.04, 0.12, p.d - 0.04, PALETTE.steel);
    p.box(p.s.glow, 0, 2.76, 0, p.w - 0.3, 0.12, p.d - 0.3, 0xffd27a);
    tube(p.pen, p.s.plain, ...p.put(0, p.h - 0.09, 0), p.w * 0.42, 0.18, PALETTE.steel, 8, 0.03);
  },
  'rug-display'(p, n) {
    p.box(p.s.wood, 0, 0.18, 0, p.w, 0.36, p.d, 0xb08a68);
    p.box(p.s.plain, 0, 0.37, 0, p.w - 0.06, 0.02, p.d - 0.06, PALETTE.white);
    for (const side of [-1, 1]) p.box(p.s.plain, side * (p.w / 2 - 0.1), 1.3, 0, 0.09, 1.86, 0.09, PALETTE.steel);
    p.box(p.s.plain, 0, p.h - 0.04, 0, p.w, 0.08, 0.1, PALETTE.steel);
    for (let i = 0; i < 3; i++) {
      const x = -p.w / 2 + 0.75 + i * 1.25;
      for (const side of [1, -1]) panel(p.pen, p.s.rug, ...p.put(x, 1.3, side * 0.035), 1.05, 1.65, p.yaw + (side > 0 ? 0 : Math.PI));
    }
    // Rolled rugs and pottery round its foot.
    for (let i = 0; i < 5; i++) tube(p.pen, p.s.plain, ...p.put(-p.w / 2 + 0.25 + i * 0.17, 0.82, 0.45), 0.075, 0.9, [0x8f2f26, 0x23486a, 0xd9a23c, 0x1f7a78, 0xa63d2c][i], 8);
    for (let i = 0; i < 6; i++) {
      const x = 0.1 + i * 0.32;
      const z = (i % 2 ? 1 : -1) * 0.45;
      tube(p.pen, p.s.plain, ...p.put(x, 0.52, z), 0.09 + (i % 3) * 0.02, 0.28, [0xb65f3a, 0x2f6d9a, 0xc9a35a][(i + n) % 3], 10, 0.14);
      tube(p.pen, p.s.plain, ...p.put(x, 0.73, z), 0.14, 0.14, [0xb65f3a, 0x2f6d9a, 0xc9a35a][(i + n) % 3], 10, 0.05);
    }
  },
  'exchange-counter': (p) => headed(p, 'exchange', 0x3f8a70),
  'hire-counter': (p) => headed(p, 'hire', 0xb0563f),
  'lost-desk'(p, n) {
    counterFront(p, p.h, 0x5a7aa0);
    board(p.pen, 'lost', ...p.put(0, 0.55, p.d / 2 - 0.02), 1.9, 0.48, p.yaw);
    for (let i = 0; i < 3; i++) suitcase(p.pen, p.s, ...p.put(-1 + i * 0.85, p.h, -0.15), p.yaw + i * 0.3, n + i, true);
  },
  'info-board'(p, n) {
    for (const side of [-1, 1]) {
      p.box(p.s.plain, side * (p.w / 2 - 0.08), 0.6, 0, 0.08, 1.2, 0.08, PALETTE.steel);
      p.box(p.s.plain, side * (p.w / 2 - 0.08), 0.02, 0, 0.14, 0.04, p.d, PALETTE.frame);
    }
    p.box(p.s.plain, 0, 1.55, 0, p.w, 1.1, 0.1, PALETTE.frame);
    for (const side of [1, -1]) board(p.pen, n % 2 ? 'screen' : 'departures', ...p.put(0, 1.55, side * 0.056), p.w - 0.1, n % 2 ? 1 : 0.76, p.yaw + (side > 0 ? 0 : Math.PI));
  },
  partition(p, n) {
    p.box(p.s.plain, 0, 0.2, 0, p.w, 0.4, p.d - 0.06, PALETTE.white);
    p.box(p.s.plain, 0, 0.42, 0, p.w, 0.05, p.d, PALETTE.steel);
    for (let i = 0; i <= 14; i++) p.box(p.s.plain, -p.w / 2 + 0.04 + ((p.w - 0.08) * i) / 14, 0.73, 0, 0.045, 0.6, 0.05, PALETTE.white);
    for (const y of [0.62, 0.84]) p.box(p.s.plain, 0, y, 0, p.w - 0.04, 0.04, 0.035, PALETTE.white);
    p.box(p.s.plain, 0, 1.07, 0, p.w, 0.08, p.d, PALETTE.steel);
    for (let i = 0; i < 7; i++) ball(p.pen, p.s.plain, ...p.put(-p.w / 2 + 0.3 + i * 0.4, 1.17, 0), 0.09 + (i % 2) * 0.02, LEAF[(i + n) % 3]);
  },
  'pastry-case'(p) {
    counterFront(p, 0.8, 0xb99a80, true);
    for (const [y, row] of [[0.82, 0], [1.05, 1]] as const) {
      p.box(p.s.plain, 0, y, -0.05 * row, p.w - 0.1, 0.02, p.d - 0.2, PALETTE.steel);
      for (let i = 0; i < 18; i++) ball(p.pen, p.s.plain, ...p.put(-p.w / 2 + 0.16 + (i % 9) * 0.185, y + 0.06, (i < 9 ? -0.14 : 0.14) - 0.05 * row), 0.055, [0xc98a3f, 0xa8652a, 0xe5c07a, 0x8a4a28][(i + row) % 4]);
    }
    panel(p.pen, p.s.glass, ...p.put(0, 1.04, p.d / 2 - 0.04), p.w - 0.04, 0.5, p.yaw, { colour: 0xcfe8ee });
    p.box(p.s.plain, 0, p.h - 0.015, 0, p.w, 0.03, p.d, PALETTE.steel);
    for (const x of [-1, 1]) p.box(p.s.plain, x * (p.w / 2 - 0.02), 1.04, p.d / 2 - 0.04, 0.03, 0.5, 0.03, PALETTE.steel);
  },
  column(p) {
    p.box(p.s.plain, 0, 0.55, 0, p.w, 1.1, p.d, PALETTE.stone);
    p.box(p.s.plain, 0, 1.14, 0, p.w, 0.08, p.d, PALETTE.steel);
    tube(p.pen, p.s.plain, ...p.put(0, (p.h + 1.18) / 2, 0), p.w * 0.4, p.h - 1.18, 0xf7f6f2, 18);
    tube(p.pen, p.s.plain, ...p.put(0, p.h - 0.42, 0), p.w * 0.46, 0.08, PALETTE.steel, 14);
    tube(p.pen, p.s.plain, ...p.put(0, p.h - 0.2, 0), p.w * 0.4, 0.4, PALETTE.white, 18, p.w * 0.66);
  },
  'case-pile'(p, n) {
    p.box(p.s.wood, 0, 0.05, 0, p.w, 0.1, p.d, 0x9a7458);
    const spots = [[-0.45, 0.1, -0.22], [0.1, 0.1, -0.26], [0.45, 0.1, 0.15], [-0.3, 0.1, 0.24], [0.1, 0.1, 0.2]] as const;
    spots.forEach(([x, y, z], i) => suitcase(p.pen, p.s, ...p.put(x, y, z), p.yaw + ((i * 7) % 5) * 0.12 - 0.2, n + i));
    suitcase(p.pen, p.s, ...p.put(-0.2, 0.73, -0.15), p.yaw + 0.4, n + 5, true);
    suitcase(p.pen, p.s, ...p.put(0.25, 0.73, 0.1), p.yaw - 0.7, n + 6, true);
  },
  'charge-bar'(p, n) {
    p.box(p.s.wood, 0, p.h - 0.05, 0, p.w, 0.1, p.d, 0xc9a684);
    p.box(p.s.glow, 0, p.h - 0.13, 0, p.w - 0.1, 0.04, 0.1, 0x8fd0e0);
    for (const x of [-p.w / 2 + 0.08, 0, p.w / 2 - 0.08]) p.box(p.s.plain, x, (p.h - 0.1) / 2, 0, 0.1, p.h - 0.1, p.d - 0.2, PALETTE.frame);
    for (let i = 0; i < 4; i++) {
      const x = -p.w / 2 + 0.6 + i * ((p.w - 1.2) / 3);
      for (const side of [-1, 1]) {
        if ((i + n) % 4 === 1 && side > 0) continue;
        tube(p.pen, p.s.plain, ...p.put(x, 0.62, side * 0.2), 0.14, 0.07, PALETTE.clay, 10);
        tube(p.pen, p.s.plain, ...p.put(x, 0.3, side * 0.2), 0.025, 0.6, PALETTE.steel, 6);
      }
      // A phone left charging on its lead.
      if (i % 2 === n % 2) {
        p.box(p.s.plain, x + 0.1, p.h + 0.006, 0.08, 0.08, 0.012, 0.16, 0x22262a);
        p.box(p.s.glow, x + 0.1, p.h + 0.013, 0.08, 0.065, 0.002, 0.13, 0x9fe0c8);
        p.box(p.s.plain, x + 0.1, p.h + 0.003, -0.08, 0.008, 0.006, 0.16, 0xf1eee4);
      } else tube(p.pen, p.s.plain, ...p.put(x, p.h + 0.055, -0.08), 0.035, 0.11, 0xf5f1e6, 8, 0.045);
    }
  },
  'belt-loader'(p) {
    const lit = p.s.lit;
    for (const z of [-p.d / 2 + 0.9, p.d / 2 - 1.1]) {
      for (const x of [-p.w / 2 + 0.18, p.w / 2 - 0.18]) {
        const geometry = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14);
        geometry.rotateZ(Math.PI / 2);
        p.pen.batch.add(p.pen.group, p.pen.zone, lit, geometry, { matrix: at(...p.put(x, 0.42, z), p.yaw), colour: 0x22262a });
        geometry.dispose();
      }
    }
    p.box(lit, 0, 0.62, 0, p.w - 0.5, 0.36, p.d - 1, 0xe0b23c);
    p.box(lit, -p.w / 2 + 0.55, 1.15, p.d / 2 - 1.3, 0.9, 0.75, 1.2, 0xe0b23c);
    p.box(lit, -p.w / 2 + 0.55, 1.62, p.d / 2 - 1.3, 0.94, 0.2, 1.24, 0x34566c);
    // The belt, rising to the hold.
    const length = p.d - 0.2;
    const slope = Math.atan2(0.9, length);
    const belt = (x: number, y: number, w: number, h: number, colour: number) => {
      const geometry = new THREE.BoxGeometry(w, h, length);
      const matrix = at(...p.put(x, y, 0), p.yaw).multiply(new THREE.Matrix4().makeRotationX(slope));
      p.pen.batch.add(p.pen.group, p.pen.zone, lit, geometry, { matrix, colour });
      geometry.dispose();
    };
    belt(0.45, 1.45, 0.9, 0.08, 0x2b2e31);
    for (const x of [-0.04, 0.94]) belt(x, 1.56, 0.07, 0.14, 0xd8d4ca);
    for (const [z, y] of [[-p.d / 2 + 1, 1.05], [p.d / 2 - 1, 0.95]] as const) p.box(lit, 0.45, y, z, 0.12, 0.6, 0.12, 0x5b6468);
    suitcase(p.pen, p.s, ...p.put(0.45, 1.62, -0.6), p.yaw, 3, true);
    suitcase(p.pen, p.s, ...p.put(0.45, 1.38, 1.1), p.yaw + 0.3, 5, true);
  },
};

export const PIECE_KINDS = Object.keys(BUILDERS);

// Builds a piece of a kind this file knows into its box; false for any other kind.
export function buildPiece(kind: string, f: Pick<Furniture, 'center' | 'size' | 'yaw'>, n: number, pen: Brush, s: Surfaces, signs: SignSurfaces, poster: PosterCell): boolean {
  const build = BUILDERS[kind];
  if (!build) return false;
  const base = f.center.y - f.size.y / 2;
  const cos = Math.cos(f.yaw);
  const sin = Math.sin(f.yaw);
  const put = (x: number, y: number, z: number): [number, number, number] => [f.center.x + x * cos + z * sin, base + y, f.center.z - x * sin + z * cos];
  build(
    {
      pen,
      s,
      signs,
      w: f.size.x,
      h: f.size.y,
      d: f.size.z,
      yaw: f.yaw,
      put,
      box: (surface, x, y, z, w, h, d, colour) => block(pen, surface, ...put(x, y, z), w, h, d, colour, f.yaw),
      poster: (x, y, z, w, h, turn, m) => panel(pen, signs.posters, ...put(x, y, z), w, h, f.yaw + turn, { cell: poster(PANELS[m % PANELS.length]!) }),
    },
    n,
  );
  return true;
}
