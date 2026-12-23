import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FitSize } from './models';
import { fitted, hasModel, instantiate } from './models';
import type { ModelKey } from './modelManifest';

// The distant backdrop of the arrival (step 43a2 D3): the Atlas mountains with snowy tops on the far south and east horizon, a skyline of Marrakech between the district and them, and the minarets. Everything is beyond the district's boundary walls (x -110 to 110, z 100 to -130), has no collider, and is drawn with the scene's fog, which turns it to haze with distance; the camera's far plane is 1000 m, so every piece stays inside about 900 m.

export const DISTRICT = { x0: -110, x1: 110, z0: -130, z1: 100 };

export interface Piece {
  key: ModelKey;
  x: number;
  z: number;
  yaw: number;
  // Metres, fitted to the model's box; an axis left out follows the mean of the others.
  size: FitSize;
  // Metres the model sits under the ground: a mountain's flat skirt is buried.
  sink: number;
  // Also drawn on phones: the main range, the first massif and the minarets only, for their draw calls.
  phone: boolean;
}

export const MOUNTAIN_PIECES: readonly Piece[] = [
  // The main range, far south, and a second one round to the south-east.
  { key: 'backdrop.peaks', x: 60, z: -650, yaw: 0, size: { x: 680, y: 150, z: 320 }, sink: 0, phone: true },
  { key: 'backdrop.peaks', x: 500, z: -470, yaw: -0.8, size: { x: 520, y: 120, z: 260 }, sink: 0, phone: false },
  { key: 'backdrop.peaks', x: -420, z: -560, yaw: 0.35, size: { x: 460, y: 105, z: 240 }, sink: 0, phone: false },
  // The massifs, east and south-west.
  { key: 'backdrop.massif', x: 650, z: -110, yaw: 0, size: { x: 260, y: 150, z: 600 }, sink: 10, phone: true },
  { key: 'backdrop.massif', x: -600, z: -250, yaw: Math.PI, size: { x: 240, y: 130, z: 520 }, sink: 9, phone: false },
];

// The minarets stand among the skyline.
export const MINARET_PIECES: readonly Piece[] = [
  { key: 'backdrop.minaret', x: 60, z: -336, yaw: 0, size: { y: 70 }, sink: 0, phone: true },
  { key: 'backdrop.minaret', x: -175, z: -332, yaw: 0, size: { y: 48 }, sink: 0, phone: true },
  { key: 'backdrop.minaret', x: 332, z: -60, yaw: 0, size: { y: 54 }, sink: 0, phone: true },
  { key: 'backdrop.mosque', x: -95, z: -342, yaw: 0, size: { y: 44 }, sink: 0, phone: false },
];

export interface CityBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tower: boolean;
  // The wall's colour and the roof's, 0xRRGGBB.
  wall: number;
  roof: number;
}

// Terracotta, ochre, rose and sand: the walls of the medina and the new town.
const WALLS = [0xc7835f, 0xd29b6a, 0xc66f5c, 0xdcae82, 0xb96b51, 0xd9a38c];
const ROOFS = [0xe3c49a, 0xd8b88c, 0xe9cfa8];

// Three bands of low flat-roofed blocks with a few towers, 330 m out so the fog has put some haze on them: south of the district, and along its east and west sides. Deterministic by seed; every block is at least 60 m clear of the district.
const BANDS: readonly { axis: 'x' | 'z'; from: number; to: number; at: number }[] = [
  { axis: 'x', from: -480, to: 480, at: -330 },
  { axis: 'z', from: -330, to: 120, at: 330 },
  { axis: 'z', from: -330, to: 120, at: -330 },
];

export function citySkyline(seed: number): CityBlock[] {
  const rand = mulberry32(seed ^ 0xc17e);
  const blocks: CityBlock[] = [];
  for (const band of BANDS) {
    let cursor = band.from;
    while (cursor < band.to) {
      const along = 12 + rand() * 20;
      const depth = 14 + rand() * 20;
      const tower = rand() < 0.1;
      const w = tower ? 6 + rand() * 4 : along;
      const d = tower ? 6 + rand() * 4 : depth;
      const h = tower ? 34 + rand() * 16 : 9 + rand() * 11;
      const jitter = (rand() - 0.5) * 14;
      const mid = cursor + along / 2;
      const x = band.axis === 'x' ? mid : band.at + jitter;
      const z = band.axis === 'x' ? band.at + jitter : mid;
      blocks.push({ x, z, w: band.axis === 'x' ? w : d, d: band.axis === 'x' ? d : w, h, tower, wall: WALLS[Math.floor(rand() * WALLS.length)]!, roof: ROOFS[Math.floor(rand() * ROOFS.length)]! });
      // A gap now and then: a street.
      cursor += along + (rand() < 0.25 ? 4 + rand() * 8 : 1 + rand() * 2);
    }
  }
  return blocks;
}

const box = (width: number, height: number, depth: number, x: number, y: number, z: number, colour: number): THREE.BufferGeometry => {
  const geometry = new THREE.BoxGeometry(width, height, depth).toNonIndexed();
  geometry.translate(x, y, z);
  const rgb = new THREE.Color(colour);
  const colours = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colours.length; i += 3) colours.set([rgb.r, rgb.g, rgb.b], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.deleteAttribute('uv');
  return geometry;
};

// The blocks as one mesh: a wall box, a darker band of windows and a lighter roof slab each, vertex coloured, standing on y 0. One draw call.
export function createCityStrip(blocks: readonly CityBlock[]): THREE.Mesh | null {
  const parts: THREE.BufferGeometry[] = [];
  for (const b of blocks) {
    parts.push(box(b.w, b.h, b.d, b.x, b.h / 2, b.z, b.wall));
    parts.push(box(b.w + 0.8, 0.8, b.d + 0.8, b.x, b.h + 0.4, b.z, b.roof));
    // A darker band of windows round the block, and a second one on a tower.
    const dark = new THREE.Color(b.wall).multiplyScalar(0.68).getHex();
    for (const at of b.tower ? [0.4, 0.7] : [0.6]) parts.push(box(b.w + 0.3, Math.max(1.4, b.h * 0.14), b.d + 0.3, b.x, b.h * at, b.z, dark));
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  mesh.name = 'backdrop-city';
  return mesh;
}

function pieceMesh(piece: Piece): THREE.Group | null {
  if (!hasModel(piece.key)) return null;
  const model = instantiate(piece.key);
  if (!model) return null;
  const root = fitted(model, piece.size, piece.yaw);
  root.position.set(piece.x, -piece.sink, piece.z);
  return root;
}

export interface Backdrop {
  group: THREE.Group;
  // The draw calls it adds: the city strip, and each mesh of each model.
  drawCalls: number;
}

export function createBackdrop(seed: number, phone = false): Backdrop {
  const group = new THREE.Group();
  group.name = 'backdrop';
  let drawCalls = 0;
  const city = createCityStrip(citySkyline(seed));
  if (city) {
    group.add(city);
    drawCalls++;
  }
  for (const piece of [...MOUNTAIN_PIECES, ...MINARET_PIECES].filter((p) => !phone || p.phone)) {
    const root = pieceMesh(piece);
    if (!root) continue;
    group.add(root);
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) drawCalls++;
    });
  }
  return { group, drawCalls };
}
