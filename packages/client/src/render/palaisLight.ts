import type { RoomLamp } from '@lodgy/shared';
import * as THREE from 'three';

// The light of a room, baked from its lamps into a small 3D picture: no real light is needed, so any number of lamps costs the same.

export interface LightWall {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

export interface RoomLightInput {
  bounds: LightWall;
  // Metres between two samples.
  cell: number;
  lamps: readonly RoomLamp[];
  walls: readonly LightWall[];
  // Linear light that comes from everywhere at a place.
  ambient: (x: number, y: number, z: number) => readonly [number, number, number];
}

export interface RoomLight {
  bounds: LightWall;
  nx: number;
  ny: number;
  nz: number;
  // The square root of the light over `most`, so that dark places keep their steps.
  colour: Uint8Array<ArrayBuffer>;
  // Where most of it comes from; its length says how much.
  toward: Uint8Array<ArrayBuffer>;
  most: number;
}

const inside = (w: LightWall, x: number, y: number, z: number) => x > w.x0 && x < w.x1 && y > w.y0 && y < w.y1 && z > w.z0 && z < w.z1;

function crosses(w: LightWall, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  let [low, high] = [0, 1];
  for (const [a, b, from, to] of [[ax, bx, w.x0, w.x1], [az, bz, w.z0, w.z1], [ay, by, w.y0, w.y1]] as const) {
    const d = b - a;
    if (Math.abs(d) < 1e-9) {
      if (a <= from || a >= to) return false;
      continue;
    }
    const [t0, t1] = d > 0 ? [(from - a) / d, (to - a) / d] : [(to - a) / d, (from - a) / d];
    low = Math.max(low, t0);
    high = Math.min(high, t1);
    if (low >= high) return false;
  }
  return true;
}

// Lamps are not points: nearer than this their light grows no more.
const LAMP_SIZE = 0.35;
const MOST = 6;

export function bakeRoomLight({ bounds, cell, lamps, walls, ambient }: RoomLightInput): RoomLight {
  const [nx, ny, nz] = [bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, bounds.z1 - bounds.z0].map((size) => Math.max(2, Math.ceil(size / cell))) as [number, number, number];
  const [sx, sy, sz] = [(bounds.x1 - bounds.x0) / nx, (bounds.y1 - bounds.y0) / ny, (bounds.z1 - bounds.z0) / nz];
  const total = nx * ny * nz;
  const rgb = new Float32Array(total * 3);
  const way = new Float32Array(total * 4);
  const shut = new Uint8Array(total);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [x, y, z] = [bounds.x0 + (i + 0.5) * sx, bounds.y0 + (j + 0.5) * sy, bounds.z0 + (k + 0.5) * sz];
    const n = at(i, j, k);
    if (walls.some((w) => inside(w, x, y, z))) shut[n] = 1;
    else rgb.set(ambient(x, y, z), n * 3);
  }
  const colour = new THREE.Color();
  for (const lamp of lamps) {
    colour.setHex(lamp.colour);
    const { x: lx, y: ly, z: lz } = lamp.at;
    const r = lamp.radius;
    const near = walls.filter((w) => w.x1 > lx - r && w.x0 < lx + r && w.y1 > ly - r && w.y0 < ly + r && w.z1 > lz - r && w.z0 < lz + r && !inside(w, lx, ly, lz));
    const range = (middle: number, from: number, step: number, n: number) => [Math.max(0, Math.floor((middle - r - from) / step)), Math.min(n - 1, Math.ceil((middle + r - from) / step))] as const;
    const [i0, i1] = range(lx, bounds.x0, sx, nx);
    const [j0, j1] = range(ly, bounds.y0, sy, ny);
    const [k0, k1] = range(lz, bounds.z0, sz, nz);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = at(i, j, k);
      if (shut[n]) continue;
      const [x, y, z] = [bounds.x0 + (i + 0.5) * sx, bounds.y0 + (j + 0.5) * sy, bounds.z0 + (k + 0.5) * sz];
      const [dx, dy, dz] = [lx - x, ly - y, lz - z];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r || near.some((w) => crosses(w, x, y, z, lx, ly, lz))) continue;
      const edge = 1 - d2 / (r * r);
      const power = (lamp.strength * edge * edge) / (d2 + LAMP_SIZE * LAMP_SIZE);
      rgb[n * 3]! += colour.r * power;
      rgb[n * 3 + 1]! += colour.g * power;
      rgb[n * 3 + 2]! += colour.b * power;
      const d = Math.sqrt(d2) || 1;
      way[n * 4]! += (dx / d) * power;
      way[n * 4 + 1]! += (dy / d) * power;
      way[n * 4 + 2]! += (dz / d) * power;
      way[n * 4 + 3]! += power;
    }
  }
  // Samples inside a wall take the light of the open ones beside them, so that a wall's face is lit by its own room.
  for (let pass = 0; pass < 2; pass++) {
    const open: number[] = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = at(i, j, k);
      if (shut[n] !== 1) continue;
      let count = 0;
      const sum = [0, 0, 0, 0, 0, 0, 0];
      for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const [a, b, c] = [i + di, j + dj, k + dk];
        if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
        const m = at(a, b, c);
        if (shut[m] === 1) continue;
        count += 1;
        for (let e = 0; e < 3; e++) sum[e]! += rgb[m * 3 + e]!;
        for (let e = 0; e < 4; e++) sum[3 + e]! += way[m * 4 + e]!;
      }
      if (count === 0) continue;
      open.push(n);
      rgb.set(sum.slice(0, 3).map((v) => v / count), n * 3);
      way.set(sum.slice(3).map((v) => v / count), n * 4);
    }
    for (const n of open) shut[n] = 2;
  }
  const out: RoomLight = { bounds, nx, ny, nz, colour: new Uint8Array(total * 4), toward: new Uint8Array(total * 4), most: MOST };
  for (let n = 0; n < total; n++) {
    for (let e = 0; e < 3; e++) out.colour[n * 4 + e] = Math.round(Math.sqrt(Math.min(1, rgb[n * 3 + e]! / MOST)) * 255);
    out.colour[n * 4 + 3] = 255;
    const all = way[n * 4 + 3]! + (rgb[n * 3]! + rgb[n * 3 + 1]! + rgb[n * 3 + 2]!) * 0.15 + 1e-6;
    for (let e = 0; e < 3; e++) out.toward[n * 4 + e] = Math.round(((way[n * 4 + e]! / all) * 0.5 + 0.5) * 255);
    out.toward[n * 4 + 3] = 255;
  }
  return out;
}

// The light of the nearest sample, as the shader decodes it.
export function lightAt(light: RoomLight, x: number, y: number, z: number): [number, number, number] {
  const { bounds: b, nx, ny, nz } = light;
  const index = (v: number, from: number, to: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(((v - from) / (to - from)) * n)));
  const n = ((index(z, b.z0, b.z1, nz) * ny + index(y, b.y0, b.y1, ny)) * nx + index(x, b.x0, b.x1, nx)) * 4;
  return [0, 1, 2].map((e) => (light.colour[n + e]! / 255) ** 2 * light.most) as [number, number, number];
}

function volume(data: Uint8Array<ArrayBuffer>, light: RoomLight): THREE.Data3DTexture {
  const texture = new THREE.Data3DTexture(data, light.nx, light.ny, light.nz);
  texture.format = THREE.RGBAFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export const lightTextures = (light: RoomLight): { colour: THREE.Data3DTexture; toward: THREE.Data3DTexture } => ({ colour: volume(light.colour, light), toward: volume(light.toward, light) });
