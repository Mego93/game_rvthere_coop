import * as THREE from 'three';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { boundsOf, pourModel } from '../terminal/terminalModels';
import { at, createPen, createPour, cutOut, GLOW, HomewardBatch, PLAIN, pour, rod, sheet, soft, turned, type Brush, type LightFn, type Surface } from './homewardKit';

// What stands still in the cabin: the wall with its six windows, the bins, the seats, the belly under the floor and the night around the hull.

export const CABIN = {
  wall: -0.9,
  ceiling: 2.62,
  pitch: 1.35,
  // The seats' middles, left to right.
  seats: [-3.5, -2.15, -0.8, 0.55, 1.9, 3.25],
  // Each window stands a little ahead of its seat, so that no head covers its middle.
  windowOffset: 0.55,
  windowY: 1.43,
  windowW: 1.15,
  windowH: 1.35,
  // The half of the pair of seats the friend sits on.
  seatZ: 0.22,
  end: 9,
} as const;

export const WINDOW_X: readonly number[] = CABIN.seats.map((x) => x + CABIN.windowOffset);

// Inside which the night never dims.
export const SKY: Surface = { key: 'sky', kind: 'glow', map: null };
const TRIM: Surface = { key: 'trim', kind: 'baked', map: null, doubleSide: true };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Warm from the strip under the bins and from above, darker toward the floor's corners; the belly is in a cool dusk.
export const cabinLight: LightFn = (p, n) => {
  if (p.y < -0.12) {
    const k = 0.34 + 0.2 * Math.max(0, n.z) + 0.16 * Math.max(0, n.y);
    return [k * 0.82, k * 0.86, k * 1.05];
  }
  if (p.y > CABIN.ceiling + 0.2) return [0.36, 0.34, 0.42];
  const wall = Math.abs(n.z) > 0.5 && p.z < -0.6;
  const up = Math.max(0, n.y);
  const front = Math.max(0, n.z);
  let k = 0.5 + 0.26 * up + 0.2 * front + 0.12 * smooth(0.2, 2.2, p.y);
  const strip = wall ? smooth(1.45, 2.14, p.y) * 0.34 : 0;
  k += strip - (wall ? 0.16 * (1 - smooth(0, 0.9, p.y)) : 0);
  return [k * (1.02 + strip * 0.2), k * 0.95, k * (0.89 - strip * 0.12)];
};

// The window's edge: a superellipse, t from 0 to 1 round it.
export function windowPoint(t: number, grow = 0): [number, number] {
  const a = t * Math.PI * 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const power = 2 / 3.8;
  return [Math.sign(c) * Math.abs(c) ** power * (CABIN.windowW / 2 + grow), Math.sign(s) * Math.abs(s) ** power * (CABIN.windowH / 2 + grow)];
}

const WALL = 0xe9dfce;
const WAINSCOT = 0xb9a48c;
const TOP = CABIN.ceiling + 0.02;

// The wall round one window, from its edge out to the cell of the wall it stands in.
function windowCell(pen: Brush, cx: number): void {
  const half = CABIN.pitch / 2;
  const angles = new Set<number>();
  for (let i = 0; i < 72; i++) angles.add(i / 72);
  const corners: [number, number][] = [[half, TOP - CABIN.windowY], [-half, TOP - CABIN.windowY], [-half, -CABIN.windowY], [half, -CABIN.windowY]];
  const towards = (t: number) => {
    const [x, y] = windowPoint(t);
    return Math.atan2(y, x);
  };
  // The angle round the window that looks at each corner of the cell.
  for (const [x, y] of corners) {
    const wanted = Math.atan2(y, x);
    let [a, b] = [0, 1];
    for (let i = 0; i < 30; i++) {
      const m = (a + b) / 2;
      const found = (towards(m) + Math.PI * 2) % (Math.PI * 2);
      if (found < (wanted + Math.PI * 2) % (Math.PI * 2)) a = m;
      else b = m;
    }
    angles.add(a);
  }
  const ring = [...angles].sort((a, b) => a - b);
  ring.push(1);
  const rows = 8;
  sheet(pen, PLAIN, ring.length - 1, rows, (u, v) => {
    // Clockwise, so that the sheet faces the camera.
    const t = ring[ring.length - 1 - Math.round(u * (ring.length - 1))]!;
    const [ix, iy] = windowPoint(t);
    const reach = Math.min(half / Math.abs(ix || 1e-6), (iy > 0 ? TOP - CABIN.windowY : CABIN.windowY) / Math.abs(iy || 1e-6));
    const k = 1 + (reach - 1) * v;
    return [cx + ix * k, CABIN.windowY + iy * k, CABIN.wall];
  }, () => WALL);
}

function windows(pen: Brush): void {
  const half = CABIN.pitch / 2;
  const first = WINDOW_X[0]! - half;
  const last = WINDOW_X[WINDOW_X.length - 1]! + half;
  for (const [x0, x1] of [[-CABIN.end, first], [last, CABIN.end]] as const) sheet(pen, PLAIN, 6, 14, (u, v) => [x0 + (x1 - x0) * u, TOP * v, CABIN.wall], () => WALL);
  WINDOW_X.forEach((cx, i) => {
    windowCell(pen, cx);
    // The reveal, deep enough to read as a hole.
    sheet(pen, TRIM, 56, 1, (u, v) => {
      const [x, y] = windowPoint(u, -0.035 * v);
      return [cx + x, CABIN.windowY + y, CABIN.wall - 0.2 * v];
    }, (_u, v) => (v > 0.5 ? 0x8d8478 : 0xd8cebd));
    for (const [grow, radius, z, colour] of [[0.012, 0.05, CABIN.wall + 0.02, 0xfaf4e8], [0.075, 0.018, CABIN.wall + 0.005, 0xc9b9a2]] as const) {
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, k) => {
        const [x, y] = windowPoint(k / 40, grow);
        return new THREE.Vector3(cx + x, CABIN.windowY + y, z);
      }), true);
      pour(pen, TRIM, new THREE.TubeGeometry(curve, 72, radius, 8, true), new THREE.Matrix4(), colour);
    }
    // The blind, pulled almost all the way up, so that no head in a picture is hidden.
    const drop = [0.064, 0.055, 0.066, 0.052, 0.06, 0.065][i]!;
    const edge = CABIN.windowH / 2 - drop;
    const blind = new THREE.Shape();
    const points = Array.from({ length: 96 }, (_, k) => windowPoint(k / 96, -0.02)).filter(([, y]) => y >= edge);
    const widest = Math.max(...points.map(([x]) => Math.abs(x)));
    blind.moveTo(widest, edge);
    for (const [x, y] of points) blind.lineTo(x, y);
    blind.lineTo(-widest, edge);
    cutOut(pen, TRIM, blind, 0.05, at(cx, CABIN.windowY, CABIN.wall - 0.07), 0xe4d6bd, 0.012);
    soft(pen, PLAIN, cx, CABIN.windowY + edge + 0.014, CABIN.wall - 0.04, widest * 1.9, 0.028, 0.05, 0xc7b394, { radius: 0.012 });
  });
}

function wallDressing(pen: Brush): void {
  soft(pen, PLAIN, 0, 0.3, CABIN.wall + 0.02, CABIN.end * 2, 0.6, 0.06, WAINSCOT, { radius: 0.028 });
  rod(pen, PLAIN, [-CABIN.end, 0.62, CABIN.wall + 0.05], [CABIN.end, 0.62, CABIN.wall + 0.05], 0.028, 0xf4ecdd);
  rod(pen, PLAIN, [-CABIN.end, 0.16, CABIN.wall + 0.055], [CABIN.end, 0.16, CABIN.wall + 0.055], 0.012, 0x8d7862);
  for (const cx of WINDOW_X) {
    const x = cx - CABIN.pitch / 2;
    // A seam and a little vent between two windows.
    rod(pen, PLAIN, [x, 0.64, CABIN.wall + 0.004], [x, 2.14, CABIN.wall + 0.004], 0.008, 0xb8ab97);
  }
}

// The overhead bins, their doors and catches, the warm strip under them and the panel above.
function bins(pen: Brush): void {
  const profile = new THREE.Shape();
  // Drawn as (depth toward the camera, height).
  profile.moveTo(0, 2.2);
  profile.quadraticCurveTo(0.42, 2.14, 0.52, 2.3);
  profile.quadraticCurveTo(0.56, 2.5, 0.34, 2.6);
  profile.lineTo(0, 2.62);
  profile.closePath();
  const length = CABIN.end * 2;
  cutOut(pen, TRIM, profile, length, new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(0, 0, CABIN.wall), 0xf1e8d8, 0.015);
  for (let x = -CABIN.end + 0.4; x < CABIN.end; x += CABIN.pitch) {
    rod(pen, PLAIN, [x, 2.2, CABIN.wall + 0.34], [x, 2.32, CABIN.wall + 0.55], 0.01, 0xb3a692, 6);
    rod(pen, PLAIN, [x, 2.32, CABIN.wall + 0.55], [x, 2.55, CABIN.wall + 0.48], 0.01, 0xb3a692, 6);
    soft(pen, PLAIN, x + CABIN.pitch / 2, 2.3, CABIN.wall + 0.545, 0.2, 0.05, 0.05, 0x9a8b76, { radius: 0.022 });
  }
  soft(pen, GLOW, 0, 2.165, CABIN.wall + 0.12, length, 0.045, 0.1, 0xffd9a0, { radius: 0.02, smooth: 1 });
}

// The coved ceiling with its second light, the ducts above it and the hull's cut edge: the cabin reads as a slice of a tube.
function roof(pen: Brush): void {
  const length = CABIN.end * 2;
  // The cove: it rises from the bins and curves over toward the cut.
  sheet(pen, TRIM, 40, 8, (u, v) => [-CABIN.end + length * u, 2.6 + 0.36 * Math.sin((v * Math.PI) / 2), CABIN.wall + 0.02 + 1.0 * v * v], (_u, v) => (v > 0.7 ? 0xd9cfc0 : 0xeee5d4));
  soft(pen, GLOW, 0, 2.66, CABIN.wall + 0.09, length, 0.035, 0.05, 0x9fc4ff, { radius: 0.016, smooth: 1 });
  for (let x = -CABIN.end + 0.4; x < CABIN.end; x += CABIN.pitch) {
    rod(pen, PLAIN, [x, 2.66, CABIN.wall + 0.1], [x, 2.93, CABIN.wall + 0.55], 0.008, 0xbfb4a2, 6);
    soft(pen, GLOW, x + CABIN.pitch / 2, 2.84, CABIN.wall + 0.42, 0.16, 0.06, 0.1, 0xfff0cf, { radius: 0.028 });
  }
  soft(pen, PLAIN, 0, 3.0, 0.08, length, 0.09, 0.2, 0xcfc4b2, { radius: 0.04 });
  sheet(pen, PLAIN, 24, 2, (u, v) => [-CABIN.end + length * u, 2.66 + 0.74 * v, CABIN.wall - 0.05], (_u, v) => (v > 0.5 ? 0x4a4560 : 0x6a6076));
  for (let x = -CABIN.end + 0.3; x < CABIN.end; x += CABIN.pitch) soft(pen, PLAIN, x, 3.17, -0.55, 0.09, 0.3, 0.2, 0x9d94aa, { radius: 0.04 });
  rod(pen, PLAIN, [-CABIN.end, 3.18, -0.3], [CABIN.end, 3.18, -0.3], 0.1, 0x93a3bb, 12);
  rod(pen, PLAIN, [-CABIN.end, 3.09, 0.0], [CABIN.end, 3.09, 0.0], 0.03, 0xd9a262);
  rod(pen, PLAIN, [-CABIN.end, 3.31, -0.1], [CABIN.end, 3.31, -0.1], 0.022, 0x74b0a8);
  soft(pen, SKY, 0, 3.42, -0.3, length, 0.13, 1.5, 0x757c9e, { radius: 0.06 });
  soft(pen, SKY, 0, 3.495, -0.3, length, 0.04, 1.4, 0xc3c9e4, { radius: 0.018 });
  for (let x = -CABIN.end + 0.2; x < CABIN.end; x += 0.34) soft(pen, SKY, x, 3.42, 0.455, 0.035, 0.035, 0.02, 0xa9b0d0, { radius: 0.016, smooth: 1 });
}

const CASES = [0x8a3f3a, 0x2f6670, 0xc08a3e, 0x4b5a86, 0x5f7a4a, 0x6b4a6e, 0x9a5b3c, 0x36404f];

function suitcaseAt(pen: Brush, x: number, y: number, z: number, w: number, h: number, colour: number): void {
  soft(pen, PLAIN, x, y + h / 2, z, w, h, 0.4, colour, { radius: 0.09 });
  for (const off of [-0.22, 0.22]) soft(pen, PLAIN, x + off * w, y + h / 2, z, 0.05, h + 0.012, 0.415, 0x2b2624, { radius: 0.02, smooth: 1 });
  rod(pen, PLAIN, [x - 0.08, y + h, z + 0.05], [x - 0.08, y + h + 0.05, z + 0.05], 0.016, 0x2b2624, 6);
  rod(pen, PLAIN, [x + 0.08, y + h, z + 0.05], [x + 0.08, y + h + 0.05, z + 0.05], 0.016, 0x2b2624, 6);
  rod(pen, PLAIN, [x - 0.09, y + h + 0.05, z + 0.05], [x + 0.09, y + h + 0.05, z + 0.05], 0.018, 0x2b2624, 6);
}

// The floor's thickness with its little path lights, the hold with the bags, and the belly of the hull.
function belly(pen: Brush): void {
  const length = CABIN.end * 2;
  soft(pen, PLAIN, 0, -0.08, 0.05, length, 0.16, 2.1, 0x6e4a52, { radius: 0.05 });
  soft(pen, PLAIN, 0, -0.085, 1.09, length, 0.13, 0.06, 0xa9967f, { radius: 0.028 });
  for (let x = -CABIN.end + 0.2; x < CABIN.end; x += 0.46) soft(pen, GLOW, x, -0.08, 1.125, 0.09, 0.028, 0.02, 0x8fe0cf, { radius: 0.01, smooth: 1 });
  sheet(pen, PLAIN, 36, 3, (u, v) => [-CABIN.end + length * u, -1.14 + 1.0 * v, CABIN.wall], (_u, v) => (v > 0.5 ? 0x4d4652 : 0x3f3945));
  for (let x = -CABIN.end + 0.5; x < CABIN.end; x += CABIN.pitch) soft(pen, PLAIN, x, -0.64, CABIN.wall + 0.06, 0.08, 0.98, 0.1, 0x8a818e, { radius: 0.035 });
  // Bags, stacked as they were thrown in.
  let x = -7.6;
  for (let i = 0; x < 7.6; i++) {
    const w = 0.5 + ((i * 37) % 10) * 0.028;
    const h = 0.34 + ((i * 53) % 10) * 0.022;
    suitcaseAt(pen, x + w / 2, -1.14, -0.2 + ((i * 7) % 3) * 0.14, w, h, CASES[i % CASES.length]!);
    if (i % 3 === 1) suitcaseAt(pen, x + w / 2 + 0.05, -1.14 + h, -0.3, w * 0.75, 0.24, CASES[(i + 3) % CASES.length]!);
    x += w + 0.08 + (i % 5 === 4 ? 0.5 : 0);
  }
  soft(pen, SKY, 0, -1.21, 0.05, length, 0.13, 2.1, 0x666d91, { radius: 0.06 });
  soft(pen, SKY, 0, -1.33, 0.05, length, 0.14, 1.85, 0x4a5173, { radius: 0.065 });
  soft(pen, SKY, 0, -1.43, 0.05, length, 0.08, 1.4, 0x323859, { radius: 0.035 });
  for (let x = -CABIN.end + 0.3; x < CABIN.end; x += 0.34) soft(pen, SKY, x, -1.21, 1.105, 0.035, 0.035, 0.02, 0xa9b0d0, { radius: 0.016, smooth: 1 });
}

// Night above and below the hull, with stars.
function night(pen: Brush): void {
  const bands: readonly [number, number, number, number][] = [[-9, -3.4, 0x0c1024, 0x141a36], [-3.4, -1.3, 0x141a36, 0x34406b], [-1.3, 3.5, 0x2a355c, 0x2a355c], [3.5, 5, 0x34406b, 0x18203f], [5, 11, 0x18203f, 0x0a0e20]];
  for (const [y0, y1, low, high] of bands) sheet(pen, SKY, 1, 1, (u, v) => [-16 + 32 * u, y0 + (y1 - y0) * v, -2.4], (_u, v) => (v > 0.5 ? high : low));
  for (let i = 0; i < 46; i++) {
    const x = -13 + i * 0.58;
    pour(pen, SKY, new THREE.CircleGeometry(0.55 + (i % 4) * 0.11, 24), at(x, -2.85 - ((i * 0.37) % 0.5), -2.36 + i * 0.001), i % 2 ? 0x222a53 : 0x28315d);
  }
  for (let i = 0; i < 90; i++) {
    const x = -10 + ((i * 7.31) % 20);
    const y = i % 3 === 0 ? -1.7 - ((i * 0.77) % 2.4) : 3.8 + ((i * 0.53) % 3);
    soft(pen, SKY, x, y, -2.35, 0.028, 0.028, 0.02, i % 7 === 0 ? 0xffe9c0 : 0xb9c7f0, { radius: 0.012, smooth: 1 });
  }
}

function ends(pen: Brush, galley: THREE.Object3D | null, pourOwn: ReturnType<typeof createPour>): void {
  // A curtain on its rail, hanging in folds.
  const curtain = (x0: number, x1: number) => {
    sheet(pen, TRIM, 48, 6, (u, v) => [x0 + (x1 - x0) * u, 0.04 + 2.1 * v, -0.55 + Math.sin(u * Math.PI * 11) * 0.075 * (1.15 - v * 0.5)], (u) => (Math.sin(u * Math.PI * 11 + 0.7) > 0 ? 0x8d3b46 : 0x6f2c38));
    rod(pen, PLAIN, [x0 - 0.05, 2.14, -0.55], [x1 + 0.05, 2.14, -0.55], 0.025, 0xc79a52);
  };
  curtain(-5.75, -4.3);
  curtain(5.95, 7.0);
  if (galley) pourModel(pourOwn, galley, at(5.35, 0, -0.55), 'shell', 'hall', { gain: 1.1 });
  else soft(pen, PLAIN, 5.35, 1, -0.58, 1.1, 2, 0.55, 0xb9c0c6, { radius: 0.08 });
  // Beyond the curtains: a door with its little window.
  for (const x of [-7.2, 7.5]) {
    soft(pen, PLAIN, x, 1.08, CABIN.wall + 0.03, 1.05, 2.12, 0.08, 0xd3c7b2, { radius: 0.035 });
    soft(pen, SKY, x, 1.5, CABIN.wall + 0.075, 0.3, 0.42, 0.02, 0x2a355c, { radius: 0.009 });
    soft(pen, PLAIN, x + 0.3, 1.05, CABIN.wall + 0.1, 0.28, 0.07, 0.06, 0x8d7862, { radius: 0.028 });
  }
}

function fallbackSeat(pen: Brush, x: number): void {
  soft(pen, PLAIN, x, 0.36, 0, 0.55, 0.16, 1.0, 0x3f6f8f, { radius: 0.07 });
  soft(pen, PLAIN, x - 0.34, 0.74, 0, 0.16, 0.8, 1.0, 0x3f6f8f, { radius: 0.075 });
  for (const z of [-0.5, 0, 0.5]) soft(pen, PLAIN, x, 0.54, z, 0.52, 0.08, 0.07, 0x55524f, { radius: 0.03 });
  soft(pen, PLAIN, x, 0.14, 0, 0.14, 0.28, 0.7, 0x55524f, { radius: 0.04 });
}

export const SEAT_SCALE = 1;

// A blanket folded on a seat nobody took.
function folded(pen: Brush, x: number): void {
  soft(pen, PLAIN, x + 0.02, 0.555, CABIN.seatZ, 0.42, 0.09, 0.36, 0xc25a44, { radius: 0.04 });
  soft(pen, PLAIN, x + 0.02, 0.635, CABIN.seatZ, 0.38, 0.08, 0.34, 0xd97a58, { radius: 0.035 });
  for (const off of [-0.09, 0.09]) soft(pen, PLAIN, x + off, 0.678, CABIN.seatZ, 0.035, 0.012, 0.345, 0xf0d2a8, { radius: 0.005, smooth: 1 });
}

// The blankets of the seats nobody took, one mesh for all: place an instance at each empty seat's x.
export function createFolded(): THREE.InstancedMesh {
  const batch = new HomewardBatch(cabinLight);
  folded(createPen(batch), 0);
  const mesh = batch.group('folded').children[0] as THREE.Mesh;
  const blankets = new THREE.InstancedMesh(mesh.geometry, mesh.material, CABIN.seats.length);
  blankets.name = 'folded';
  blankets.frustumCulled = false;
  return blankets;
}

export function buildCabinSet(assets: TerminalAssets | null): THREE.Group {
  const batch = new HomewardBatch(cabinLight);
  const own = createPour(batch);
  const pen = createPen(batch);
  night(pen);
  windows(pen);
  wallDressing(pen);
  bins(pen);
  roof(pen);
  belly(pen);
  ends(pen, assets?.model('galley') ?? null, own);
  const model = assets?.model('plane-seats') ?? null;
  const box = model ? boundsOf(model) : null;
  CABIN.seats.forEach((x) => {
    if (model && box) {
      const matrix = at(x - 0.08, -box.min.y * SEAT_SCALE, 0, Math.PI / 2).multiply(new THREE.Matrix4().makeScale(SEAT_SCALE, SEAT_SCALE, SEAT_SCALE));
      pourModel(own, model, matrix, 'shell', 'hall', { gain: 1.08 });
    } else fallbackSeat(pen, x - 0.08);
    // Its foot rail on the floor.
    turned(pen, PLAIN, x - 0.1, 0, -0.2, [[0, 0], [0.16, 0], [0.14, 0.025], [0, 0.03]], 0x3d3a40, 12);
  });
  return batch.group('cabin');
}
