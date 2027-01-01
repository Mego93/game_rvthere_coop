import * as THREE from 'three';
import { BAND, CORNICE, brick, cutOut, face, floor, halo, label, mould, pour, quad, rod, sheet, soft, turned, type Pen } from './walkShapes';
import type { Cell } from './walkPaint';

// Stone fronts of the Paris kind, built in code. The wall stands at z = WALL; the pavement's y is 0.

export const WALL = -3;
export const GROUND_TOP = 3.45;
export const FIRST_TOP = 6.45;

export interface Hole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  // The top is a half circle standing on y1.
  arch?: boolean;
}

// The rectangles of [x0,x1]×[y0,y1] that no hole covers.
function around(x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[]): [number, number, number, number][] {
  const cuts = (from: number, to: number, ends: number[]) => [...new Set([from, to, ...ends.filter((v) => v > from && v < to)])].sort((a, b) => a - b);
  const top = (h: Hole) => (h.arch ? h.y1 + (h.x1 - h.x0) / 2 : h.y1);
  const xs = cuts(x0, x1, holes.flatMap((h) => [h.x0, h.x1]));
  const ys = cuts(y0, y1, holes.flatMap((h) => [h.y0, top(h)]));
  const out: [number, number, number, number][] = [];
  for (let j = 1; j < ys.length; j++) {
    let run: [number, number, number, number] | null = null;
    for (let i = 1; i < xs.length; i++) {
      const [cx, cy] = [(xs[i - 1]! + xs[i]!) / 2, (ys[j - 1]! + ys[j]!) / 2];
      if (holes.some((h) => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < top(h))) run = null;
      else if (run) run[1] = xs[i]!;
      else out.push((run = [xs[i - 1]!, xs[i]!, ys[j - 1]!, ys[j]!]));
    }
  }
  return out;
}

// A wall with its openings: the face, the depth of each opening and the spandrels of the arched ones.
export function wall(pen: Pen, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[], colour: number, z = WALL, depth = 0.24): void {
  for (const [a, b, c, d] of around(x0, x1, y0, y1, holes)) face(pen, pen.s.stone, a, b, c, d, z, colour);
  for (const h of holes) {
    if (h.x1 <= x0 || h.x0 >= x1 || h.y0 >= y1 || h.y1 <= y0) continue;
    const back = z - depth;
    quad(pen, pen.s.stone, [h.x0, h.y0, z], [h.x0, h.y0, back], [h.x0, h.y1, back], [h.x0, h.y1, z], colour, 0.8);
    quad(pen, pen.s.stone, [h.x1, h.y0, back], [h.x1, h.y0, z], [h.x1, h.y1, z], [h.x1, h.y1, back], colour);
    if (h.y0 > y0 + 0.02) quad(pen, pen.s.stone, [h.x0, h.y0, z], [h.x1, h.y0, z], [h.x1, h.y0, back], [h.x0, h.y0, back], colour);
    if (!h.arch) {
      quad(pen, pen.s.stone, [h.x0, h.y1, back], [h.x1, h.y1, back], [h.x1, h.y1, z], [h.x0, h.y1, z], colour, 0.7);
      continue;
    }
    const r = (h.x1 - h.x0) / 2;
    const cx = h.x0 + r;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
      const at = (a: number, k: number): [number, number] => [cx - Math.cos(a) * k, h.y1 + Math.sin(a) * k];
      const [ax, ay] = at(p, r);
      const [bx, by] = at(q, r);
      quad(pen, pen.s.stone, [ax, ay, z], [bx, by, z], [bx, h.y1 + r, z], [ax, h.y1 + r, z], colour);
      quad(pen, pen.s.stone, [ax, ay, back], [bx, by, back], [bx, by, z], [ax, ay, z], colour, 0.75);
      // The stones of the arch, proud of the wall, every other one a shade darker.
      const [cx0, cy0] = at(p, r + 0.2);
      const [cx1, cy1] = at(q, r + 0.2);
      quad(pen, pen.s.stone, [ax, ay, z + 0.035], [bx, by, z + 0.035], [cx1, cy1, z + 0.035], [cx0, cy0, z + 0.035], colour, i % 2 ? 0.93 : 1.08);
    }
  }
}

const shade = (colour: number, k: number): number => new THREE.Color(colour).multiplyScalar(k).getHex();

// The ground floor's cut stone: deep level joints and the upright ones between, on a plinth.
export function rustic(pen: Pen, x0: number, x1: number, holes: readonly Hole[], colour: number, z = WALL): void {
  const line = shade(colour, 0.56);
  const lip = shade(colour, 1.12);
  let row = 0;
  for (let y = 0.45; y < GROUND_TOP - 0.2; y += 0.42, row++) {
    for (const [a, b] of around(x0, x1, y, y + 0.03, holes)) {
      brick(pen, a, b, y, y + 0.03, z - 0.01, z + 0.006, line);
      brick(pen, a, b, y - 0.018, y, z - 0.01, z + 0.014, lip);
    }
    for (let x = x0 + (row % 2 ? 0.8 : 0.25); x < x1 - 0.1; x += 1.15) {
      if (holes.some((h) => x > h.x0 - 0.25 && x < h.x1 + 0.25 && y + 0.42 > h.y0 && y < h.y1 + 0.9)) continue;
      brick(pen, x, x + 0.022, y + 0.03, Math.min(y + 0.42, GROUND_TOP - 0.1), z - 0.01, z + 0.007, line);
    }
  }
  for (const [a, b] of around(x0, x1, 0.02, 0.32, holes)) soft(pen, pen.s.stone, (a + b) / 2, 0.22, z + 0.02, b - a, 0.44, 0.1, shade(colour, 0.78), { radius: 0.02 });
}

// A flat pilaster with its base and capital, from y0 to y1.
export function pilaster(pen: Pen, x: number, y0: number, y1: number, colour: number, w = 0.34, z = WALL): void {
  soft(pen, pen.s.stone, x, (y0 + y1) / 2, z + 0.03, w, y1 - y0, 0.11, colour, { radius: 0.02 });
  brick(pen, x - w / 2 + 0.09, x + w / 2 - 0.09, y0 + 0.3, y1 - 0.3, z + 0.08, z + 0.098, shade(colour, 1.08), pen.s.stone);
  for (const [y, h] of [[y0 + 0.1, 0.2], [y1 - 0.08, 0.1], [y1 - 0.2, 0.06]] as const) soft(pen, pen.s.stone, x, y, z + 0.055, w + 0.1, h, 0.15, colour, { radius: 0.025 });
}

// The quoins at the end of a house.
export function quoins(pen: Pen, x: number, y0: number, y1: number, colour: number, z = WALL): void {
  for (let y = y0, i = 0; y < y1 - 0.2; y += 0.36, i++) soft(pen, pen.s.stone, x + (i % 2 ? 0.02 : -0.02), y + 0.18, z + 0.01, i % 2 ? 0.34 : 0.48, 0.32, 0.08, shade(colour, 1.05), { radius: 0.025 });
}

export interface WindowStyle {
  lit?: boolean;
  shutters?: 'open' | 'closed' | 'ajar';
  shutter?: number;
  keystone?: boolean;
}

const WOOD_WHITE = 0xd8d4ca;

// A folding shutter with its louvres, from x0 to x1.
function shutter(pen: Pen, x0: number, x1: number, y0: number, y1: number, z: number, colour: number): void {
  soft(pen, pen.s.solid, (x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, 0.04, colour, { radius: 0.012 });
  for (let y = y0 + 0.12; y < y1 - 0.08; y += 0.1) quad(pen, pen.s.solid, [x0 + 0.05, y, z + 0.04], [x1 - 0.05, y, z + 0.04], [x1 - 0.05, y + 0.07, z + 0.022], [x0 + 0.05, y + 0.07, z + 0.022], colour, 1.15);
  brick(pen, x0 + 0.02, x1 - 0.02, (y0 + y1) / 2 - 0.04, (y0 + y1) / 2 + 0.04, z, z + 0.048, shade(colour, 0.9));
}

// The panes of a lit or a dark room, set back in the opening.
function glazing(pen: Pen, x0: number, x1: number, y0: number, y1: number, z: number, lit: boolean, seed: number): void {
  const back = z - 0.2;
  if (lit) {
    pane(pen, x0, x1, y0, y1, back, [0xd98a48, 0xffd394]);
    halo(pen, (x0 + x1) / 2, (y0 + y1) / 2, z + 0.12, (x1 - x0) * 2.4, (y1 - y0) * 1.7, 0x6a3a12);
  } else pane(pen, x0, x1, y0, y1, back, seed % 2 ? [0x26324e, 0x8ea3c8] : [0x2d3654, 0xb59aa6]);
  // Curtains drawn back in folds.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x0 : x1;
    const wide = (x1 - x0) * 0.3;
    sheet(pen, lit ? pen.s.glow : pen.s.solid, 8, 6, (u, v) => {
      const gather = 1 - 0.55 * Math.sin(Math.max(0, 1 - Math.abs(v - 0.42) * 2.2) * 1.4);
      const x = edge - side * u * wide * gather;
      return side < 0 ? [x, y0 + v * (y1 - y0), back + 0.02 + Math.sin(u * 19) * 0.012] : [edge + (1 - u) * -wide * gather, y0 + v * (y1 - y0), back + 0.02 + Math.sin(u * 19) * 0.012];
    }, (u) => (lit ? (Math.sin(u * 19) > 0 ? 0xf6dcae : 0xd9ab78) : Math.sin(u * 19) > 0 ? 0xaeb4c4 : 0x8b91a6));
  }
}

// A sheet of glass seen from outside: darker low down, a slant of sky across it.
function pane(pen: Pen, x0: number, x1: number, y0: number, y1: number, z: number, [low, high]: readonly [number, number]): void {
  sheet(pen, pen.s.glow, 4, 6, (u, v) => [x0 + u * (x1 - x0), y0 + v * (y1 - y0), z], (u, v) => new THREE.Color(low).lerp(new THREE.Color(high), Math.min(1, v * 0.75 + (u + v > 1.05 && u + v < 1.4 ? 0.3 : 0))).getHex());
}

// A tall French window in its opening: stone frame, sill, hood, painted mullions, curtains and shutters.
export function frenchWindow(pen: Pen, cx: number, y0: number, w: number, h: number, stone: number, style: WindowStyle = {}, z = WALL): void {
  const [x0, x1, y1] = [cx - w / 2, cx + w / 2, y0 + h];
  const trim = shade(stone, 1.08);
  for (const x of [x0 - 0.07, x1 + 0.07]) soft(pen, pen.s.stone, x, (y0 + y1) / 2, z + 0.01, 0.14, h, 0.09, trim, { radius: 0.025 });
  mould(pen, x0 - 0.16, x1 + 0.16, y1, z, [[0, 0], [0.05, 0.02], [0.05, 0.15], [0, 0.17]], trim);
  mould(pen, x0 - 0.22, x1 + 0.22, y1 + 0.24, z, [[0, 0], [0.08, 0.03], [0.15, 0.09], [0.15, 0.13], [0, 0.16]], trim);
  if (style.keystone) soft(pen, pen.s.stone, cx, y1 + 0.13, z + 0.07, 0.2, 0.3, 0.1, trim, { radius: 0.04 });
  soft(pen, pen.s.stone, cx, y0 - 0.06, z + 0.06, w + 0.34, 0.12, 0.18, trim, { radius: 0.03 });
  const colour = style.shutter ?? 0xa9b4b6;
  if (style.shutters === 'closed') {
    shutter(pen, x0 + 0.01, cx - 0.01, y0 + 0.01, y1 - 0.01, z - 0.05, colour);
    shutter(pen, cx + 0.01, x1 - 0.01, y0 + 0.01, y1 - 0.01, z - 0.05, colour);
    return;
  }
  glazing(pen, x0, x1, y0, y1, z, style.lit === true, Math.round(cx * 7 + y0));
  const front = z - 0.13;
  const frame = style.lit ? 0xb9a58c : WOOD_WHITE;
  const bar = (a: number, b: number, c: number, d: number) => brick(pen, a, b, c, d, front, front + 0.035, frame);
  bar(x0, x0 + 0.07, y0, y1);
  bar(x1 - 0.07, x1, y0, y1);
  bar(cx - 0.05, cx + 0.05, y0, y1);
  bar(x0, x1, y0, y0 + 0.14);
  bar(x0, x1, y1 - 0.07, y1);
  bar(x0, x1, y1 - h * 0.22, y1 - h * 0.22 + 0.06);
  for (const k of [0.27, 0.52]) bar(x0, x1, y0 + h * k, y0 + h * k + 0.03);
  if (style.shutters === 'open') for (const [a, b] of [[x0 - w * 0.5 - 0.15, x0 - 0.15], [x1 + 0.15, x1 + w * 0.5 + 0.15]] as const) shutter(pen, a, b, y0 + 0.02, y1 - 0.02, z + 0.07, colour);
  if (style.shutters === 'ajar') shutter(pen, x1 - w * 0.47, x1 - 0.01, y0 + 0.01, y1 - 0.01, z - 0.04, colour);
}

// An iron balcony: the stone slab on its consoles, the scrolled rail in front and at the sides.
export function balcony(pen: Pen, x0: number, x1: number, y: number, stone: number, out = 0.36, z = WALL): void {
  soft(pen, pen.s.stone, (x0 + x1) / 2, y - 0.07, z + out / 2, x1 - x0, 0.13, out, shade(stone, 1.06), { radius: 0.04 });
  for (let x = x0 + 0.18, n = Math.max(1, Math.round((x1 - x0 - 0.36) / 1.2)), i = 0; i <= n; i++) {
    const at = x + ((x1 - x0 - 0.36) * i) / n;
    const console = new THREE.Shape();
    console.moveTo(0, 0);
    console.lineTo(out - 0.06, 0);
    console.bezierCurveTo(out - 0.02, -0.1, 0.16, -0.08, 0.13, -0.2);
    console.bezierCurveTo(0.11, -0.3, 0.06, -0.3, 0, -0.34);
    cutOut(pen, pen.s.stone, console, 0.13, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(at, y - 0.13, z), stone);
  }
  const front = z + out - 0.02;
  label(pen, 'rail', x0 + 0.02, x1 - 0.02, y, y + 0.78, front, { repeat: 0.72 });
  for (const x of [x0 + 0.02, x1 - 0.02]) rod(pen, pen.s.solid, [x, y + 0.02, z + 0.01], [x, y + 0.77, front], 0.012, 0x1d222b, 4);
  rod(pen, pen.s.solid, [x0, y + 0.8, front], [x1, y + 0.8, front], 0.028, 0x1d222b, 6);
}

// A zinc mansard from `y` with a dormer or two, then the chimneys.
export function mansard(pen: Pen, x0: number, x1: number, y: number, stone: number, dormers: readonly number[], z = WALL): void {
  mould(pen, x0, x1, y - 0.28, z, CORNICE, shade(stone, 1.05));
  const zinc = 0x7d8ea3;
  quad(pen, pen.s.solid, [x0, y, z], [x1, y, z], [x1, y + 1.55, z - 0.6], [x0, y + 1.55, z - 0.6], zinc);
  for (let x = x0 + 0.02; x < x1; x += 0.55) rod(pen, pen.s.solid, [x, y + 0.02, z + 0.012], [x, y + 1.55, z - 0.585], 0.018, 0x97a6b8, 4);
  rod(pen, pen.s.solid, [x0, y + 1.57, z - 0.6], [x1, y + 1.57, z - 0.6], 0.05, 0x8fa0b4);
  for (const x of dormers) {
    soft(pen, pen.s.stone, x, y + 0.6, z - 0.12, 0.92, 1.1, 0.2, shade(stone, 1.05), { radius: 0.03 });
    pane(pen, x - 0.3, x + 0.3, y + 0.18, y + 0.98, z - 0.012, [0x2a3654, 0x9fb0d0]);
    brick(pen, x - 0.025, x + 0.025, y + 0.18, y + 0.98, z - 0.012, z + 0.004, WOOD_WHITE);
    brick(pen, x - 0.3, x + 0.3, y + 0.62, y + 0.66, z - 0.012, z + 0.004, WOOD_WHITE);
    const cap = new THREE.Shape();
    cap.moveTo(-0.56, 0);
    cap.quadraticCurveTo(0, 0.5, 0.56, 0);
    cap.lineTo(-0.56, 0);
    cutOut(pen, pen.s.solid, cap, 0.34, new THREE.Matrix4().makeTranslation(x, y + 1.14, z - 0.1), zinc);
  }
}

export function chimney(pen: Pen, x: number, y: number, z: number, w = 0.8): void {
  soft(pen, pen.s.stone, x, y + 0.4, z, w, 0.9, 0.3, 0xb9876a, { radius: 0.03 });
  soft(pen, pen.s.stone, x, y + 0.87, z, w + 0.1, 0.09, 0.38, 0xc9b59c, { radius: 0.02 });
  for (let i = 0, n = Math.floor(w / 0.22); i < n; i++) turned(pen, pen.s.solid, x - w / 2 + 0.15 + i * 0.22, y + 0.9, z, [[0.075, 0], [0.06, 0.16], [0.085, 0.2], [0.05, 0.34], [0, 0.34]], 0xc2704c, 7);
}

export interface Awning {
  colour: number;
  stripe?: number;
}

// The cloth over a shop window, sloping out from the fascia, with its scalloped edge.
export function awning(pen: Pen, x0: number, x1: number, y: number, look: Awning, z = WALL): void {
  const n = Math.round((x1 - x0) / 0.28);
  const out = 0.36;
  const drop = 0.18;
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const colour = i % 2 && look.stripe !== undefined ? look.stripe : look.colour;
    const mid = (a + b) / 2;
    quad(pen, pen.s.solid, [a, y - drop, z + out], [b, y - drop, z + out], [b, y + 0.04, z + 0.08], [a, y + 0.04, z + 0.08], colour, 1.05);
    quad(pen, pen.s.solid, [a, y + 0.04, z + 0.08], [b, y + 0.04, z + 0.08], [b, y - drop, z + out], [a, y - drop, z + out], colour, 0.55);
    quad(pen, pen.s.solid, [a, y - drop - 0.08, z + out + 0.005], [mid, y - drop - 0.087, z + out + 0.005], [b, y - drop, z + out + 0.005], [a, y - drop, z + out + 0.005], colour);
    quad(pen, pen.s.solid, [mid, y - drop - 0.087, z + out + 0.005], [b, y - drop - 0.08, z + out + 0.005], [b, y - drop, z + out + 0.005], [mid, y - drop - 0.087, z + out + 0.005], colour);
  }
  rod(pen, pen.s.solid, [x0, y - drop, z + out], [x1, y - drop, z + out], 0.015, 0x20242c, 4);
}

export type Trade = 'bakery' | 'flowers' | 'books' | 'cafe';

const SIGNS: Record<Trade, Cell> = { bakery: 'Boulangerie', flowers: 'Fleurs', books: 'Librairie', cafe: 'Café' };

// What a fixed random looks like: the same for the same place.
export const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function blob(pen: Pen, x: number, y: number, z: number, rx: number, ry: number, rz: number, colour: number, surface = pen.s.solid): void {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  pour(pen, surface, geometry, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(x * 3, y * 5, 0)), new THREE.Vector3(rx, ry, rz)), colour);
}

export function bouquet(pen: Pen, x: number, y: number, z: number, size: number, seed: number): void {
  const colours = [0xd9466a, 0xf2b63c, 0xf4ede2, 0x9c5bb0, 0xe8705a];
  turned(pen, pen.s.solid, x, y, z, [[size * 0.45, 0], [size * 0.62, size * 1.1], [size * 0.56, size * 1.15], [0, size * 1.1]], 0x7f8e96, 9);
  const petals = colours[Math.floor(noise(seed) * colours.length)]!;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const r = size * (0.2 + noise(seed + i) * 0.85);
    blob(pen, x + Math.cos(a) * r, y + size * (1.35 + noise(seed + i + 40) * 0.8), z + Math.sin(a) * r * 0.5, size * 0.28, size * 0.24, size * 0.28, i % 3 ? petals : 0x4f7a46);
  }
}

// What stands inside, in the lamp's light: shelves and goods under the framed picture.
function goods(pen: Pen, trade: Trade, x0: number, x1: number, z: number): void {
  const g = pen.s.glow;
  if (trade === 'bakery') {
    for (const y of [0.55]) brick(pen, x0, x1, y, y + 0.05, z - 0.35, z - 0.02, 0x9a6638, g);
    for (let x = x0 + 0.16, i = 0; x < x1 - 0.12; x += 0.21, i++) {
      if (i % 5 === 4) {
        for (let k = 0; k < 4; k++) rod(pen, g, [x + (k - 1.5) * 0.05, 0.6, z - 0.14], [x + (k - 1.5) * 0.11, 0.84 + noise(i + k) * 0.07, z - 0.18], 0.026, 0xdca255, 6);
        turned(pen, g, x, 0.6, z - 0.14, [[0.09, 0], [0.11, 0.14], [0, 0.14]], 0x8a5a30, 9);
      } else {
        blob(pen, x, 0.66, z - 0.1 - noise(i) * 0.1, 0.1, 0.07, 0.08, [0xd9a056, 0xc98a44, 0xe3b56c][i % 3]!, g);
        blob(pen, x + 0.05, 0.65, z - 0.2, 0.09, 0.06, 0.08, 0xbe7c3a, g);
      }
    }
  } else if (trade === 'flowers') {
    for (let x = x0 + 0.2, i = 0; x < x1 - 0.15; x += 0.34, i++) bouquet(pen, x, 0.36 + (i % 2) * 0.12, z - 0.14, 0.12 + noise(i) * 0.025, i * 3);
  } else if (trade === 'books') {
    for (const y of [0.56]) {
      brick(pen, x0, x1, y - 0.04, y, z - 0.34, z - 0.04, 0x7a4f30, g);
      for (let x = x0 + 0.06, i = 0; x < x1 - 0.1; i++) {
        const w = 0.035 + noise(i * 3 + y) * 0.04;
        const h = 0.2 + noise(i * 5 + y) * 0.09;
        brick(pen, x, x + w, y, y + h, z - 0.3, z - 0.12, [0x9c3b35, 0x2f5a78, 0x3f6b4a, 0xd6b36a, 0x6d4a7a, 0xe6dcc6][i % 6]!, g);
        x += w + (i % 7 === 6 ? 0.14 : 0.004);
      }
    }
  } else {
    brick(pen, x0, x1, 0.5, 0.95, z - 0.4, z - 0.2, 0x6b3f28, g);
    brick(pen, x0, x1, 0.95, 1.0, z - 0.42, z - 0.16, 0xd9b98a, g);
    for (let x = x0 + 0.2, i = 0; x < x1 - 0.1; x += 0.3, i++) {
      if (i % 3 === 0) soft(pen, g, x, 1.13, z - 0.28, 0.2, 0.24, 0.14, 0xb8bec4, { radius: 0.04 });
      else turned(pen, g, x, 1.0, z - 0.28, [[0.035, 0], [0.05, 0.09], [0, 0.09]], 0xf0e8da, 8);
    }
  }
}

// A wooden shopfront: piers, the fascia with its name, the window bay with room for a framed picture, and the door.
export function shopHoles(x0: number, x1: number, door: 'left' | 'right' | 'none'): { window: Hole; door: Hole | null } {
  const doorW = door === 'none' ? 0 : 0.95;
  const [w0, w1] = door === 'left' ? [x0 + 0.2 + doorW + 0.16, x1 - 0.2] : [x0 + 0.2, x1 - 0.2 - doorW - (doorW ? 0.16 : 0)];
  const [a, b] = door === 'left' ? [x0 + 0.2, x0 + 0.2 + doorW] : [x1 - 0.2 - doorW, x1 - 0.2];
  return { window: { x0: w0, x1: w1, y0: 0.5, y1: 2.67 }, door: doorW ? { x0: a, x1: b, y0: 0, y1: 2.67 } : null };
}

export function shopfront(pen: Pen, x0: number, x1: number, paint: number, trade: Trade, options: { door: 'left' | 'right' | 'none'; cloth?: Awning; z?: number }): void {
  const z = options.z ?? WALL;
  const front = z + 0.16;
  const holes = shopHoles(x0, x1, options.door);
  const [w0, w1] = [holes.window.x0, holes.window.x1];
  const doorW = holes.door ? 0.95 : 0;
  const light = shade(paint, 1.35);
  const piers = [x0 + 0.1, x1 - 0.1];
  if (doorW) piers.push(options.door === 'left' ? w0 - 0.08 : w1 + 0.08);
  for (const x of piers) {
    soft(pen, pen.s.solid, x, 1.33, front - 0.06, 0.2, 2.66, 0.14, paint, { radius: 0.025 });
    brick(pen, x - 0.05, x + 0.05, 0.62, 2.3, front - 0.02, front + 0.022, light);
    soft(pen, pen.s.solid, x, 0.2, front - 0.04, 0.26, 0.4, 0.18, shade(paint, 0.75), { radius: 0.025 });
    soft(pen, pen.s.solid, x, 2.52, front - 0.02, 0.24, 0.2, 0.2, paint, { radius: 0.05 });
  }
  // The fascia and its cornice.
  soft(pen, pen.s.solid, (x0 + x1) / 2, 2.93, front - 0.05, x1 - x0, 0.52, 0.16, paint, { radius: 0.02 });
  brick(pen, x0 + 0.14, x1 - 0.14, 2.73, 2.75, front, front + 0.042, 0xc9a662);
  brick(pen, x0 + 0.14, x1 - 0.14, 3.11, 3.13, front, front + 0.042, 0xc9a662);
  mould(pen, x0 - 0.04, x1 + 0.04, 3.19, z, [[0.16, 0], [0.24, 0.05], [0.27, 0.11], [0, 0.14]], paint, pen.s.solid);
  const half = Math.min(1.5, (x1 - x0) / 2 - 0.3);
  label(pen, SIGNS[trade], (x0 + x1) / 2 - half, (x0 + x1) / 2 + half, 2.74, 3.12, front + 0.046, { gain: 1.25 });
  // The window: a panelled base, the bright room, thin painted bars over it and the glass.
  soft(pen, pen.s.solid, (w0 + w1) / 2, 0.26, front - 0.08, w1 - w0, 0.52, 0.12, paint, { radius: 0.02 });
  const panels = Math.max(1, Math.round((w1 - w0) / 0.9));
  for (let i = 0; i < panels; i++) {
    const a = w0 + ((w1 - w0) * i) / panels + 0.1;
    const b = w0 + ((w1 - w0) * (i + 1)) / panels - 0.1;
    soft(pen, pen.s.solid, (a + b) / 2, 0.27, front - 0.01, b - a, 0.3, 0.03, light, { radius: 0.012 });
  }
  const back = z - 0.235;
  const room = trade === 'books' ? [0xc98a52, 0xffd9a0] : trade === 'flowers' ? [0x9fae88, 0xf6dfb0] : [0xc77e44, 0xffd79a];
  sheet(pen, pen.s.glow, 8, 6, (u, v) => [w0 + u * (w1 - w0), 0.5 + v * 2.17, back], (u, v) => new THREE.Color(room[0]).lerp(new THREE.Color(room[1]), Math.max(0, v - Math.abs(u - 0.5) * 0.5)).getHex());
  goods(pen, trade, w0 + 0.05, w1 - 0.05, z + 0.1);
  for (const x of [w0 + 0.035, w1 - 0.035]) brick(pen, x - 0.035, x + 0.035, 0.5, 2.67, front - 0.04, front, paint);
  brick(pen, w0, w1, 2.62, 2.67, front - 0.04, front, paint);
  face(pen, pen.s.glass, w0, w1, 0.52, 2.65, front - 0.015, 0xbcd4ee, undefined, 2);
  quad(pen, pen.s.soft, [w0 + 0.1, 0.6, front - 0.005], [w0 + 0.8, 0.6, front - 0.005], [w1 - 0.1, 2.6, front - 0.005], [w1 - 0.9, 2.6, front - 0.005], 0x161d2c);
  if (doorW) {
    const [a, b] = [holes.door!.x0, holes.door!.x1];
    soft(pen, pen.s.solid, (a + b) / 2, 0.5, z + 0.04, b - a, 1.0, 0.08, shade(paint, 0.9), { radius: 0.02 });
    soft(pen, pen.s.solid, (a + b) / 2, 0.5, z + 0.09, b - a - 0.3, 0.66, 0.03, light, { radius: 0.012 });
    pane(pen, a + 0.12, b - 0.12, 1.06, 2.42, z + 0.21, [room[0]!, room[1]!]);
    for (const x of [a + 0.06, b - 0.06]) brick(pen, x - 0.06, x + 0.06, 1.0, 2.67, z + 0.01, z + 0.08, paint);
    brick(pen, a, b, 2.42, 2.67, z + 0.01, z + 0.075, paint);
    brick(pen, a, b, 1.66, 1.72, z + 0.01, z + 0.06, paint);
    rod(pen, pen.s.solid, [a + 0.17, 1.02, z + 0.14], [a + 0.17, 1.34, z + 0.14], 0.022, 0xd8b25a);
    soft(pen, pen.s.stone, (a + b) / 2, 0.05, z + 0.2, b - a + 0.16, 0.1, 0.32, 0xb9ab97, { radius: 0.02 });
  }
  if (options.cloth) awning(pen, x0 + 0.14, x1 - 0.14, 2.7, options.cloth, front);
  halo(pen, (w0 + w1) / 2, 0.02, z + 0.9, (w1 - w0) * 1.7, 2.0, 0x7a4a18, true);
}

// A tall carriage door under a stone arch, painted, with its panels, brass and the iron fan above.
export function carriageDoor(pen: Pen, cx: number, paint: number, stone: number, z = WALL): Hole {
  const w = 1.6;
  const back = z - 0.2;
  const spring = 2.35;
  for (const side of [-1, 1]) {
    const x = cx + side * (w / 4);
    soft(pen, pen.s.solid, x, spring / 2, back, w / 2 - 0.02, spring, 0.08, paint, { radius: 0.015 });
    for (const [y, h] of [[0.42, 0.55], [1.2, 0.78], [2.0, 0.55]] as const) {
      soft(pen, pen.s.solid, x, y, back + 0.05, w / 2 - 0.24, h, 0.05, shade(paint, 1.2), { radius: 0.025 });
      soft(pen, pen.s.solid, x, y, back + 0.08, w / 2 - 0.42, h - 0.2, 0.03, paint, { radius: 0.012 });
    }
    turned(pen, pen.s.solid, cx + side * 0.1, 1.2, back + 0.13, [[0, -0.045], [0.045, -0.02], [0.05, 0.02], [0, 0.045]], 0xe0b964, 8);
  }
  soft(pen, pen.s.solid, cx, spring + 0.04, back + 0.04, w, 0.13, 0.12, shade(paint, 0.9), { radius: 0.02 });
  pane(pen, cx - w / 2, cx + w / 2, spring + 0.1, spring + w / 2 + 0.1, back - 0.02, [0x39405c, 0x8b8aa8]);
  label(pen, 'fan', cx - w / 2, cx + w / 2, spring + 0.1, spring + 0.1 + w / 2, back + 0.01);
  soft(pen, pen.s.stone, cx, spring + w / 2 + 0.1, z + 0.08, 0.24, 0.34, 0.12, shade(stone, 1.1), { radius: 0.05 });
  soft(pen, pen.s.stone, cx, 0.04, z + 0.12, w + 0.3, 0.08, 0.4, 0xb9ab97, { radius: 0.02 });
  return { x0: cx - w / 2, x1: cx + w / 2, y0: 0, y1: spring, arch: true };
}

// The wall of a whole side street's end: the far roofs seen through the gap, in the haze of the morning.
export function farRoofs(pen: Pen, x0: number, x1: number): void {
  floor(pen, pen.s.paving, x0 - 9, x1 + 9, -16, WALL - 0.01, -0.004, 0x9a98a6, undefined, 1.5);
  for (const [z, base, tone, windows] of [[-9, 3.1, 0xa89db4, true], [-13, 4.6, 0xb0a6c2, false]] as const) {
    let x = x0 - 8;
    let i = 0;
    while (x < x1 + 8) {
      const w = 1.5 + noise(i + z) * 1.6;
      const h = base + noise(i * 7 + z) * 1.1;
      face(pen, pen.s.glow, x, x + w, 0, h, z, shade(tone, 0.92 + noise(i * 3) * 0.16), 1, 8);
      quad(pen, pen.s.glow, [x, h, z + 0.01], [x + w, h, z + 0.01], [x + w - 0.22, h + 0.55, z + 0.01], [x + 0.22, h + 0.55, z + 0.01], 0x7c86a8);
      for (let k = 0; k < 3; k++) if (noise(i * 11 + k + z) > 0.45) face(pen, pen.s.glow, x + 0.2 + k * (w / 3.4), x + 0.34 + k * (w / 3.4), h + 0.4, h + 0.75 + noise(k + i) * 0.25, z + 0.02, 0x9a6f78, 1, 8);
      if (windows) {
        for (let y = 0.5; y < h - 0.5; y += 0.85) for (let a = x + 0.22; a < x + w - 0.35; a += 0.55) face(pen, pen.s.glow, a, a + 0.24, y, y + 0.48, z + 0.02, noise(a * 9 + y) > 0.86 ? 0xffd08a : 0x7b7896, 1, 8);
        face(pen, pen.s.glow, x + w / 2 - 0.3, x + w / 2 + 0.3, h + 0.08, h + 0.45, z + 0.03, 0xc2bacb, 1, 8);
        face(pen, pen.s.glow, x + w / 2 - 0.15, x + w / 2 + 0.15, h + 0.14, h + 0.36, z + 0.04, 0x5d6488, 1, 8);
      }
      x += w + 0.02;
      i++;
    }
  }
  halo(pen, (x0 + x1) / 2, 1.4, -8.6, (x1 - x0) * 2.4, 3.6, 0x3a2012);
}
