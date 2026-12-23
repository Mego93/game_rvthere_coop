import { ARRIVAL_ROUTES, terrainHeightAt, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BACKDROPS, BACKDROP_SINK, DECK_TOP, buildingOf } from './arrivalLayout';
import { groundTexture } from './groundTextures';

// The ground of the places that were plain: the forecourt's gardens, the car park's deck, and the building beyond the east wall.

// The paints of the hire cars.
export const CAR_PAINTS = [0xe9e7e0, 0xc4a976, 0x8c9196, 0x7d2226, 0x2f5542, 0x5d86b3];

export type GardenKind = 'gravel' | 'gravel-dark' | 'dry' | 'cover' | 'path' | 'edge';

// Paved paths over the gardens: x0, z0, x1, z1. Two lead north to the taxi rank.
export const GARDEN_PATHS: readonly (readonly [number, number, number, number])[] = [
  [-30, -36, -30, -62], [-50, -36, -50, -62], [-18, -48, -62, -48], [16, -54, 40, -54],
];
const PATH_HALF = 1.1;
const EDGE = 0.4;
const GARDENS = [{ x0: -62, x1: -18, z0: -62, z1: -36 }, { x0: 16, x1: 40, z0: -62, z1: -36 }];
const CELL = 0.5;
const COLOURS: Record<GardenKind, number> = { gravel: 0xb4ab9c, 'gravel-dark': 0x8d8376, dry: 0xc0ac62, cover: 0x668a47, path: 0xe6ded0, edge: 0xa5654a };

const distanceTo = (x: number, z: number, [x0, z0, x1, z1]: readonly [number, number, number, number]): number => {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - t * dx, z - z0 - t * dz);
};

const hash = (i: number, j: number): number => {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// Smooth noise from 0 to 1, its blobs `size` metres across.
function noise(x: number, z: number, size: number): number {
  const i = Math.floor(x / size);
  const j = Math.floor(z / size);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const u = fade(x / size - i);
  const v = fade(z / size - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

export function gardenKind(x: number, z: number): GardenKind {
  const path = Math.min(...GARDEN_PATHS.map((p) => distanceTo(x, z, p)));
  if (path < PATH_HALF) return 'path';
  if (path < PATH_HALF + EDGE) return 'edge';
  const planted = noise(x, z, 4.5);
  if (planted > 0.62) return 'cover';
  if (planted < 0.36) return 'dry';
  return noise(x + 31, z - 17, 3) > 0.52 ? 'gravel-dark' : 'gravel';
}

interface Cell {
  x0: number;
  z0: number;
}

export function createGardens(course: BuiltCourse, options: { flat: boolean }): THREE.Mesh {
  const positions: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const colour = new THREE.Color();
  const cells: Cell[] = GARDENS.flatMap((g) => {
    const out: Cell[] = [];
    for (let x0 = g.x0; x0 < g.x1; x0 += CELL) for (let z0 = g.z0; z0 < g.z1; z0 += CELL) out.push({ x0, z0 });
    return out;
  });
  for (const { x0, z0 } of cells) {
    const kind = gardenKind(x0 + CELL / 2, z0 + CELL / 2);
    // Grain within a kind; the paths are slabs a metre square.
    const shade = kind === 'path' ? 0.9 + 0.12 * hash(Math.floor(x0), Math.floor(z0)) : 0.86 + 0.24 * hash(x0 * 2, z0 * 2);
    colour.setHex(COLOURS[kind], THREE.SRGBColorSpace).multiplyScalar(shade);
    for (const [dx, dz] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const x = x0 + dx * CELL;
      const z = z0 + dz * CELL;
      positions.push(x, (terrainHeightAt(course, x, z) ?? 0) + 0.025, z);
      colours.push(colour.r, colour.g, colour.b);
      uvs.push(x / 3, z / 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const map = options.flat ? null : groundTexture('gravel', 'diffuse');
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  mesh.name = 'gardens';
  return mesh;
}

const offRoutes = (x: number, z: number) => ARRIVAL_ROUTES.every((r) => r.points.every((b, i) => i === 0 || distanceTo(x, z, [r.points[i - 1]!.x, r.points[i - 1]!.z, b.x, b.z]) > 1.4));
const inGardens = (x: number, z: number) => GARDENS.some((g) => x > g.x0 + 0.8 && x < g.x1 - 0.8 && z > g.z0 + 0.8 && z < g.z1 - 0.8);

// Clipped hedges beside the paths, a length every few metres on either side: soft, like the shrubs.
export function gardenHedges(): { x: number; z: number; turn: number }[] {
  const out: { x: number; z: number; turn: number }[] = [];
  const beside = PATH_HALF + EDGE + 0.35;
  for (const [x0, z0, x1, z1] of GARDEN_PATHS) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / length, (z1 - z0) / length];
    for (let at = 2.5; at < length - 1; at += 4) {
      for (const side of [-1, 1]) {
        const x = x0 + ux * at - uz * side * beside;
        const z = z0 + uz * at + ux * side * beside;
        const clear = GARDEN_PATHS.every((p) => [-0.9, 0, 0.9].every((s) => distanceTo(x + ux * s, z + uz * s, p) > PATH_HALF + EDGE));
        if (clear && inGardens(x, z) && offRoutes(x, z)) out.push({ x, z, turn: Math.atan2(-uz, ux) });
      }
    }
  }
  return out;
}

export interface Shrub {
  x: number;
  z: number;
  size: number;
}

// Low shrubs along the paths and in the ground cover: soft, so no collider, and off the walk lines.
export function gardenShrubs(): Shrub[] {
  const out: Shrub[] = [];
  for (const g of GARDENS) {
    for (let x = g.x0 + 0.8; x < g.x1 - 0.5; x += 1.3) {
      for (let z = g.z0 + 0.8; z < g.z1 - 0.5; z += 1.3) {
        const px = x + (hash(x, z) - 0.5) * 0.8;
        const pz = z + (hash(z, x) - 0.5) * 0.8;
        const kind = gardenKind(px, pz);
        const beside = GARDEN_PATHS.some((p) => Math.abs(distanceTo(px, pz, p) - PATH_HALF - EDGE - 0.5) < 0.45);
        if (kind === 'path' || kind === 'edge' || !offRoutes(px, pz)) continue;
        if (!(beside ? hash(px, 7) > 0.35 : kind === 'cover' && hash(px, 3) > 0.45)) continue;
        out.push({ x: px, z: pz, size: 0.25 + 0.3 * hash(pz, 5) });
      }
    }
  }
  return out;
}

export function createDeck(course: BuiltCourse, options: { flat: boolean }): THREE.Mesh {
  const park = buildingOf('carPark');
  const geometry = new THREE.PlaneGeometry(park.size.x, park.size.z).rotateX(-Math.PI / 2);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * park.size.x) / 6, (uv.getY(i) * park.size.z) / 6);
  const map = options.flat ? null : groundTexture('asphalt', 'diffuse');
  // Old asphalt, greyer than the road below.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, color: map ? 0xc9c6c0 : 0x5b5b5e, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  mesh.position.set(park.center.x, DECK_TOP + 0.004, park.center.z);
  mesh.receiveShadow = true;
  mesh.name = 'deck';
  return mesh;
}

const DEPOT_WALL = 0xd2a679;
const DEPOT_BASE = 0x9c6f52;
const DEPOT_TRIM = 0xefe4cd;
const DEPOT_GLASS = 0x33506b;
const DEPOT_SHUTTER = 0x3d7261;

export function createDepot(): THREE.Mesh {
  const b = BACKDROPS.find((q) => q.key === 'airport.shop')!;
  const { x: w, y: h, z: d } = b.size;
  const parts: THREE.BufferGeometry[] = [];
  const colour = new THREE.Color();
  const block = (hex: number, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y + sy / 2, z);
    g.deleteAttribute('uv');
    colour.setHex(hex, THREE.SRGBColorSpace);
    const count = g.getAttribute('position').count;
    const own = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colour.toArray(own, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(own, 3));
    parts.push(g);
  };
  block(DEPOT_WALL, w, h, d, 0, 0, 0);
  block(DEPOT_BASE, w + 0.2, 1.4, d + 0.2, 0, 0, 0);
  block(DEPOT_TRIM, w + 0.8, 0.45, d + 0.8, 0, h - 0.25, 0);
  block(DEPOT_BASE, w - 1, 0.7, d - 1, 0, h + 0.2, 0);
  // Two floors of windows on the three faces seen from the district; every third one shuttered.
  const faces: { length: number; at: (s: number, y: number, hex: number, width: number, height: number, out: number) => void }[] = [
    { length: d, at: (s, y, hex, width, height, out) => block(hex, out, height, width, -w / 2, y, s) },
    { length: w, at: (s, y, hex, width, height, out) => block(hex, width, height, out, s, y, -d / 2) },
    { length: w, at: (s, y, hex, width, height, out) => block(hex, width, height, out, s, y, d / 2) },
  ];
  for (const face of faces) {
    const count = Math.floor(face.length / 4);
    for (let floor = 0; floor < 2; floor++) {
      for (let i = 0; i < count; i++) {
        const s = (i - (count - 1) / 2) * 4;
        const y = 2.2 + floor * 3;
        face.at(s, y - 0.15, DEPOT_TRIM, 2.3, 2.1, 0.16);
        face.at(s, y, (i + floor) % 3 === 0 ? DEPOT_SHUTTER : DEPOT_GLASS, 2, 1.8, 0.24);
      }
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
  for (const part of parts) part.dispose();
  mesh.position.set(b.x, -BACKDROP_SINK, b.z);
  mesh.name = 'depot';
  return mesh;
}
