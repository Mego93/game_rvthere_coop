import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CAR_PAINTS } from '../arrivalYards';
import { MINARET_PIECES, MOUNTAIN_PIECES, citySkyline, createCityStrip } from '../arrivalBackdrop';
import { groundTexture, type TextureSet } from '../groundTextures';
import { atlasPictures, flattenPictures, mergeStatic } from '../mergeStatic';
import type { ModelKey } from '../modelManifest';
import { fitted, hasModel, instantiate, type FitSize } from '../models';
import { RENTAL_NAME } from '../saturdayBay';
import { canvasTexture } from '../signTexture';

// The rental company's return bay outside the airport at midday. The car stands at the origin, nose to -z; the office is to -x, the hire cars to +x, the terminal and the Atlas to -z.

export const RETURN_MODELS: readonly ModelKey[] = [
  'vehicle.lodgy.real', 'quarter.car-compact', 'quarter.car-sedan', 'quarter.car-wagon', 'airport.palmTall', 'airport.palmSlim', 'airport.hedge', 'airport.lampPost', 'airport.flagPole',
  'airport.trafficCone', 'airport.planterUrn', 'airport.guardBooth', 'airport.bollard', 'airport.bench', 'airport.luggageTrolley', 'airport.suitcaseRolling',
  'backdrop.peaks', 'backdrop.massif', 'backdrop.minaret', 'backdrop.mosque',
];

export const RETURN_SIGN = `${RENTAL_NAME} · Rental returns`;
export const RETURN_WORDS = [RETURN_SIGN, 'RETURN', 'Keys here', 'Please have your car ready'] as const;

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

// What stands near enough for the camera or a walker to meet: the office and the parked cars.
export const OFFICE: Rect = { x0: -18, x1: -13, z0: -6, z1: 6 };
export const HIRE_CARS = [
  { key: 'quarter.car-compact', x: 12, z: -4.4, yaw: -Math.PI / 2, paint: CAR_PAINTS[5]! },
  { key: 'quarter.car-sedan', x: 12, z: -1.4, yaw: -Math.PI / 2, paint: CAR_PAINTS[3]! },
  { key: 'quarter.car-wagon', x: 12, z: 4.6, yaw: -Math.PI / 2, paint: CAR_PAINTS[1]! },
] as const;
export const OBSTACLES: readonly Rect[] = [OFFICE, ...HIRE_CARS.map((c) => ({ x0: c.x - 2.3, x1: c.x + 2.3, z0: c.z - 1.05, z1: c.z + 1.05 }))];

const PALMS = [
  ['airport.palmTall', -12, -12, 8], ['airport.palmSlim', -14.5, 9.5, 6.5], ['airport.palmTall', 15, -10, 6.5], ['airport.palmTall', 15.5, 10, 7.5], ['airport.palmSlim', -6, 15.5, 6],
  ['airport.palmTall', 4, 17, 8], ['airport.palmSlim', -20, -3, 6], ['airport.palmSlim', -19, 14, 7], ['airport.palmTall', 21, 1, 7], ['airport.palmSlim', 10, -15, 6.5], ['airport.palmTall', -24, -14, 7.5], ['airport.palmTall', -20, -30, 9], ['airport.palmSlim', -9, -33, 8], ['airport.palmTall', 6, -31, 9], ['airport.palmSlim', 19, -28, 8],
  ['airport.palmSlim', 13, 17, 6], ['airport.palmTall', -13, 18, 6.5],
] as const;
const LAMPS: readonly (readonly [number, number])[] = [[-10, -10], [10, -10], [-10, 11], [10, 11]];
const HEDGES: readonly (readonly [number, number, number])[] = [
  [-7.5, 12.6, 0], [-2.4, 12.6, 0], [7.5, 12.6, 0], [-13.5, -8.8, Math.PI / 2], [16, -2, Math.PI / 2], [16, 4, Math.PI / 2], [-8, -12.6, 0], [8, -12.6, 0],
];
const CONES: readonly (readonly [number, number])[] = [[-8.8, 7.2], [-7.9, 8.1], [8.6, 7.4], [8.6, 1.6], [-9.4, -7.4]];
const PLANTERS: readonly (readonly [number, number])[] = [[-12.4, -5.6], [-12.4, 5.6], [-3.6, -10.8], [3.6, -10.8]];

const hex = (colour: number) => new THREE.Color().setHex(colour, THREE.SRGBColorSpace);
const solid = (colour: number, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 0, ...extra });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, yaw = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  return m;
}
const rounded = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) > 3 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

function model(key: ModelKey, x: number, z: number, size: FitSize, yaw = 0): THREE.Group | null {
  if (!hasModel(key)) return null;
  const found = instantiate(key);
  if (!found) return null;
  const root = fitted(found, size, yaw);
  root.position.set(x, 0, z);
  return root;
}

// The files' paint is near white and takes the colour; glass and tyres are dark enough to stay dark.
function paint(car: THREE.Object3D, colour: number): void {
  car.traverse((o) => {
    const part = o as THREE.Mesh;
    if (!part.isMesh) return;
    const own = (part.material as THREE.MeshStandardMaterial).clone();
    own.userData = { ...own.userData, shared: false };
    own.color.copy(hex(colour));
    own.roughness = 0.35;
    part.material = own;
  });
}

function ground(set: TextureSet, colour: number, tint: number, w: number, d: number, tile: number, y: number, lite: boolean): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  const map = groundTexture(set, 'diffuse');
  const material = solid(map ? tint : colour, 1, { map, normalMap: lite ? null : groundTexture(set, 'normal') });
  const out = mesh(geometry, material, 0, y, 0);
  out.name = `ground-${set}`;
  return out;
}

// Flat marks on the ground as one mesh, each corner with its own colour and strength.
export class Marks {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly index: number[] = [];

  fan(points: readonly (readonly [number, number])[], colour: number, alpha: number, rim = alpha, y = 0.006): void {
    const c = hex(colour);
    const base = this.positions.length / 3;
    const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
    const cz = points.reduce((s, p) => s + p[1], 0) / points.length;
    this.positions.push(cx, y, cz);
    this.colours.push(c.r, c.g, c.b, alpha);
    for (const [x, z] of points) {
      this.positions.push(x, y, z);
      this.colours.push(c.r, c.g, c.b, rim);
    }
    for (let i = 0; i < points.length; i++) {
      const [a, b] = [1 + i, 1 + ((i + 1) % points.length)];
      // Wound so the face looks up, whichever way round the points come.
      const [p, q] = [points[i]!, points[(i + 1) % points.length]!];
      const up = (p[1] - cz) * (q[0] - cx) - (p[0] - cx) * (q[1] - cz) > 0;
      this.index.push(base, base + (up ? a : b), base + (up ? b : a));
    }
  }

  blob(x: number, z: number, wide: number, deep: number, alpha: number, colour = 0x000000, y = 0.012): void {
    this.fan(Array.from({ length: 16 }, (_, i) => [x + (Math.cos((i / 16) * Math.PI * 2) * wide) / 2, z + (Math.sin((i / 16) * Math.PI * 2) * deep) / 2]), colour, alpha, 0, y);
  }

  // A painted line in worn lengths.
  line(x0: number, z0: number, x1: number, z1: number, width: number, colour: number, rand: () => number): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const [ux, uz] = [(x1 - x0) / length, (z1 - z0) / length];
    const [sx, sz] = [(-uz * width) / 2, (ux * width) / 2];
    for (let at = 0; at < length; at += 0.45) {
      const end = Math.min(length, at + 0.45);
      const a = [x0 + ux * at, z0 + uz * at] as const;
      const b = [x0 + ux * end, z0 + uz * end] as const;
      const wear = rand();
      this.fan([[a[0] + sx, a[1] + sz], [b[0] + sx, b[1] + sz], [b[0] - sx, b[1] - sz], [a[0] - sx, a[1] - sz]], colour, wear < 0.1 ? 0.35 : 0.72 + 0.25 * rand());
    }
  }

  build(name: string): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 4));
    geometry.setIndex(this.index);
    const out = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    out.name = name;
    out.renderOrder = 1;
    return out;
  }
}

const PAINT_WHITE = 0xece7da;
const PAINT_YELLOW = 0xf0c53a;

function paintMarks(): THREE.Mesh {
  const marks = new Marks();
  const rand = mulberry32(7);
  // The return bay, and the empty one beside it on each side.
  for (const x of [-1.75, 1.75]) marks.line(x, -3.7, x, 3.7, 0.13, PAINT_YELLOW, rand);
  marks.line(-1.75, -3.7, 1.75, -3.7, 0.13, PAINT_YELLOW, rand);
  for (const x of [-5.25, 5.25]) marks.line(x, -3.7, x, 3.7, 0.11, PAINT_WHITE, rand);
  // The arrow behind the car, pointing into the bay.
  marks.fan([[-0.22, 7.4], [0.22, 7.4], [0.22, 5.4], [-0.22, 5.4]], PAINT_WHITE, 0.9);
  marks.fan([[-0.75, 5.45], [0, 4.3], [0.75, 5.45]], PAINT_WHITE, 0.92);
  // The hire cars' bays.
  for (const z of [-5.9, -2.9, 0.1, 3.1, 6.1]) marks.line(9.3, z, 14.7, z, 0.11, PAINT_WHITE, rand);
  marks.line(14.7, -5.9, 14.7, 6.1, 0.11, PAINT_WHITE, rand);
  // Oil where cars have stood, and sand blown in at the edges.
  for (let i = 0; i < 14; i++) marks.blob((rand() - 0.5) * 3 + (i % 3) * 5 - 5, (rand() - 0.5) * 6, 0.3 + rand() * 0.8, 0.3 + rand() * 0.8, 0.16 + 0.12 * rand(), 0x14100c, 0.004);
  for (let i = 0; i < 150; i++) {
    const along = (rand() - 0.5) * 34;
    const edge = 11.6 + rand() * 1.6;
    const [x, z] = i % 2 ? [along, (i % 4 === 1 ? -1 : 1) * edge] : [(i % 4 === 0 ? -1 : 1) * (edge + 3.6), along * 0.7];
    marks.blob(x, z, 1.2 + rand() * 3, 0.8 + rand() * 1.8, 0.45 + 0.4 * rand(), 0xcdb283, 0.008);
  }
  return marks.build('paint');
}

function textPlane(text: string, w: number, d: number, options: { background?: string; foreground: string; weight?: number }): THREE.Mesh {
  const px = 1024;
  const py = Math.max(64, Math.round((px * d) / w));
  const map = canvasTexture(px, py, (context) => {
    if (options.background) {
      context.fillStyle = options.background;
      context.fillRect(0, 0, px, py);
    }
    context.fillStyle = options.foreground;
    context.font = `${options.weight ?? 800} ${Math.round(py * 0.62)}px "Rubik Variable", system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, px / 2, py / 2 + py * 0.04, px * 0.94);
  });
  const material = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xe9e2d0, roughness: 0.8, metalness: 0, transparent: !options.background, depthWrite: !!options.background, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const out = mesh(new THREE.PlaneGeometry(w, d), material);
  out.name = `text:${text}`;
  return out;
}

const WALL = 0xd5966b;
const WALL_DARK = 0xb4714e;
const TRIM = 0xf2e6cf;
const FRAME = 0x2f4f57;
const RED = 0xb8392f;

// The office, its front toward +x: glass with a lit counter behind it, a striped awning and the sign above.
function office(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'office';
  const wall = solid(WALL);
  const trim = solid(TRIM);
  const frame = solid(FRAME, 0.5);
  const front = -13;
  // Back and ends; the front is open to the glass.
  group.add(mesh(rounded(0.4, 3.4, 11, 0.12), wall, -17.6, 1.7, 0));
  for (const z of [-5.55, 5.55]) group.add(mesh(rounded(5, 3.4, 0.9, 0.16), wall, -15.3, 1.7, z));
  group.add(mesh(rounded(5.2, 1, 12.2, 0.2), wall, -15.3, 3.9, 0));
  group.add(mesh(rounded(5.5, 0.22, 12.5, 0.1), trim, -15.3, 4.48, 0));
  group.add(mesh(rounded(5.3, 0.5, 12.3, 0.1), solid(WALL_DARK), -15.3, 0.25, 0));
  // Inside: a warm back wall, the floor, the counter, a key board and two lamps.
  group.add(mesh(rounded(0.1, 3, 10.2, 0.04), solid(0xf1d9a8, 1, { emissive: 0x3a2a10 }), -17.35, 1.9, 0));
  group.add(mesh(rounded(4.4, 0.06, 10.2, 0.02), solid(0x8a5a40), -15.2, 0.52, 0));
  group.add(mesh(rounded(0.8, 1.05, 4.2, 0.1), solid(0x6d4530, 0.6), -14.6, 1.05, -1.4));
  group.add(mesh(rounded(0.95, 0.1, 4.4, 0.04), trim, -14.6, 1.62, -1.4));
  group.add(mesh(rounded(0.08, 1.1, 2.2, 0.03), solid(0x3a2b22), -17.25, 2.2, -1.4));
  for (let i = 0; i < 12; i++) group.add(mesh(rounded(0.05, 0.18, 0.07, 0.02), solid(i % 3 ? 0xd9b24a : RED, 0.4), -17.18, 2.45 - Math.floor(i / 6) * 0.45, -2.3 + (i % 6) * 0.36));
  for (const z of [-2.8, 0]) {
    group.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), frame, -14.7, 3.1, z));
    group.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), solid(0xfff1c8, 0.5, { emissive: 0xffc860, emissiveIntensity: 1.6 }), -14.7, 2.7, z));
  }
  group.add(mesh(rounded(0.7, 0.9, 1.6, 0.25), solid(0x2f6a6a), -16.6, 0.95, 3));
  // The glass front in its frames, a door at the right.
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd0dd, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.22, depthWrite: false });
  const pane = mesh(new THREE.PlaneGeometry(10.2, 2.9), glass, front - 0.02, 1.95, 0, Math.PI / 2);
  pane.renderOrder = 3;
  group.add(pane);
  for (let z = -5.1; z <= 5.11; z += 1.7) group.add(mesh(rounded(0.12, 2.9, 0.09, 0.03), frame, front, 1.95, z));
  for (const y of [0.55, 2.75, 3.38]) group.add(mesh(rounded(0.14, 0.11, 10.3, 0.03), frame, front, y, 0));
  group.add(mesh(rounded(0.08, 0.5, 0.06, 0.02), trim, front + 0.1, 1.55, 3.6));
  // The awning, in stripes, on two posts.
  const slope = 0.28;
  for (let i = 0; i < 16; i++) {
    const z = -5.62 + i * 0.75;
    const strip = mesh(rounded(2, 0.09, 0.75, 0.04), solid(i % 2 ? TRIM : RED), front + 0.9, 3.14, z);
    strip.rotation.z = -slope;
    group.add(strip);
    group.add(mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.07, 12, 1, false, 0, Math.PI), solid(i % 2 ? TRIM : RED), front + 1.86, 2.86, z));
    group.children[group.children.length - 1]!.rotation.z = -Math.PI / 2;
  }
  for (const z of [-5.8, 5.8]) group.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 10), frame, front + 1.8, 1.45, z));
  // The sign over the roof's front.
  const sign = textPlane(RETURN_SIGN, 9, 0.95, { background: '#4b2e73', foreground: '#f2c230' });
  sign.position.set(-12.62, 3.92, 0);
  sign.rotation.y = Math.PI / 2;
  group.add(mesh(rounded(0.14, 1.12, 9.2, 0.05), trim, -12.72, 3.92, 0), sign);
  const keys = textPlane('Keys here', 1.3, 0.3, { background: '#2f4f57', foreground: '#fff4dd' });
  keys.position.set(front + 0.09, 2.5, 3.4);
  keys.rotation.y = Math.PI / 2;
  group.add(keys);
  return group;
}

// The yard's low ochre wall, with a cap and piers.
function walls(): THREE.Group {
  const group = new THREE.Group();
  const wall = solid(0xc98a66);
  const cap = solid(0xe8cfae);
  const runs: readonly (readonly [number, number, number, number])[] = [
    [-23, 14.2, -4, 14.2], [2, 14.2, 18, 14.2], [18, 14.2, 18, -14.2], [-23, 14.2, -23, -14.2], [-23, -14.2, -9, -14.2], [9, -14.2, 18, -14.2],
  ];
  for (const [x0, z0, x1, z1] of runs) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    group.add(mesh(rounded(length, 1.3, 0.35, 0.1), wall, (x0 + x1) / 2, 0.65, (z0 + z1) / 2, yaw));
    group.add(mesh(rounded(length + 0.1, 0.16, 0.5, 0.07), cap, (x0 + x1) / 2, 1.36, (z0 + z1) / 2, yaw));
    for (let i = 0; i <= Math.ceil(length / 4); i++) {
      const k = i / Math.ceil(length / 4);
      const [x, z] = [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k];
      group.add(mesh(rounded(0.55, 1.62, 0.55, 0.12), wall, x, 0.81, z));
      group.add(mesh(new THREE.SphereGeometry(0.17, 8, 6), cap, x, 1.72, z));
    }
  }
  return group;
}

// The way in: a lowered arm in red and white on its post.
function barrier(): THREE.Group {
  const group = new THREE.Group();
  group.add(mesh(rounded(0.42, 1.15, 0.42, 0.12), solid(0x2f4f57, 0.5), 1.8, 0.57, 14.2));
  for (let i = 0; i < 10; i++) group.add(mesh(rounded(0.56, 0.12, 0.1, 0.05), solid(i % 2 ? 0xf4f0e6 : RED, 0.6), 1.3 - i * 0.55, 0.98, 14.2));
  group.add(mesh(rounded(0.3, 0.85, 0.3, 0.1), solid(TRIM), -3.9, 0.42, 14.2));
  return group;
}

// Flat-roofed houses over the wall, so that no side of the yard looks into empty land.
function houses(): THREE.Group {
  const group = new THREE.Group();
  const rand = mulberry32(23);
  const tones = [0xd59a72, 0xc77f63, 0xe0b48a, 0xcf8c5c, 0xdba98f].map((c) => solid(c, 0.95));
  const cap = solid(0xead2b0);
  const dark = solid(0x3d4a52, 0.4);
  const wood = solid(0x7a4a33);
  const row = (count: number, place: (i: number) => [number, number, number]) => {
    for (let i = 0; i < count; i++) {
      const [x, z, yaw] = place(i);
      const [w, h, d] = [6 + rand() * 3, 3 + rand() * 3.2, 5];
      const house = new THREE.Group();
      house.position.set(x, 0, z);
      house.rotation.y = yaw;
      house.add(mesh(rounded(w, h, d, 0.25), tones[Math.floor(rand() * tones.length)]!, 0, h / 2, 0), mesh(rounded(w + 0.3, 0.25, d + 0.3, 0.1), cap, 0, h + 0.05, 0));
      // Windows and a door on the face toward the yard (+z of the house).
      for (let wx = -w / 2 + 1.2; wx < w / 2 - 0.8; wx += 1.9) {
        for (let y = 1.3; y < h - 0.8; y += 1.7) {
          house.add(mesh(rounded(0.7, 0.95, 0.12, 0.05), dark, wx, y, d / 2), mesh(rounded(0.86, 0.1, 0.22, 0.04), cap, wx, y - 0.52, d / 2));
        }
      }
      house.add(mesh(rounded(0.9, 1.9, 0.14, 0.05), wood, (rand() - 0.5) * (w - 2), 0.95, d / 2 + 0.02));
      group.add(house);
    }
  };
  row(8, (i) => [-30 + i * 8.4, 26 + rand() * 4, Math.PI]);
  row(5, (i) => [28 + rand() * 3, -16 + i * 8.6, -Math.PI / 2]);
  return group;
}

// Clay boxes of green shrubs: round all over.
function beds(): THREE.Group {
  const group = new THREE.Group();
  const rand = mulberry32(11);
  const clay = solid(0xa8573c);
  const greens = [solid(0x4f7a37), solid(0x6a9142), solid(0x3f6a34)];
  const bloom = solid(0xc8387a, 0.7);
  const leaf = new THREE.IcosahedronGeometry(1, 1);
  for (const [x, z, long] of [[-4.5, 13.3, 3], [4.5, 13.3, 3], [16.8, 8.6, 2.4], [-12.2, 8.4, 2], [-12.2, -8.2, 2]] as const) {
    group.add(mesh(rounded(long, 0.5, 0.8, 0.14), clay, x, 0.25, z));
    for (let i = 0; i < long * 5; i++) {
      const [px, pz] = [x + (rand() - 0.5) * (long - 0.4), z + (rand() - 0.5) * 0.45];
      const bush = mesh(leaf, greens[i % 3]!, px, 0.55 + rand() * 0.18, pz);
      bush.scale.setScalar(0.2 + rand() * 0.14);
      group.add(bush);
      const flower = mesh(leaf, bloom, px + (rand() - 0.5) * 0.3, 0.8 + rand() * 0.12, pz + (rand() - 0.5) * 0.3);
      flower.scale.setScalar(0.05);
      group.add(flower);
    }
  }
  return group;
}

// The airport's hall across the road, with windows on every side that can be seen, and its tower.
function terminal(x: number, z: number, wide: number, high: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const wall = solid(0xe7c39b, 0.95);
  const cap = solid(0xf6e9d2, 0.9);
  const glass = solid(0x2f5f86, 0.2);
  const deep = 14;
  group.add(mesh(rounded(wide, high, deep, 0.6), wall, 0, high / 2, 0));
  group.add(mesh(rounded(wide + 2, 0.6, deep + 2, 0.25), cap, 0, high + 0.2, 0));
  for (const [length, out, yaw] of [[wide, deep / 2, 0], [deep, wide / 2, Math.PI / 2], [deep, wide / 2, -Math.PI / 2]] as const) {
    const face = new THREE.Group();
    face.rotation.y = yaw;
    const bays = Math.floor((length - 2) / 3.2);
    for (let i = 0; i < bays; i++) {
      const at = (i - (bays - 1) / 2) * 3.2;
      face.add(mesh(rounded(1.8, high * 0.55, 0.2, 0.08), glass, at, high * 0.38, out));
      face.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.2, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), glass, at, high * 0.655, out));
      face.add(mesh(rounded(2.2, 0.2, 0.36, 0.08), cap, at, high * 0.1, out));
    }
    group.add(face);
  }
  if (high > 8) {
    group.add(mesh(new THREE.CylinderGeometry(1.5, 2, 9, 16), wall, wide / 2 - 5, high + 4.5, 0));
    group.add(mesh(new THREE.CylinderGeometry(2.8, 2.2, 2.2, 16), glass, wide / 2 - 5, high + 10, 0));
    group.add(mesh(new THREE.SphereGeometry(2.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, wide / 2 - 5, high + 11, 0));
  }
  return group;
}

// A clear midday sky, deep blue overhead and pale and warm at the horizon, whatever the scene behind it is.
function sky(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(950, 24, 16);
  const at = geometry.getAttribute('position');
  const [low, mid, top] = [hex(0xd9e6ee), hex(0x7db8ee), hex(0x2f74cf)];
  const colour = new THREE.Color();
  const colours: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const h = Math.max(0, at.getY(i) / 950);
    colour.copy(low).lerp(mid, Math.min(1, h / 0.16));
    if (h > 0.16) colour.lerp(top, Math.min(1, (h - 0.16) / 0.55));
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const out = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  out.name = 'sky';
  out.renderOrder = -1;
  return out;
}

function far(lite: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = 'far';
  const city = createCityStrip(citySkyline(4301));
  if (city) group.add(city);
  const hills: THREE.Object3D[] = [];
  for (const piece of [...MOUNTAIN_PIECES, ...MINARET_PIECES].filter((p) => !lite || p.phone)) {
    const found = model(piece.key, piece.x, piece.z, piece.size, piece.yaw);
    if (!found) continue;
    found.position.y = -piece.sink;
    group.add(found);
    hills.push(found);
  }
  group.add(terminal(-8, -60, 44, 9), terminal(34, -66, 24, 6.5));
  flattenPictures(hills);
  return group;
}

export interface ReturnSet {
  group: THREE.Group;
  dispose(): void;
}

export function createReturnSet(options: { lite: boolean }): ReturnSet {
  const lite = options.lite;
  const group = new THREE.Group();
  group.name = 'return-set';

  const flat = new THREE.Group();
  flat.add(ground('sand', 0xcfb283, 0xffffff, 1600, 1600, 7, -0.06, lite));
  flat.add(ground('paving-pavers', 0xcdbba0, 0xf3e6d2, 46, 32, 3, -0.012, lite));
  flat.add(ground('asphalt', 0x9a928a, 0xffffff, 31, 24, 5, 0, lite));
  const tar = flat.children[flat.children.length - 1] as THREE.Mesh;
  const worn = (tar.material as THREE.MeshStandardMaterial).color;
  // The road's own picture is nearly black: the sun has bleached this yard.
  if ((tar.material as THREE.MeshStandardMaterial).map) worn.setRGB(2.5, 2.25, 1.9);
  flat.add(paintMarks());
  const word = textPlane('RETURN', 3, 0.85, { foreground: '#ece7da' });
  word.position.set(0, 0.012, -4.9);
  word.rotation.x = -Math.PI / 2;
  word.rotation.z = Math.PI;
  flat.add(word);
  for (const child of flat.children) child.receiveShadow = !lite;
  group.add(flat);

  const standing = new THREE.Group();
  standing.name = 'standing';
  const blobs = new Marks();
  const put = (found: THREE.Object3D | null, x: number, z: number, wide: number, deep: number) => {
    if (!found) return;
    standing.add(found);
    if (lite) blobs.blob(x, z, wide, deep, 0.45);
  };
  standing.add(office(), walls(), beds(), houses());
  if (lite) {
    blobs.blob(-13, 0, 3.6, 13, 0.4);
    for (const [x, z] of [[-4.5, 13.3], [4.5, 13.3]]) blobs.blob(x!, z!, 4, 1.8, 0.4);
  }
  for (const car of HIRE_CARS) {
    const found = model(car.key, car.x, car.z, {}, car.yaw);
    if (found) paint(found, car.paint);
    put(found, car.x, car.z, 5.6, 2.8);
  }
  for (const [key, x, z, height] of PALMS) put(model(key, x, z, { y: height }, x * 7 + z), x, z, 2.6, 2.6);
  for (const [x, z] of LAMPS) put(model('airport.lampPost', x, z, { y: 4.6 }, Math.atan2(x, z) + Math.PI / 2), x, z, 0.8, 0.8);
  for (const [x, z, yaw] of HEDGES) put(model('airport.hedge', x, z, { x: 4.4, y: 0.95, z: 0.8 }, yaw), x, z, yaw ? 1.4 : 5, yaw ? 5 : 1.4);
  for (const [x, z] of CONES) put(model('airport.trafficCone', x, z, { y: 0.6 }), x, z, 0.7, 0.7);
  for (const [x, z] of PLANTERS) put(model('airport.planterUrn', x, z, { y: 0.95 }), x, z, 1.2, 1.2);
  for (const [i, z] of [-9, -7.5, 7.5, 9].entries()) put(model('airport.flagPole', -11.6, z, { y: 5 }, i), -11.6, z, 0.7, 0.7);
  standing.add(barrier());
  put(model('airport.guardBooth', 3.4, 15.4, { y: 2.6 }), 3.4, 15.4, 2.6, 2.6);
  for (const x of [-9, -6.6, 6.6, 9]) put(model('airport.bollard', x, -11.4, { y: 0.9 }), x, -11.4, 0.5, 0.5);
  put(model('airport.bench', -11.9, 2.4, { x: 0.7, z: 1.9 }, Math.PI / 2), -11.9, 2.4, 1.2, 2.4);
  put(model('airport.luggageTrolley', -9.2, 5.2, { y: 1.1 }, 0.5), -9.2, 5.2, 1.6, 1.4);
  put(model('airport.suitcaseRolling', -8.4, 4.4, { y: 0.7 }, 2.1), -8.4, 4.4, 0.6, 0.6);
  standing.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || (o as THREE.Mesh).renderOrder > 0) return;
    o.castShadow = !lite;
    o.receiveShadow = !lite;
  });
  group.add(standing);
  const distant = far(lite);
  group.add(distant, sky());
  if (lite) {
    const soft = blobs.build('blobs');
    group.add(soft);
  }

  group.updateMatrixWorld(true);
  atlasPictures([standing, distant], lite ? 128 : 256);
  mergeStatic(standing, [standing]);
  mergeStatic(distant, [distant]);

  return {
    group,
    dispose() {
      const materials = new Set<THREE.Material>();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.userData.shared) m.geometry.dispose();
        for (const material of Array.isArray(m.material) ? m.material : [m.material]) if (!material.userData.shared) materials.add(material);
      });
      for (const material of materials) {
        const map = (material as THREE.MeshStandardMaterial).map;
        if (map && !map.userData.shared) map.dispose();
        material.dispose();
      }
      group.removeFromParent();
      group.clear();
    },
  };
}
