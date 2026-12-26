import * as THREE from 'three';
import { noise } from '../campGeometry';

// The balloons' cloth. The designs are drawn by the shader, sharp however near; wicker and planks are painted in code.

export const CLOTH_DESIGNS = 8;
export const WHITE_CELL = 8;
export const WICKER_CELL = 9;
export const PLANK_CELL = 10;
const CELLS = 3;
const CELL = { desktop: 384, lite: 192 };
// A design's u is moved this far along per design, out of the atlas, so that the shader can tell them apart.
const APART = 4;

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

const PAINTERS = [() => 0xffffff, wicker, planks];

// Where a cell's u and v from 0 to 1 go: a design out past the atlas, the others inside it.
export function clothCell(index: number): { u0: number; v0: number; du: number; dv: number } {
  if (index < CLOTH_DESIGNS) return { u0: APART * (index + 1), v0: 0, du: 1, dv: 1 };
  // A little inside the cell, so that the smaller pictures of the mipmaps do not bleed in.
  const pad = 0.012;
  return { u0: (index - WHITE_CELL + pad) / CELLS, v0: pad, du: (1 - 2 * pad) / CELLS, dv: 1 - 2 * pad };
}

const painted = new Map<boolean, { data: Uint8Array; width: number; height: number }>();

function paint(lite: boolean): { data: Uint8Array; width: number; height: number } {
  const size = lite ? CELL.lite : CELL.desktop;
  const width = size * CELLS;
  const data = new Uint8Array(width * size * 4).fill(255);
  PAINTERS.forEach((painter, index) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        // Four samples a texel, a little wide, so that the weave does not step.
        for (let k = 0; k < 4; k++) {
          const c = painter(fract((x + 0.2 + 0.6 * (k & 1)) / size), (y + 0.2 + 0.6 * (k >> 1)) / size);
          r += (c >> 16) / 4;
          g += ((c >> 8) & 0xff) / 4;
          b += (c & 0xff) / 4;
        }
        data.set([r, g, b], (y * width + index * size + x) * 4);
      }
    }
  });
  return { data, width, height: size };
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

const linear = (hex: number) => `vec3(${new THREE.Color(hex).toArray().map((v) => v.toFixed(4)).join()})`;
const list = (hexes: readonly number[]) => `vec3[8](${Array.from({ length: 8 }, (_, i) => linear(hexes[i % hexes.length]!)).join()}), ${hexes.length}`;

// vec3 clothColour(vec2 uv): the design and its weave and seams, every edge as wide as a pixel.
export const CLOTH_GLSL = /* glsl */ `
float clothOver(float d, float w) { return clamp(d / w + 0.5, 0.0, 1.0); }
float clothTri(float x) { return abs(fract(x) * 2.0 - 1.0); }
// Stripes of n colours in turn, one to each whole number of x.
vec3 clothCycle(vec3 p[8], int n, float x, float w) {
  float f = fract(x);
  int i = int(mod(floor(x), float(n)));
  int other = int(mod(floor(x) + (f < 0.5 ? -1.0 : 1.0), float(n)));
  return mix(p[other], p[i], clothOver(min(f, 1.0 - f), w));
}
float clothStar(vec2 p, float r, float w) { return clothOver(r - min(max(abs(p.x), abs(p.y)), (abs(p.x) + abs(p.y)) * 0.7071), w); }

vec3 clothDesign(int design, float u, float v) {
  float du = max(fwidth(u), 1e-5);
  float dv = max(fwidth(v), 1e-5);
  vec3 c;
  if (design == 0) {
    float x = u * 24.0;
    c = clothCycle(${list([0xc6dc2e, 0x9fc322])}, x, du * 24.0);
    c = mix(c, clothCycle(${list([0x3f8c2c, 0xb4cc26])}, x, du * 24.0), clothOver(v - 0.735, dv));
    c = mix(c, clothCycle(${list([0x2f7d32, 0xd0361f])}, u * 12.0, du * 12.0), clothOver(v - 0.9, dv));
    c = mix(c, ${linear(0xd0361f)}, clothOver(0.035 - abs(v - 0.7), dv));
    c = mix(c, ${linear(0xf2e9c4)}, clothOver(0.01 - abs(v - 0.7), dv));
    float flame = 0.3 - 0.2 * pow(clothTri(u * 12.0), 0.7) + 0.06 * sin(u * 50.2655);
    float w = dv + du * 3.0;
    c = mix(c, ${linear(0xd0361f)}, clothOver(flame - v, w));
    c = mix(c, ${linear(0xf6a21c)}, clothOver(flame * 0.6 - v, w));
  } else if (design == 1) {
    float x = v * 7.0 + 0.35 * clothTri(u * 8.0);
    c = clothCycle(${list([0x4a1d5e, 0x8b2260, 0xc22a45, 0xe2502f, 0xf2862a, 0xf9ad33, 0xffd36a])}, clamp(x, 0.5, 6.5), fwidth(x));
    float z = v + 0.03 * clothTri(u * 16.0);
    c = mix(c, ${linear(0xfff0cf)}, clothOver(0.012 - min(abs(z - 0.36), abs(z - 0.66)), fwidth(z)));
  } else if (design == 2) {
    float x = v * 9.0 + 1.5 * clothTri(u * 8.0);
    c = clothCycle(${list([0x0f7f88, 0xfbf0d6, 0xee6a4d, 0xfbf0d6, 0x0f7f88, 0xf7b538])}, x, fwidth(x));
    c = mix(c, ${linear(0x0f7f88)}, clothOver(v - 0.88, dv));
    c = mix(c, ${linear(0x0b5560)}, clothOver(0.14 - v, dv));
  } else if (design == 3) {
    float x = (u * 8.0 + v * 3.2) * 3.0;
    c = clothCycle(${list([0x1f46a8, 0x1f46a8, 0xfbf3df, 0xf2a81d, 0xf2a81d, 0xfbf3df])}, x, fwidth(x));
  } else if (design == 4) {
    vec3 gores = mix(clothCycle(${list([0x0d5c63, 0x12737a])}, u * 16.0, du * 16.0), clothCycle(${list([0xc4532f, 0xd8703a])}, u * 16.0, du * 16.0), clothOver(v - 0.54, dv));
    vec2 p = vec2(fract(u * 8.0) - 0.5, (v - 0.54) / 0.24);
    float w = max(du * 8.0, dv / 0.24);
    vec3 band = ${linear(0xf6e7c1)};
    band = mix(band, ${linear(0x0d5c63)}, clothOver(abs(p.x) + abs(p.y) * 0.9 - 0.66, w));
    band = mix(band, ${linear(0x1c4f9c)}, clothStar(p, 0.37, w));
    band = mix(band, ${linear(0xf6e7c1)}, clothStar(p, 0.24, w));
    band = mix(band, ${linear(0xf2a81d)}, clothStar(p, 0.13, w));
    c = mix(gores, band, clothOver(0.14 - abs(v - 0.54), dv));
    c = mix(c, ${linear(0xf2a81d)}, clothOver(0.012 - min(abs(v - 0.39), abs(v - 0.69)), dv));
  } else if (design == 5) {
    float a = u * 10.0 + v * 5.5;
    float b = u * 10.0 - v * 5.5;
    bool odd = mod(floor(a) + floor(b), 2.0) > 0.5;
    c = odd ? ${linear(0x5a2a86)} : mod(floor(a), 2.0) > 0.5 ? ${linear(0xf0702a)} : ${linear(0xc92a6d)};
    float w = du * 10.0 + dv * 5.5;
    c = mix(c, ${linear(0xf5c542)}, clothOver(0.035 - min(abs(fract(a + 0.5) - 0.5), abs(fract(b + 0.5) - 0.5)), w));
  } else if (design == 6) {
    float x = v * 11.0 + 0.34 * clothTri(u * 32.0);
    c = clothCycle(vec3[8](${[0xb01e2e, 0xe8622a, 0xf6a821, 0xfaeccb, 0x16a3a0, 0x0f6e78, 0xfaeccb, 0xf6a821].map(linear).join()}), 8, x, fwidth(x));
  } else {
    float row = v * 9.0;
    vec3 tones[4] = vec3[4](${[0x1a3f86, 0x1d6fa5, 0x21b5a8, 0x6fd0bf].map(linear).join()});
    float w = du * 28.0 + dv * 11.0;
    c = tones[0];
    for (int k = -1; k <= 1; k++) {
      float r = floor(row) + float(k);
      float x = (fract(u * 14.0 + mod(r, 2.0) * 0.5) - 0.5) * 2.0;
      float d = length(vec2(x, (row - r) * 1.25));
      vec3 scale = mix(tones[int(mod(floor(r / 2.3), 4.0))], ${linear(0xf4f6ee)}, clothOver(d - 0.9, w));
      c = mix(c, scale, clothOver(1.12 - d, w));
    }
  }
  return c;
}

vec3 clothColour(vec2 uv) {
  int design = int((uv.x + 1.0) / ${APART}.0) - 1;
  float u = uv.x - float(design + 1) * ${APART}.0;
  vec3 c = clothDesign(design, u, uv.y);
  // In metres of cloth, roughly: threads, the rip-stop's squares, and a seam between the panels.
  vec2 m = vec2(u * 31.0, uv.y * 16.0);
  float pixel = max(max(fwidth(m.x), fwidth(m.y)), 1e-4);
  float weave = sin(m.x * 130.0) * sin(m.y * 130.0) * 0.07 * (1.0 - smoothstep(0.012, 0.035, pixel));
  vec2 rip = abs(fract(m / 0.32) - 0.5) * 0.32;
  weave -= 0.09 * clothOver(0.006 - (0.16 - max(rip.x, rip.y)), pixel) * (1.0 - smoothstep(0.02, 0.08, pixel));
  float seam = (fract(m.y / 1.45) - 0.5) * 1.45;
  float stitched = 1.0 - smoothstep(0.05, 0.3, pixel);
  weave -= 0.2 * clothOver(0.016 - abs(seam), pixel) * stitched;
  weave += 0.1 * smoothstep(0.1, 0.02, seam) * step(0.016, seam) * stitched;
  weave -= 0.1 * smoothstep(-0.14, -0.016, seam) * step(seam, -0.016) * stitched;
  return c * (1.0 + weave);
}
`;
