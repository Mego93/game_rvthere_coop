import { terrainHeightAt, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { box, hash, lump, noise, rope, type Part } from './campGeometry';
import { CAMP } from './campLayout';

// The stony desert: the clearing with its dunes, the land beyond the fence, loose stones, and where the fence's walls and woven screens stand.

const SAND = 0xd9b072;
const STONY = 0xb28f66;
const GRAVEL = 0x8d7358;
const INNER = { x: 22, z: 17 };
const REACH = 130;
const LIFT = 0.012;

export function campHeight(course: BuiltCourse, x: number, z: number): number {
  const { half } = CAMP;
  const cx = Math.max(-half.x, Math.min(half.x, x));
  const cz = Math.max(-half.z, Math.min(half.z, z));
  const edge = terrainHeightAt(course, cx, cz) ?? 0;
  const away = Math.hypot(x - cx, z - cz);
  if (away === 0) return edge;
  // Beyond the fence the dunes die away and new ones rise.
  return edge * Math.max(0, 1 - away / 6) + Math.min(1, away / 10) * (noise(x, z, 17) * 3.4 + noise(x, z, 6) * 0.6 - 0.9);
}

const steps = (inner: number): number[] => {
  const out: number[] = [];
  for (let v = -REACH; v < -inner; v += 6) out.push(v);
  for (let v = -inner; v < inner; v += 1) out.push(v);
  for (let v = inner; v <= REACH; v += 6) out.push(v);
  return out;
};

export function groundGeometry(course: BuiltCourse): THREE.BufferGeometry {
  const xs = steps(INNER.x);
  const zs = steps(INNER.z);
  const positions: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const colour = new THREE.Color();
  const other = new THREE.Color();
  for (const z of zs) {
    for (const x of xs) {
      positions.push(x, campHeight(course, x, z) + LIFT, z);
      colour.setHex(SAND, THREE.SRGBColorSpace).lerp(other.setHex(STONY, THREE.SRGBColorSpace), THREE.MathUtils.smoothstep(noise(x, z, 7), 0.4, 0.75));
      colour.lerp(other.setHex(GRAVEL, THREE.SRGBColorSpace), THREE.MathUtils.smoothstep(noise(x + 31, z - 11, 3.5), 0.62, 0.85));
      colour.multiplyScalar(0.92 + 0.16 * hash(x, z));
      colour.toArray(colours, colours.length);
      uvs.push(x / 3, z / 3);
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

export function stones(course: BuiltCourse): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < 600; i++) {
    const x = (hash(i, 1) - 0.5) * 52;
    const z = (hash(i, 2) - 0.5) * 42;
    const inTent = x > CAMP.tent.x0 - 0.5 && x < CAMP.tent.x1 + 0.5 && z > CAMP.tent.z0 - 0.5 && z < CAMP.tent.z1 + 0.5;
    const onWay = Math.abs(x) < 2.4 && z > -3 && z < 11;
    if (inTent || onWay) continue;
    const r = 0.05 + 0.11 * hash(i, 3) ** 2;
    out.push(lump([0x8d7358, 0xa88a66, 0x75604d][i % 3]!, r, r * 0.6, r * (0.7 + hash(i, 4) * 0.6), x, campHeight(course, x, z) + r * 0.2, z));
  }
  return out;
}

// An umbrella acacia: a leaning trunk, a few boughs and flat crowns of leaves.
export function acacia(course: BuiltCourse, x: number, z: number, height: number): Part[] {
  const y = campHeight(course, x, z) - 0.1;
  const fork = new THREE.Vector3(x + 0.2, y + height * 0.5, z);
  const out: Part[] = [rope(0x6e5138, new THREE.Vector3(x, y, z), fork, height * 0.04)];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + hash(x, z) * 3;
    const reach = height * (0.22 + 0.22 * hash(i, x));
    const tip = new THREE.Vector3(fork.x + Math.cos(a) * reach, y + height * (0.82 + 0.14 * hash(i, z)), fork.z + Math.sin(a) * reach);
    out.push(rope(0x6e5138, fork, tip, height * 0.018));
    out.push(lump([0x6f8244, 0x5f7a3c, 0x82904c][i % 3]!, height * 0.27, height * 0.07, height * 0.27, tip.x, tip.y + height * 0.02, tip.z, 1));
  }
  return out;
}

export interface WallPiece {
  x: number;
  y: number;
  z: number;
  yaw: number;
  // The piece's length, height and depth.
  w: number;
  h: number;
  d: number;
}

const WALL_LENGTH = 2.3;

// The fence: runs of stone wall pieces, no two turned or sized alike, and every fourth stretch a screen of woven reeds.
export function fence(course: BuiltCourse): { walls: WallPiece[]; screens: Part[] } {
  const { half } = CAMP;
  const walls: WallPiece[] = [];
  const screens: Part[] = [];
  const sides: { from: [number, number]; to: [number, number] }[] = [
    { from: [-half.x, -half.z], to: [half.x, -half.z] },
    { from: [half.x, -half.z], to: [half.x, half.z] },
    { from: [half.x, half.z], to: [-half.x, half.z] },
    { from: [-half.x, half.z], to: [-half.x, -half.z] },
  ];
  let n = 0;
  for (const { from, to } of sides) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(length / WALL_LENGTH);
    const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length] as const;
    const yaw = Math.atan2(-along[1], along[0]);
    const piece = length / count;
    for (let s = 0; s < count; s++, n++) {
      const at = (d: number) => [from[0] + along[0] * (s * piece + d), from[1] + along[1] * (s * piece + d)] as const;
      const [mx, mz] = at(piece / 2);
      if (n % 4 !== 2) {
        walls.push({ x: mx, y: campHeight(course, mx, mz) - 0.08 * hash(n, 1), z: mz, yaw: yaw + (hash(n, 2) < 0.5 ? 0 : Math.PI) + (hash(n, 3) - 0.5) * 0.1, w: piece * (1.02 + 0.14 * hash(n, 4)), h: 0.85 + 0.4 * hash(n, 5), d: 0.3 + 0.14 * hash(n, 6) });
        continue;
      }
      const place = (part: Part, d: number) => {
        const [x, z] = at(d);
        part.geometry.rotateY(yaw).translate(x, campHeight(course, x, z), z);
        screens.push(part);
      };
      // Upright reeds, dyed bands woven through them, between two posts.
      for (let d = 0.12; d < piece - 0.08; d += 0.11) place(box([0xc29a58, 0xa98043, 0xd4b06b][Math.floor(hash(n, d * 10) * 3)]!, 0.09, 1.4 + 0.14 * hash(d, n), 0.035, 0, 0.08), d);
      for (const [y, colour] of [[0.3, 0x6e4a2a], [0.55, 0xa33b2b], [0.68, 0x2b1c16], [0.81, 0xa33b2b], [1.22, 0x6e4a2a]] as const) {
        for (let k = 0; k < 4; k++) place(box(colour, piece / 4, 0.07, 0.06, 0, y), ((k + 0.5) * piece) / 4);
      }
      for (const d of [0.06, piece - 0.06]) place(box(0x6e4a2a, 0.12, 1.75, 0.12), d);
    }
  }
  return { walls, screens };
}
