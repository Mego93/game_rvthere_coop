import * as THREE from 'three';
import { noise } from '../campGeometry';

// The balloons' cloth, painted in code: u goes once round, v from the mouth to the crown.

export const CLOTH_DESIGNS = 8;
export const WHITE_CELL = 8;
export const WICKER_CELL = 9;
export const PLANK_CELL = 10;
const COLS = 4;
const ROWS = 3;
const CELL = { desktop: 384, lite: 192 };

// Each design's main, second and pale colour, for what is sewn or tied to it.
export const CLOTH_COLOURS: readonly (readonly [number, number, number])[] = [
  [0xb4cc26, 0xd0361f, 0xf2e9c4],
  [0xc22a45, 0xf2862a, 0xffd36a],
  [0x0f7f88, 0xee6a4d, 0xfbf0d6],
  [0x1f46a8, 0xf2a81d, 0xfbf3df],
  [0x0d5c63, 0xc4532f, 0xf6e7c1],
  [0x8e2477, 0xf0702a, 0xf5c542],
  [0xb01e2e, 0x16a3a0, 0xfaeccb],
  [0x1a3f86, 0x21b5a8, 0xf4f6ee],
];

const fract = (v: number) => v - Math.floor(v);
const pick = <T>(list: readonly T[], i: number): T => list[((Math.floor(i) % list.length) + list.length) % list.length]!;
const triangle = (v: number) => Math.abs(fract(v) * 2 - 1);

// An eight-pointed zellige star: two squares, one turned.
const star = (x: number, y: number, r: number) => Math.min(Math.max(Math.abs(x), Math.abs(y)), (Math.abs(x) + Math.abs(y)) / Math.SQRT2) < r;

const DESIGNS: readonly ((u: number, v: number) => number)[] = [
  // The group's own: lime and green gores, flames licking up from the mouth, a red band.
  (u, v) => {
    const flame = 0.3 - 0.2 * triangle(u * 12) ** 0.7 + 0.06 * Math.sin(u * Math.PI * 16);
    if (v < flame * 0.6) return 0xf6a21c;
    if (v < flame) return 0xd0361f;
    if (v > 0.665 && v < 0.735) return v > 0.69 && v < 0.71 ? 0xf2e9c4 : 0xd0361f;
    if (v > 0.9) return pick([0x2f7d32, 0xd0361f], u * 12);
    if (v > 0.735) return pick([0x3f8c2c, 0xb4cc26], u * 24);
    return pick([0xc6dc2e, 0x9fc322], u * 24);
  },
  // Dawn's own gradient, with fine cream zigzags.
  (u, v) => {
    const z = v + 0.03 * triangle(u * 16);
    if (Math.abs(z - 0.36) < 0.012 || Math.abs(z - 0.66) < 0.012) return 0xfff0cf;
    const stops = [0x4a1d5e, 0x8b2260, 0xc22a45, 0xe2502f, 0xf2862a, 0xf9ad33, 0xffd36a];
    return pick(stops, Math.min(6, v * 7 + 0.35 * triangle(u * 8)));
  },
  // Chevrons.
  (u, v) => {
    if (v > 0.88) return 0x0f7f88;
    if (v < 0.14) return 0x0b5560;
    return pick([0x0f7f88, 0xfbf0d6, 0xee6a4d, 0xfbf0d6, 0x0f7f88, 0xf7b538], v * 9 + 1.5 * triangle(u * 8));
  },
  // A spiral.
  (u, v) => pick([0x1f46a8, 0x1f46a8, 0xfbf3df, 0xf2a81d, 0xf2a81d, 0xfbf3df], (u * 8 + v * 3.2) * 3),
  // A band of zellige stars between teal and terracotta.
  (u, v) => {
    if (v > 0.4 && v < 0.68) {
      const x = fract(u * 8) - 0.5;
      const y = (v - 0.54) / 0.24;
      if (star(x, y, 0.13)) return 0xf2a81d;
      if (star(x, y, 0.24)) return 0xf6e7c1;
      if (star(x, y, 0.37)) return 0x1c4f9c;
      if (Math.abs(x) + Math.abs(y) * 0.9 > 0.66) return 0x0d5c63;
      return 0xf6e7c1;
    }
    if (Math.abs(v - 0.39) < 0.012 || Math.abs(v - 0.69) < 0.012) return 0xf2a81d;
    return v > 0.54 ? pick([0xc4532f, 0xd8703a], u * 16) : pick([0x0d5c63, 0x12737a], u * 16);
  },
  // Diamonds.
  (u, v) => {
    const a = u * 10 + v * 5.5;
    const b = u * 10 - v * 5.5;
    if (Math.abs(fract(a + 0.5) - 0.5) < 0.035 || Math.abs(fract(b + 0.5) - 0.5) < 0.035) return 0xf5c542;
    const odd = (Math.floor(a) + Math.floor(b)) & 1;
    return odd ? 0x5a2a86 : (Math.floor(a) & 1 ? 0xf0702a : 0xc92a6d);
  },
  // Bands, with toothed edges.
  (u, v) => {
    const z = v * 11 + 0.34 * triangle(u * 32);
    return pick([0xb01e2e, 0xb01e2e, 0xe8622a, 0xf6a821, 0xfaeccb, 0x16a3a0, 0x0f6e78, 0xfaeccb, 0xf6a821, 0xe8622a], z);
  },
  // Waves of scales.
  (u, v) => {
    const row = v * 9;
    let shade = 0;
    for (let k = 1; k >= -1; k--) {
      const r = Math.floor(row) + k;
      const x = (fract(u * 14 + (r & 1) * 0.5) - 0.5) * 2;
      const y = (row - r) * 1.25;
      const d = Math.hypot(x, y);
      if (d < 1.12) {
        shade = d > 0.9 ? 0xf4f6ee : pick([0x1a3f86, 0x1d6fa5, 0x21b5a8, 0x6fd0bf], r / 2.3);
        break;
      }
    }
    return shade || 0x1a3f86;
  },
];

// Woven wicker: weavers passing over and under the stakes; the cell is 4 m by 1.2 m.
function wicker(u: number, v: number): number {
  const row = v * 22;
  const stake = u * 46 + (Math.floor(row) & 1) * 0.5;
  const round = Math.sin(fract(row) * Math.PI) ** 0.6;
  const over = 0.62 + 0.38 * Math.sin(fract(stake) * Math.PI);
  const tone = 0.86 + 0.28 * noise(u * 60 + Math.floor(row) * 13, Math.floor(row) * 7, 3);
  const light = Math.min(1, (0.42 + 0.58 * round * over) * tone);
  return (Math.round(214 * light) << 16) | (Math.round(152 * light) << 8) | Math.round(82 * light);
}

// Twelve boards with their grain.
function planks(u: number, v: number): number {
  const board = Math.floor(u * 12);
  const gap = Math.abs(fract(u * 12 + 0.5) - 0.5);
  const grain = noise(u * 420, v * 26 + board * 31, 5) * 0.22 + noise(u * 90, v * 8 + board * 17, 3) * 0.16;
  const light = gap < 0.04 ? 0.4 : 0.7 + grain + 0.1 * ((board * 5) % 3) * 0.5;
  return (Math.round(Math.min(255, 196 * light)) << 16) | (Math.round(Math.min(255, 142 * light)) << 8) | Math.round(Math.min(255, 92 * light));
}

const PAINTERS = [...DESIGNS, () => 0xffffff, wicker, planks, () => 0xffffff];

export function clothCell(index: number): { u0: number; v0: number; du: number; dv: number } {
  // A little inside the cell, so that the smaller pictures of the mipmaps do not bleed in.
  const pad = 0.012;
  return { u0: ((index % COLS) + pad) / COLS, v0: (Math.floor(index / COLS) + pad) / ROWS, du: (1 - 2 * pad) / COLS, dv: (1 - 2 * pad) / ROWS };
}

const painted = new Map<boolean, { data: Uint8Array; width: number; height: number }>();

function paint(lite: boolean): { data: Uint8Array; width: number; height: number } {
  const size = lite ? CELL.lite : CELL.desktop;
  const width = size * COLS;
  const height = size * ROWS;
  const data = new Uint8Array(width * height * 4).fill(255);
  const colours = new Int32Array(size * size);
  const pad = 0.012;
  PAINTERS.forEach((painter, index) => {
    // The margin repeats the edge (round the u, the design goes on).
    const at = (x: number, y: number) => painter(fract((x / size - pad) / (1 - 2 * pad)), Math.min(1, Math.max(0, (y / size - pad) / (1 - 2 * pad))));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) colours[y * size + x] = at(x + 0.5, y + 0.5);
    const left = (index % COLS) * size;
    const top = Math.floor(index / COLS) * size;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = colours[y * size + x]!;
        let r = c >> 16;
        let g = (c >> 8) & 0xff;
        let b = c & 0xff;
        // Only the edges are sampled finely.
        const edge = (x > 0 && colours[y * size + x - 1] !== c) || (x < size - 1 && colours[y * size + x + 1] !== c) || (y > 0 && colours[(y - 1) * size + x] !== c) || (y < size - 1 && colours[(y + 1) * size + x] !== c);
        if (edge) {
          r = g = b = 0;
          for (let k = 0; k < 9; k++) {
            // A little wider than the texel, so that slanting edges do not step when seen close.
            const s = at(x + 0.5 + ((k % 3) - 1) * 0.55, y + 0.5 + (Math.floor(k / 3) - 1) * 0.55);
            r += (s >> 16) / 9;
            g += ((s >> 8) & 0xff) / 9;
            b += (s & 0xff) / 9;
          }
        }
        const o = ((top + y) * width + left + x) * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
      }
    }
  });
  return { data, width, height };
}

export function clothAtlas(lite: boolean): THREE.DataTexture {
  let image = painted.get(lite);
  if (!image) painted.set(lite, (image = paint(lite)));
  const texture = new THREE.DataTexture(image.data, image.width, image.height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = lite ? 1 : 8;
  texture.needsUpdate = true;
  return texture;
}
