import { terrainHeightAt, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { box, cylinder, hash, lump, noise, rope, type Part } from './campGeometry';
import { CAMP } from './campLayout';

// The terrace on its hill: dark gravel, the low adobe wall round it, and bare brown hills rolling to the horizon with a few far camps.

// The vertex colours are pale, for the gravel texture darkens them.
const GRAVEL = 0xd2d4d6;
const DARK = 0xa6a8ac;
const EARTH = 0xdcc4a8;
const HILL = 0xf6dcc0;
const HILL_DARK = 0xc6ac98;
const HAZE = 0xe6e2e4;
const REACH = 320;
const LIFT = 0.012;
const ADOBE = 0xb57a62;

export function campHeight(course: BuiltCourse, x: number, z: number): number {
  const { half } = CAMP;
  const cx = Math.max(-half.x, Math.min(half.x, x));
  const cz = Math.max(-half.z, Math.min(half.z, z));
  const edge = terrainHeightAt(course, cx, cz) ?? 0;
  const away = Math.hypot(x - cx, z - cz);
  if (away === 0) return edge;
  // The land falls away beyond the wall and rolls on, so the eye goes far over it.
  const fade = (reach: number) => THREE.MathUtils.smoothstep(away, 0, reach);
  return edge * (1 - fade(5)) - 5 * fade(20) + fade(90) * (noise(x, z, 68) - 0.4) * 25 + fade(24) * (noise(x + 7, z + 3, 23) - 0.5) * 6;
}

const steps = (inner: number): number[] => {
  const out: number[] = [];
  for (let v = -REACH; v < -110; v += 14) out.push(v);
  for (let v = -110; v < -inner; v += 4) out.push(v);
  for (let v = -inner; v < inner; v += 1) out.push(v);
  for (let v = inner; v < 110; v += 4) out.push(v);
  for (let v = 110; v <= REACH; v += 14) out.push(v);
  return out;
};

export function groundGeometry(course: BuiltCourse): THREE.BufferGeometry {
  const xs = steps(CAMP.half.x + 2);
  const zs = steps(CAMP.half.z + 2);
  const positions: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const colour = new THREE.Color();
  const other = new THREE.Color();
  const tone = (hex: number) => other.setHex(hex, THREE.SRGBColorSpace);
  for (const z of zs) {
    for (const x of xs) {
      positions.push(x, campHeight(course, x, z) + LIFT, z);
      const outside = THREE.MathUtils.smoothstep(Math.max(Math.abs(x) - CAMP.half.x, Math.abs(z) - CAMP.half.z), 0, 3);
      colour.setHex(GRAVEL, THREE.SRGBColorSpace).lerp(tone(DARK), THREE.MathUtils.smoothstep(noise(x, z, 6), 0.4, 0.75));
      colour.lerp(tone(EARTH), THREE.MathUtils.smoothstep(noise(x + 31, z - 11, 4.5), 0.6, 0.85));
      if (outside > 0) {
        const hill = new THREE.Color().setHex(HILL, THREE.SRGBColorSpace).lerp(tone(HILL_DARK), THREE.MathUtils.smoothstep(noise(x, z, 34), 0.3, 0.7));
        // Paler with distance, as the air is.
        hill.lerp(tone(HAZE), THREE.MathUtils.smoothstep(Math.hypot(x, z), 60, 300) * 0.8);
        colour.lerp(hill, outside);
      }
      colour.multiplyScalar(0.9 + 0.2 * hash(x, z));
      colour.toArray(colours, colours.length);
      uvs.push(x / 2.5, z / 2.5);
    }
  }
  const w = xs.length;
  for (let j = 0; j + 1 < zs.length; j++) {
    for (let i = 0; i + 1 < w; i++) {
      const a = j * w + i;
      // The patches' own diagonal, so that the sheet lies on them.
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Loose gravel on the terrace.
export function stones(course: BuiltCourse): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < 900; i++) {
    const x = (hash(i, 1) - 0.5) * 2 * (CAMP.half.x - 0.5);
    const z = (hash(i, 2) - 0.5) * 2 * (CAMP.half.z - 0.5);
    if (x > CAMP.tent.x0 - 0.5 && x < CAMP.tent.x1 + 0.5 && z > CAMP.tent.z0 - 0.5 && z < CAMP.tent.z1 + 0.5) continue;
    const r = 0.035 + 0.07 * hash(i, 3) ** 2;
    out.push(lump([0x6e6660, 0x938a82, 0x57504b, 0xab9a88][i % 4]!, r, r * 0.55, r * (0.7 + hash(i, 4) * 0.6), x, campHeight(course, x, z) + r * 0.15, z));
  }
  return out;
}

const wallTop = (i: number, side: number) => 0.68 + 0.09 * Math.sin((i + side * 7) * 0.7);

// Places for lanterns along the top of the wall, half way between its pillars.
export function wallLanterns(course: BuiltCourse): [number, number, number][] {
  const { half } = CAMP;
  const out: [number, number, number][] = [];
  const corners: [number, number][] = [[-half.x, -half.z], [half.x, -half.z], [half.x, half.z], [-half.x, half.z]];
  corners.forEach((from, side) => {
    const to = corners[(side + 1) % 4]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (let i = 4; i < length; i += 8) {
      const x = from[0] + ((to[0] - from[0]) * i) / length;
      const z = from[1] + ((to[1] - from[1]) * i) / length;
      out.push([x, campHeight(course, x, z) + wallTop(i, side) + 0.15, z]);
    }
  });
  return out;
}

// The low adobe wall round the terrace: rounded along its top, pointed stones set on it, a stacked-stone pillar every so often.
export function adobeWall(course: BuiltCourse): Part[] {
  const { half } = CAMP;
  const out: Part[] = [];
  const corners: [number, number][] = [[-half.x, -half.z], [half.x, -half.z], [half.x, half.z], [-half.x, half.z]];
  corners.forEach((from, side) => {
    const to = corners[(side + 1) % 4]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(length);
    const piece = length / count;
    const point = (d: number) => [from[0] + ((to[0] - from[0]) * d) / length, from[1] + ((to[1] - from[1]) * d) / length] as const;
    for (let i = 0; i < count; i++) {
      const [ax, az] = point(i * piece);
      const [bx, bz] = point((i + 1) * piece);
      const top = wallTop(i, side);
      const a = new THREE.Vector3(ax, campHeight(course, ax, az) + top, az);
      const b = new THREE.Vector3(bx, campHeight(course, bx, bz) + top, bz);
      // The rounded cap, and the body under it.
      out.push(rope(ADOBE, a, b, 0.17), lump(ADOBE, 0.17, 0.17, 0.17, a.x, a.y, a.z, 1));
      const [mx, mz] = point((i + 0.5) * piece);
      const ground = campHeight(course, mx, mz);
      const body = box([ADOBE, 0xa96f58, 0xbd846a][(i + side) % 3]!, piece + 0.02, (a.y + b.y) / 2 - ground + 0.5, 0.34, 0, -0.5);
      body.geometry.rotateY(Math.atan2(-(bz - az), bx - ax)).translate(mx, ground, mz);
      out.push(body);
      if (i % 2 === 0) out.push({ geometry: new THREE.ConeGeometry(0.15, 0.3 + 0.1 * hash(i, side), 4).translate(mx, (a.y + b.y) / 2 + 0.28, mz), colour: [0xa8998a, 0xc0ad98, 0x8c7d70][i % 3]! });
      if (i % 8 === 0) {
        const y = campHeight(course, ax, az);
        for (let k = 0; k < 6; k++) out.push(box([0xa59383, 0x8e7c6e, 0xb9a592][(k + i) % 3]!, 0.5 - 0.02 * k, 0.2, 0.5 - 0.02 * k, ax + 0.03 * (hash(i, k) - 0.5), y + k * 0.21, az));
        out.push({ geometry: new THREE.ConeGeometry(0.34, 0.24, 4).rotateY(Math.PI / 4).translate(ax, y + 1.38, az), colour: 0xc0ad98 });
      }
    }
  });
  return out;
}

// A few other camps far off: pale tents and flat earthen houses on the hills.
export function farCamps(course: BuiltCourse): Part[] {
  const out: Part[] = [];
  const camps: [number, number][] = [[-70, -95], [55, -130], [120, -40], [-150, 20], [40, 120], [-60, 95], [150, 90], [5, -210]];
  camps.forEach(([cx, cz], c) => {
    for (let i = 0; i < 9; i++) {
      const x = cx + (hash(c, i) - 0.5) * 34;
      const z = cz + (hash(i, c + 9) - 0.5) * 22;
      const y = campHeight(course, x, z) - 0.3;
      if (i % 3 === 0) out.push(box([0xb08968, 0xc7a98a][c % 2]!, 4 + 4 * hash(i, c), 2.2, 3, x, y, z));
      else out.push(cylinder(0xe4dccb, 0.05, 1.7, 2.2, x, y, z, 5));
    }
  });
  return out;
}

// The farthest ridges, pale in the haze.
export function ridges(): Part[] {
  return Array.from({ length: 40 }, (_, i) => {
    const angle = (i / 40) * Math.PI * 2;
    const reach = 300 + 30 * hash(i, 21);
    return { geometry: new THREE.ConeGeometry(55 + 30 * hash(i, 22), 9 + 12 * hash(i, 23), 8).translate(Math.cos(angle) * reach, -2, Math.sin(angle) * reach), colour: [0x9c9396, 0xa69a98, 0x93898d][i % 3]! };
  });
}
