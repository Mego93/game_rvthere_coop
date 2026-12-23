import { mulberry32, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { KERB_COLOUR, arrivalKerbs, arrivalMarkings, contactShadows, markingCorners, type Marking, type MarkingLayer } from './arrivalMarkings';
import type { PropPlacement } from './dressMap';
import { createSurfaceMeshes } from './arrivalSurfaces';
import { mergeBoxes, toGeometry } from './groundMerge';
import { groundTexture } from './groundTextures';
import { canvasTexture } from './signTexture';

// The picture cells of an atlas, in pixels from its top left: [x, y, width, height].
export type CellRect = readonly [number, number, number, number];

export interface Atlas {
  texture: THREE.Texture | null;
  width: number;
  height: number;
  cells: Readonly<Record<string, CellRect>>;
}

// The default atlases are drawn in code. A later pass can hand `createGroundDetail` atlases of its own with the same cell names.
export const PAINT_CELLS: Readonly<Record<string, CellRect>> = {
  solid: [8, 8, 32, 32],
  arrow: [64, 8, 128, 256],
  taxi: [224, 8, 512, 128],
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`d${i}`, [8 + i * 72, 280, 64, 96] as const])),
};
export const PAINT_SIZE = { width: 768, height: 384 };

export const DIRT_CELLS: Readonly<Record<string, CellRect>> = {
  'stain-a': [8, 8, 256, 256],
  'stain-b': [280, 8, 256, 256],
  tyre: [552, 8, 64, 512],
  'crack-a': [632, 8, 256, 256],
  'crack-b': [8, 280, 256, 256],
  drain: [280, 280, 128, 128],
  blob: [424, 280, 256, 256],
  edge: [696, 280, 128, 256],
};
export const DIRT_SIZE = { width: 904, height: 544 };

const cell = (cells: Readonly<Record<string, CellRect>>, name: string): CellRect => cells[name] ?? cells.solid ?? [0, 0, 1, 1];

function speckle(context: CanvasRenderingContext2D, rect: CellRect, seed: number, amount: number): void {
  const rand = mulberry32(seed);
  context.save();
  context.globalCompositeOperation = 'destination-out';
  const [x, y, w, h] = rect;
  for (let i = 0; i < amount; i++) {
    context.fillStyle = `rgba(0,0,0,${0.15 + rand() * 0.35})`;
    context.fillRect(x + rand() * w, y + rand() * h, 1 + rand() * 3, 1 + rand() * 3);
  }
  context.restore();
}

export function drawPaintAtlas(context: CanvasRenderingContext2D): void {
  context.clearRect(0, 0, PAINT_SIZE.width, PAINT_SIZE.height);
  context.fillStyle = '#ffffff';
  const [sx, sy, sw, sh] = PAINT_CELLS.solid!;
  context.fillRect(sx, sy, sw, sh);
  // An arrow pointing up the cell.
  const [ax, ay] = PAINT_CELLS.arrow!;
  context.beginPath();
  for (const [px, py] of [[64, 6], [118, 100], [88, 100], [88, 250], [40, 250], [40, 100], [10, 100]] as const) context.lineTo(ax + px, ay + py);
  context.closePath();
  context.fill();
  speckle(context, PAINT_CELLS.arrow!, 11, 260);
  const [tx, ty, tw, th] = PAINT_CELLS.taxi!;
  context.font = '800 118px system-ui, "Arial Black", Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('TAXI', tx + tw / 2, ty + th / 2 + 6, tw - 24);
  speckle(context, PAINT_CELLS.taxi!, 12, 700);
  context.font = '800 92px system-ui, "Arial Black", Arial, sans-serif';
  for (let i = 0; i < 10; i++) {
    const [x, y, w, h] = PAINT_CELLS[`d${i}`]!;
    context.fillText(String(i), x + w / 2, y + h / 2 + 4, w);
  }
}

function blotch(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, rgb: string, alpha: number): void {
  const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
  gradient.addColorStop(0.6, `rgba(${rgb},${alpha * 0.6})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.fill();
}

function crack(context: CanvasRenderingContext2D, rect: CellRect, seed: number): void {
  const rand = mulberry32(seed);
  const [x, y, w, h] = rect;
  context.strokeStyle = 'rgba(8,8,8,0.85)';
  context.lineCap = 'round';
  const walk = (px: number, py: number, angle: number, steps: number, width: number) => {
    context.lineWidth = width;
    for (let i = 0; i < steps; i++) {
      angle += (rand() - 0.5) * 1.1;
      const nx = px + Math.cos(angle) * 14;
      const ny = py + Math.sin(angle) * 14;
      if (nx < 6 || ny < 6 || nx > w - 6 || ny > h - 6) break;
      context.beginPath();
      context.moveTo(x + px, y + py);
      context.lineTo(x + nx, y + ny);
      context.stroke();
      px = nx;
      py = ny;
      if (rand() < 0.16) walk(px, py, angle + (rand() < 0.5 ? 1 : -1) * (0.5 + rand() * 0.6), 4 + Math.floor(rand() * 5), Math.max(1, width - 1.2));
    }
  };
  walk(8, 20 + rand() * (h - 40), rand() * 0.8 - 0.4, 22, 3.4);
}

export function drawDirtAtlas(context: CanvasRenderingContext2D): void {
  context.clearRect(0, 0, DIRT_SIZE.width, DIRT_SIZE.height);
  const rand = mulberry32(21);
  // Oil and wet patches: dark, uneven.
  const [ox, oy] = DIRT_CELLS['stain-a']!;
  for (let i = 0; i < 7; i++) blotch(context, ox + 128 + (rand() - 0.5) * 110, oy + 128 + (rand() - 0.5) * 110, 40 + rand() * 50, '14,11,8', 0.5 + rand() * 0.3);
  // Dust drifted from the desert: pale and sandy.
  const [dx, dy] = DIRT_CELLS['stain-b']!;
  for (let i = 0; i < 9; i++) blotch(context, dx + 128 + (rand() - 0.5) * 130, dy + 128 + (rand() - 0.5) * 130, 30 + rand() * 55, '204,176,128', 0.28 + rand() * 0.2);
  // Two tyre tracks with ragged ends.
  const [tx, ty, , th] = DIRT_CELLS.tyre!;
  for (const lane of [14, 48]) {
    const fade = context.createLinearGradient(0, ty, 0, ty + th);
    fade.addColorStop(0, 'rgba(10,9,8,0)');
    fade.addColorStop(0.18, 'rgba(10,9,8,0.8)');
    fade.addColorStop(0.82, 'rgba(10,9,8,0.8)');
    fade.addColorStop(1, 'rgba(10,9,8,0)');
    context.fillStyle = fade;
    context.fillRect(tx + lane - 6, ty, 12, th);
  }
  speckle(context, DIRT_CELLS.tyre!, 31, 900);
  crack(context, DIRT_CELLS['crack-a']!, 41);
  crack(context, DIRT_CELLS['crack-b']!, 42);
  // A drain: a stone frame round a dark grate.
  const [gx, gy, gw, gh] = DIRT_CELLS.drain!;
  context.fillStyle = '#7e7b73';
  context.fillRect(gx, gy, gw, gh);
  context.fillStyle = '#121212';
  context.fillRect(gx + 10, gy + 10, gw - 20, gh - 20);
  context.fillStyle = '#4b4b4b';
  for (let i = 0; i < 7; i++) context.fillRect(gx + 14 + i * 14, gy + 12, 6, gh - 24);
  // A soft round shadow and a soft edge, darkest at the top of the picture.
  const [bx, by, bw, bh] = DIRT_CELLS.blob!;
  const round = context.createRadialGradient(bx + bw / 2, by + bh / 2, 0, bx + bw / 2, by + bh / 2, bw / 2);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) round.addColorStop(t, `rgba(0,0,0,${0.9 * (1 - t) ** 1.6})`);
  context.fillStyle = round;
  context.fillRect(bx, by, bw, bh);
  const [ex, ey, ew, eh] = DIRT_CELLS.edge!;
  const edge = context.createLinearGradient(0, ey, 0, ey + eh);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) edge.addColorStop(t, `rgba(0,0,0,${1 - t ** 0.7})`);
  context.fillStyle = edge;
  context.fillRect(ex, ey, ew, eh);
}

export function defaultAtlases(): { paint: Atlas; dirt: Atlas } {
  const paint = canvasTexture(PAINT_SIZE.width, PAINT_SIZE.height, (context) => drawPaintAtlas(context));
  const dirt = canvasTexture(DIRT_SIZE.width, DIRT_SIZE.height, (context) => drawDirtAtlas(context));
  return {
    paint: { texture: paint, ...PAINT_SIZE, cells: PAINT_CELLS },
    dirt: { texture: dirt, ...DIRT_SIZE, cells: DIRT_CELLS },
  };
}

// One mesh for all the marks of a layer: a quad each, its picture cell as uvs and its colour and strength as vertex colours.
export function markingGeometry(marks: readonly Marking[], atlas: Atlas): THREE.BufferGeometry {
  const positions = new Float32Array(marks.length * 12);
  const normals = new Float32Array(marks.length * 12);
  const uvs = new Float32Array(marks.length * 8);
  const colours = new Float32Array(marks.length * 16);
  const indices = new Uint32Array(marks.length * 6);
  const colour = new THREE.Color();
  marks.forEach((m, i) => {
    const [cx, cy, cw, ch] = cell(atlas.cells, m.cell);
    const u0 = cx / atlas.width;
    const u1 = (cx + cw) / atlas.width;
    const vTop = 1 - cy / atlas.height;
    const vBottom = 1 - (cy + ch) / atlas.height;
    const corners = markingCorners(m);
    const picture = [[u0, vTop], [u1, vTop], [u1, vBottom], [u0, vBottom]] as const;
    colour.setHex(m.colour, THREE.SRGBColorSpace);
    for (let k = 0; k < 4; k++) {
      const at = i * 4 + k;
      positions.set([corners[k]!.x, m.y, corners[k]!.z], at * 3);
      normals.set([0, 1, 0], at * 3);
      uvs.set(picture[k]!, at * 2);
      colours.set([colour.r, colour.g, colour.b, m.alpha], at * 4);
    }
    indices.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

function decalMaterial(atlas: Atlas, lite: boolean): THREE.MeshStandardMaterial {
  const map = atlas.texture;
  if (map) map.anisotropy = lite ? 1 : 4;
  return new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

export interface GroundDetailOptions {
  // Touch or software GL: contact shadows are blobs in the dirt mesh, and the sun's shadow map is not used.
  phone: boolean;
  seed: number;
  // Software GL: flat colours, no textures.
  flat?: boolean;
  // The dressing the contact shadows go under; only used on a phone.
  placements?: readonly PropPlacement[];
  atlases?: Partial<Record<MarkingLayer, Atlas>>;
}

export interface GroundDetail {
  group: THREE.Group;
  // The draw calls these meshes add: the paving, concrete and grass (two on a phone, four on a desktop), the paint, the dirt (with the blobs on a phone) and the kerbs.
  drawCalls: number;
  marks: Marking[];
}

export function createGroundDetail(course: BuiltCourse, options: GroundDetailOptions): GroundDetail {
  const group = new THREE.Group();
  group.name = 'ground-detail';
  const defaults = options.atlases?.paint && options.atlases?.dirt ? null : defaultAtlases();
  const atlas = (layer: MarkingLayer): Atlas => options.atlases?.[layer] ?? defaults![layer];
  for (const mesh of [...createSurfaceMeshes(course, { phone: options.phone, flat: options.flat }).group.children]) group.add(mesh);
  const marks = arrivalMarkings(course, options.seed);
  const shadows = options.phone ? contactShadows(course, options.placements ?? []) : [];
  const layers: MarkingLayer[] = ['paint', 'dirt'];
  for (const layer of layers) {
    const list = [...marks, ...shadows].filter((m) => m.layer === layer);
    if (list.length === 0) continue;
    const mesh = new THREE.Mesh(markingGeometry(list, atlas(layer)), decalMaterial(atlas(layer), options.phone));
    mesh.name = `ground-${layer}`;
    mesh.receiveShadow = !options.phone;
    mesh.frustumCulled = false;
    mesh.renderOrder = layer === 'paint' ? 1 : 2;
    group.add(mesh);
  }
  const merged = mergeBoxes(arrivalKerbs(course), 1);
  if (merged) {
    // The kerb stone is a texture where it loaded, tinted to the paving; a flat colour otherwise.
    const map = options.flat ? null : groundTexture('kerb', 'diffuse');
    if (map) map.anisotropy = options.phone ? 1 : 4;
    const normalMap = options.flat || options.phone ? null : groundTexture('kerb', 'normal');
    const kerbs = new THREE.Mesh(toGeometry(merged), new THREE.MeshStandardMaterial({ color: map ? 0xf0ebe0 : KERB_COLOUR, map, normalMap, roughness: 0.9, metalness: 0 }));
    kerbs.name = 'ground-kerbs';
    kerbs.castShadow = !options.phone;
    kerbs.receiveShadow = !options.phone;
    group.add(kerbs);
  }
  return { group, drawCalls: group.children.length, marks };
}
