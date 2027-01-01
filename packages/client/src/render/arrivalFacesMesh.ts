import type { BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIRPORT_SIGN, LATTICE_TILE, arrivalFaces, drawAirportSign, drawLattice, latticeScreen, type FaceBox, type FaceLight, type FacePanel } from './arrivalFaces';
import type { Atlas, CellRect } from './arrivalGround';
import { canvasTexture } from './signTexture';

const POSTER_W = 192;
const POSTER_H = 272;
const FLAG_W = 150;
const FLAG_H = 100;

// The picture cells of the signs atlas: posters, flags, wayfinding boards and the level sign.
export const SIGN_CELLS: Readonly<Record<string, CellRect>> = {
  'poster-atlas': [8, 8, POSTER_W, POSTER_H],
  'poster-koutoubia': [212, 8, POSTER_W, POSTER_H],
  'poster-majorelle': [416, 8, POSTER_W, POSTER_H],
  'poster-palms': [620, 8, POSTER_W, POSTER_H],
  'poster-desert': [824, 8, POSTER_W, POSTER_H],
  'flag-ma': [8, 296, FLAG_W, FLAG_H],
  'flag-fr': [170, 296, FLAG_W, FLAG_H],
  'flag-es': [332, 296, FLAG_W, FLAG_H],
  'flag-it': [494, 296, FLAG_W, FLAG_H],
  'flag-de': [656, 296, FLAG_W, FLAG_H],
  'flag-nl': [818, 296, FLAG_W, FLAG_H],
  'way-service': [8, 420, 480, 104],
  'way-taxi': [504, 420, 480, 104],
  'way-parking': [8, 540, 480, 104],
  level: [504, 540, 260, 100],
};
export const SIGN_SIZE = { width: 1024, height: 664 };

function caption(context: CanvasRenderingContext2D, rect: CellRect, text: string): void {
  const [x, y, w, h] = rect;
  context.fillStyle = 'rgba(15,20,30,0.78)';
  context.fillRect(x, y + h - 44, w, 44);
  context.fillStyle = '#ffffff';
  context.font = '700 24px system-ui, Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, x + w / 2, y + h - 22, w - 16);
}

function poster(context: CanvasRenderingContext2D, name: string, text: string, paint: (x: number, y: number, w: number, h: number) => void): void {
  const rect = SIGN_CELLS[name]!;
  const [x, y, w, h] = rect;
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  paint(x, y, w, h - 44);
  caption(context, rect, text);
  context.restore();
  context.strokeStyle = '#f4f1e8';
  context.lineWidth = 8;
  context.strokeRect(x + 4, y + 4, w - 8, h - 8);
}

const sky = (context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, top: string, bottom: string) => {
  const gradient = context.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  context.fillStyle = gradient;
  context.fillRect(x, y, w, h);
};

const polygon = (context: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], fill: string) => {
  context.fillStyle = fill;
  context.beginPath();
  points.forEach(([px, py], i) => (i === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
  context.closePath();
  context.fill();
};

function palm(context: CanvasRenderingContext2D, x: number, base: number, height: number, colour: string): void {
  context.strokeStyle = colour;
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(x, base);
  context.quadraticCurveTo(x + 8, base - height / 2, x + 3, base - height);
  context.stroke();
  for (let i = 0; i < 7; i++) {
    const angle = -Math.PI + (i * Math.PI) / 6;
    context.beginPath();
    context.moveTo(x + 3, base - height);
    context.quadraticCurveTo(x + 3 + Math.cos(angle) * 20, base - height - 14 + Math.sin(angle) * 12, x + 3 + Math.cos(angle) * 34, base - height + 10 + Math.sin(angle) * 6);
    context.stroke();
  }
}

function drawFlags(context: CanvasRenderingContext2D): void {
  const fill = (name: string, parts: readonly (readonly [number, number, number, number, string])[]) => {
    const [x, y, w, h] = SIGN_CELLS[name]!;
    for (const [px, py, pw, ph, colour] of parts) {
      context.fillStyle = colour;
      context.fillRect(x + px * w, y + py * h, pw * w + 1, ph * h + 1);
    }
  };
  fill('flag-ma', [[0, 0, 1, 1, '#c1272d']]);
  const [mx, my, mw, mh] = SIGN_CELLS['flag-ma']!;
  context.strokeStyle = '#006233';
  context.lineWidth = 5;
  context.beginPath();
  const cx = mx + mw / 2;
  const cy = my + mh / 2;
  const r = mh * 0.32;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.stroke();
  fill('flag-fr', [[0, 0, 1 / 3, 1, '#0055a4'], [1 / 3, 0, 1 / 3, 1, '#ffffff'], [2 / 3, 0, 1 / 3, 1, '#ef4135']]);
  fill('flag-es', [[0, 0, 1, 0.25, '#aa151b'], [0, 0.25, 1, 0.5, '#f1bf00'], [0, 0.75, 1, 0.25, '#aa151b']]);
  fill('flag-it', [[0, 0, 1 / 3, 1, '#009246'], [1 / 3, 0, 1 / 3, 1, '#ffffff'], [2 / 3, 0, 1 / 3, 1, '#ce2b37']]);
  fill('flag-de', [[0, 0, 1, 1 / 3, '#111111'], [0, 1 / 3, 1, 1 / 3, '#dd0000'], [0, 2 / 3, 1, 1 / 3, '#ffce00']]);
  fill('flag-nl', [[0, 0, 1, 1 / 3, '#ae1c28'], [0, 1 / 3, 1, 1 / 3, '#ffffff'], [0, 2 / 3, 1, 1 / 3, '#21468b']]);
}

function board(context: CanvasRenderingContext2D, name: string, background: string, lines: readonly [string, number][]): void {
  const [x, y, w, h] = SIGN_CELLS[name]!;
  context.fillStyle = background;
  context.fillRect(x, y, w, h);
  context.strokeStyle = '#f2c14e';
  context.lineWidth = 5;
  context.strokeRect(x + 6, y + 6, w - 12, h - 12);
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const total = lines.reduce((sum, [, size]) => sum + size, 0);
  let at = y + (h - total) / 2;
  for (const [text, size] of lines) {
    context.font = `700 ${size}px "Segoe UI", system-ui, Arial, sans-serif`;
    context.fillText(text, x + w / 2, at + size / 2, w - 30);
    at += size;
  }
}

export function drawSignsAtlas(context: CanvasRenderingContext2D): void {
  context.clearRect(0, 0, SIGN_SIZE.width, SIGN_SIZE.height);
  poster(context, 'poster-atlas', 'Atlas', (x, y, w, h) => {
    sky(context, x, y, w, h, '#7fb2e6', '#e9f1f7');
    polygon(context, [[x, y + h], [x + 50, y + h * 0.45], [x + 90, y + h * 0.6], [x + 130, y + h * 0.3], [x + w, y + h * 0.7], [x + w, y + h]], '#53647a');
    polygon(context, [[x + 130, y + h * 0.3], [x + 112, y + h * 0.43], [x + 126, y + h * 0.4], [x + 138, y + h * 0.45], [x + 150, y + h * 0.4]], '#ffffff');
    polygon(context, [[x + 50, y + h * 0.45], [x + 36, y + h * 0.56], [x + 50, y + h * 0.53], [x + 62, y + h * 0.58]], '#ffffff');
    context.fillStyle = '#e4cd9c';
    context.fillRect(x, y + h * 0.82, w, h * 0.18);
  });
  poster(context, 'poster-koutoubia', 'Koutoubia', (x, y, w, h) => {
    sky(context, x, y, w, h, '#f08a4b', '#ffd9a0');
    context.fillStyle = '#6b3b2a';
    context.fillRect(x + 62, y + h * 0.3, 44, h * 0.7);
    context.fillRect(x + 76, y + h * 0.22, 16, h * 0.08);
    polygon(context, [[x + 84, y + h * 0.1], [x + 90, y + h * 0.22], [x + 78, y + h * 0.22]], '#6b3b2a');
    palm(context, x + 148, y + h, 80, '#3d2a1c');
    palm(context, x + 30, y + h, 56, '#3d2a1c');
  });
  poster(context, 'poster-majorelle', 'Majorelle', (x, y, w, h) => {
    context.fillStyle = '#2748c9';
    context.fillRect(x, y, w, h);
    context.fillStyle = '#f2c230';
    context.fillRect(x + 20, y + h * 0.62, 56, h * 0.38);
    context.fillRect(x + 108, y + h * 0.7, 64, h * 0.3);
    context.fillStyle = '#2e8b57';
    for (let i = 0; i < 5; i++) context.fillRect(x + 30 + i * 30, y + h * 0.3 + (i % 2) * 24, 10, h * 0.4);
    context.fillStyle = '#d96a3a';
    context.fillRect(x + 100, y + h * 0.58, 20, 18);
  });
  poster(context, 'poster-palms', 'Palmeraie', (x, y, w, h) => {
    sky(context, x, y, w, h, '#9fd6d0', '#f3efd6');
    palm(context, x + 40, y + h, 110, '#235c3f');
    palm(context, x + 100, y + h, 150, '#2c7048');
    palm(context, x + 152, y + h, 96, '#235c3f');
  });
  poster(context, 'poster-desert', 'Agafay', (x, y, w, h) => {
    sky(context, x, y, w, h, '#f6c27a', '#fbe3b8');
    polygon(context, [[x, y + h], [x, y + h * 0.65], [x + 70, y + h * 0.5], [x + 150, y + h * 0.7], [x + w, y + h * 0.58], [x + w, y + h]], '#d9894a');
    polygon(context, [[x, y + h], [x + 40, y + h * 0.82], [x + 120, y + h * 0.9], [x + w, y + h * 0.78], [x + w, y + h]], '#b8683a');
    context.fillStyle = '#fff1c4';
    context.beginPath();
    context.arc(x + 130, y + h * 0.28, 22, 0, Math.PI * 2);
    context.fill();
  });
  drawFlags(context);
  board(context, 'way-service', '#2a6b4a', [['Navette · Shuttle', 44], ['الحافلة', 40]]);
  board(context, 'way-taxi', '#17395f', [['Taxi', 48], ['طاكسي', 40]]);
  board(context, 'way-parking', '#17395f', [['P  Parking', 44], ['Car Rental · Location', 30]]);
  board(context, 'level', '#1f7a4d', [['P  Level 1', 44], ['Niveau 1', 28]]);
}

export function defaultSignsAtlas(): Atlas {
  return { texture: canvasTexture(SIGN_SIZE.width, SIGN_SIZE.height, (context) => drawSignsAtlas(context)), ...SIGN_SIZE, cells: SIGN_CELLS };
}

const MATRIX = new THREE.Matrix4();
const ROTATION = new THREE.Euler(0, 0, 0, 'YXZ');
const QUATERNION = new THREE.Quaternion();

// Every box as one geometry, its colour a vertex colour.
export function boxesGeometry(boxes: readonly FaceBox[]): THREE.BufferGeometry | null {
  if (boxes.length === 0) return null;
  const colour = new THREE.Color();
  const parts = boxes.map((b) => {
    const geometry = new THREE.BoxGeometry(b.w, b.h, b.d);
    ROTATION.set(b.pitch, b.yaw, 0, 'YXZ');
    QUATERNION.setFromEuler(ROTATION);
    geometry.applyMatrix4(MATRIX.compose(new THREE.Vector3(b.x, b.y, b.z), QUATERNION, new THREE.Vector3(1, 1, 1)));
    colour.setHex(b.colour, THREE.SRGBColorSpace);
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geometry;
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

// Every panel as a quad with its atlas cell as uvs.
export function panelsGeometry(panels: readonly FacePanel[], atlas: Atlas): THREE.BufferGeometry | null {
  if (panels.length === 0) return null;
  const positions = new Float32Array(panels.length * 12);
  const normals = new Float32Array(panels.length * 12);
  const uvs = new Float32Array(panels.length * 8);
  const indices = new Uint32Array(panels.length * 6);
  panels.forEach((p, i) => {
    const [cx, cy, cw, ch] = atlas.cells[p.cell] ?? [0, 0, 1, 1];
    const u0 = cx / atlas.width;
    const u1 = (cx + cw) / atlas.width;
    const vTop = 1 - cy / atlas.height;
    const vBottom = 1 - (cy + ch) / atlas.height;
    const rx = Math.cos(p.yaw) * (p.w / 2);
    const rz = -Math.sin(p.yaw) * (p.w / 2);
    const corners = [[-1, -1, u0, vBottom], [1, -1, u1, vBottom], [1, 1, u1, vTop], [-1, 1, u0, vTop]] as const;
    corners.forEach(([sr, su, u, v], k) => {
      const at = i * 4 + k;
      positions.set([p.x + sr * rx, p.y + (su * p.h) / 2, p.z + sr * rz], at * 3);
      normals.set([Math.sin(p.yaw), 0, Math.cos(p.yaw)], at * 3);
      uvs.set([u, v], at * 2);
    });
    indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

function glowTexture(): THREE.CanvasTexture | null {
  return canvasTexture(64, 64, (context, w, h) => {
    const gradient = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, 'rgba(255,236,190,1)');
    gradient.addColorStop(0.3, 'rgba(255,214,140,0.45)');
    gradient.addColorStop(1, 'rgba(255,200,120,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
  });
}

// One additive point sprite at each light: the glow of a lamp or a sign at dusk.
function glowPoints(lights: readonly FaceLight[]): THREE.Points {
  const positions = new Float32Array(lights.length * 3);
  lights.forEach((l, i) => positions.set([l.x, l.y, l.z], i * 3));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: glowTexture(), color: 0xffd9a0, size: 3.2, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.name = 'faces-glow';
  points.frustumCulled = false;
  return points;
}

// The lattice in two sheets, the shaded one behind giving it a thickness.
function latticeMesh(course: BuiltCourse): THREE.Mesh | null {
  const map = canvasTexture(256, Math.round((256 * LATTICE_TILE.h) / LATTICE_TILE.w), drawLattice);
  if (!map) return null;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const { x0, x1, y0, y1, z } = latticeScreen(course);
  const sheets = [{ back: 0.16, shade: 0.62 }, { back: 0, shade: 1 }].map(({ back, shade }) => {
    const sheet = new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateY(Math.PI).translate((x0 + x1) / 2, (y0 + y1) / 2, z + back);
    const uv = sheet.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / LATTICE_TILE.w, (uv.getY(i) * (y1 - y0)) / LATTICE_TILE.h);
    sheet.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(shade), 3));
    return sheet;
  });
  // The front looks north, away from the sun: a little light of its own keeps it white.
  return new THREE.Mesh(mergeGeometries(sheets), new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }));
}

export interface FaceMeshOptions {
  phone: boolean;
  // Desktop at dusk or night: the signs and the lamps are lit and glow.
  lit: boolean;
  atlas?: Atlas;
}

export interface FaceMeshes {
  group: THREE.Group;
  // The draw calls these meshes add.
  drawCalls: number;
}

export function createFaceMeshes(course: BuiltCourse, options: FaceMeshOptions): FaceMeshes {
  const group = new THREE.Group();
  group.name = 'faces';
  const faces = arrivalFaces(course);
  const shadows = !options.phone;
  const add = (mesh: THREE.Mesh | THREE.Points, name: string, cast = false) => {
    mesh.name = name;
    if ((mesh as THREE.Mesh).isMesh) {
      mesh.castShadow = cast && shadows;
      mesh.receiveShadow = shadows;
    }
    group.add(mesh);
  };
  const solid = boxesGeometry(faces.boxes.filter((b) => !b.glow));
  if (solid) add(new THREE.Mesh(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 })), 'faces-solid', true);
  const lamps = boxesGeometry(faces.boxes.filter((b) => b.glow));
  if (lamps) add(new THREE.Mesh(lamps, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), 'faces-lamps');
  const atlas = options.atlas ?? defaultSignsAtlas();
  const panels = panelsGeometry(faces.panels, atlas);
  const glow = options.lit ? 1 : 0.25;
  if (panels) {
    if (atlas.texture) atlas.texture.anisotropy = options.phone ? 1 : 4;
    add(new THREE.Mesh(panels, new THREE.MeshStandardMaterial({ map: atlas.texture, emissiveMap: atlas.texture, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.7, metalness: 0, side: THREE.DoubleSide })), 'faces-signs');
  }
  const lattice = latticeMesh(course);
  if (lattice) add(lattice, 'faces-lattice');
  // The big sign has a texture of its own, drawn in code.
  const s = AIRPORT_SIGN;
  const width = 2048;
  const height = Math.round((width * s.height) / s.width);
  const signTexture = canvasTexture(width, height, (context) => drawAirportSign(context, width, height));
  const plane = new THREE.PlaneGeometry(s.width, s.height);
  const sign = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: signTexture, emissiveMap: signTexture, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.6, metalness: 0 }));
  sign.position.set(s.center.x, s.center.y, s.center.z);
  sign.rotation.y = s.yaw;
  add(sign, 'faces-sign');
  if (options.lit) {
    group.add(glowPoints(faces.lights));
    const spill = new THREE.PointLight(0xffe2b0, 60, 34, 1.5);
    spill.position.set(s.center.x, 3.0, s.center.z - 2.5);
    spill.name = 'sign-light';
    group.add(spill);
  }
  const drawCalls = group.children.filter((c) => (c as THREE.Mesh).isMesh || (c as THREE.Points).isPoints).length;
  return { group, drawCalls };
}
