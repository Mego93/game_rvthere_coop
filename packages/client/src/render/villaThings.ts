import type { VillaSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, blade, seeded } from './villaKit';
import type { VillaMaterials } from './villaMaterials';

// The furniture and fittings the client makes itself, each built to the footprint and height of its box in the shared list. Local coordinates: the box's middle on its floor, z south.
type Draw = (kit: Kit, m: VillaMaterials, s: VillaSolid) => void;
const tilt = (x: number, y = 0, z = 0) => new THREE.Euler(x, y, z);

// Leaves as small tilted blades scattered in a ball.
export function leaves(kit: Kit, material: THREE.Material, x: number, y: number, z: number, radius: number, count: number, size: number, random: () => number, flat = 1): void {
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const up = random() * 2 - 1;
    const out = Math.sqrt(1 - up * up) * radius * (0.4 + random() * 0.6);
    kit.add(material, blade(size * (0.6 + random() * 0.6)), x + Math.cos(a) * out, y + up * radius * flat, z + Math.sin(a) * out, tilt(random() * 2 - 1, random() * 6.3, random() * 2 - 1));
  }
}

// A turned terracotta pot with a plant in it.
function pot(kit: Kit, m: VillaMaterials, width: number, height: number, seed: number): void {
  const random = seeded(seed);
  const r = width / 2;
  const profile = [[0, 0], [r * 0.62, 0], [r * 0.95, height * 0.55], [r * 0.82, height * 0.9], [r, height * 0.92], [r, height], [r * 0.84, height], [r * 0.8, height * 0.9], [0, height * 0.88]].map(([a, b]) => new THREE.Vector2(a, b));
  kit.add(m.get('terracotta'), new THREE.LatheGeometry(profile, 14));
  kit.cyl(m.get('soil'), r * 0.8, r * 0.8, 0.02, 0, height * 0.88, 0, 12);
  const kind = seed % 3;
  if (kind === 0) {
    kit.cyl(m.get('woodDark'), 0.02, 0.04, 0.45, 0, height, 0, 5);
    leaves(kit, m.get('leafGrey'), 0, height + 0.55, 0, r * 1.05, 130, 0.07, random);
  } else if (kind === 1) {
    for (let i = 0; i < 22; i++) {
      const a = random() * Math.PI * 2;
      const lean = 0.25 + random() * 0.75;
      const spike = new THREE.ConeGeometry(0.035, 0.75, 4);
      spike.translate(0, 0.37, 0);
      kit.add(m.get('leaf'), spike, 0, height * 0.9, 0, tilt(Math.sin(a) * lean, 0, Math.cos(a) * lean));
    }
  } else {
    leaves(kit, m.get('leaf'), 0, height + 0.2, 0, r * 0.9, 80, 0.08, random);
    leaves(kit, m.get('flowerPink'), 0, height + 0.28, 0, r * 0.85, 45, 0.05, random);
  }
}

// A lamp with a lit shade, `y` being what it stands on.
export function tableLamp(kit: Kit, m: VillaMaterials, x: number, y: number, z: number): void {
  kit.cyl(m.get('brass'), 0.07, 0.09, 0.03, x, y, z, 10);
  kit.cyl(m.get('brass'), 0.012, 0.012, 0.24, x, y + 0.03, z, 6);
  kit.cyl(m.get('lamp'), 0.09, 0.14, 0.16, x, y + 0.24, z, 12);
}

export function cup(kit: Kit, m: VillaMaterials, x: number, y: number, z: number, material: 'white' | 'glass' | 'fabricRed' = 'white'): void {
  kit.cyl(m.get(material), 0.045, 0.035, 0.09, x, y, z, 10);
  if (material !== 'glass') kit.add(m.get(material), new THREE.TorusGeometry(0.025, 0.007, 5, 8), x + 0.048, y + 0.047, z);
}

function gamePad(kit: Kit, m: VillaMaterials, x: number, y: number, z: number, yaw: number): void {
  kit.with(x, y, z, yaw, () => {
    kit.box(m.get('black'), 0.13, 0.035, 0.07, 0, 0, 0, 0.015);
    for (const side of [-1, 1]) {
      kit.ball(m.get('black'), 0.035, side * 0.065, 0.02, 0.025, 1, 0.6, 1.5);
      kit.cyl(m.get('chrome'), 0.008, 0.008, 0.015, side * 0.03, 0.035, 0, 6);
    }
  });
}

export function bottle(kit: Kit, m: VillaMaterials, x: number, y: number, z: number, material: 'velvet' | 'copper' | 'white' | 'glass' = 'velvet'): void {
  kit.cyl(m.get(material), 0.038, 0.038, 0.2, x, y, z, 8);
  kit.cyl(m.get(material), 0.012, 0.03, 0.08, x, y + 0.2, z, 8);
  if (material !== 'glass') return;
  kit.cyl(m.get('towelBlue'), 0.0395, 0.0395, 0.055, x, y + 0.08, z, 8);
  kit.cyl(m.get('towelBlue'), 0.015, 0.015, 0.025, x, y + 0.27, z, 8);
}

function fruitBowl(kit: Kit, m: VillaMaterials, x: number, y: number, z: number): void {
  const profile = [[0, 0], [0.1, 0], [0.22, 0.09], [0.2, 0.1], [0.09, 0.025], [0, 0.025]].map(([a, b]) => new THREE.Vector2(a, b));
  kit.add(m.get('woodLight'), new THREE.LatheGeometry(profile, 14), x, y, z);
  for (const [dx, dz, fruit] of [[0, 0, 'orange'], [0.09, 0.03, 'lemon'], [-0.08, 0.05, 'orange'], [0.01, -0.09, 'fabricRed'], [-0.05, -0.05, 'lemon']] as const) {
    kit.ball(m.get(fruit), 0.048, x + dx, y + 0.085, z + dz);
  }
  kit.ball(m.get('orange'), 0.05, x + 0.02, y + 0.14, z);
}

// A thick cushion with broad stripes across it, `long` along x and tipped by `lean` about z.
function cushion(kit: Kit, m: VillaMaterials, long: number, thick: number, wide: number, x: number, y: number, lean: number): void {
  const geometry = new RoundedBoxGeometry(long, thick, wide, 1, 0.05);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 0.8 + 0.5, position.getZ(i) / 0.8);
  kit.add(m.get('stripes'), geometry, x, y, 0, tilt(0, 0, lean));
}

// A thick band of ivy along the top of a wall `long` metres along x.
function ivy(kit: Kit, m: VillaMaterials, long: number, height: number, seed: number): void {
  const random = seeded(Math.round(seed * 7) + 300);
  for (let x = -long / 2 + 0.2; x < long / 2 - 0.1; x += 0.3) {
    leaves(kit, m.get('leaf'), x, height + 0.08, 0, 0.36, 44, 0.16, random, 0.7);
    for (const side of [-1, 1]) leaves(kit, m.get('leaf'), x + (random() - 0.5) * 0.2, height - 0.2 - random() * 0.25, side * 0.17, 0.22, 14, 0.12, random);
  }
}

function legs(kit: Kit, material: THREE.Material, w: number, d: number, h: number, r: number, inset: number): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) kit.cyl(material, r, r * 0.7, h, x * (w / 2 - inset), 0, z * (d / 2 - inset), 8);
}

// Open shelves of jars, baskets and bottles, `w` long, facing +z, with a lamp and fruit on a low one.
function shelf(kit: Kit, m: VillaMaterials, w: number, d: number, h: number): void {
  for (const x of [-1, 0, 1]) kit.box(m.get('woodDark'), 0.05, h, d, x * (w / 2 - 0.025), 0, 0, 0.008);
  const levels = Math.max(2, Math.round(h / 0.45));
  const step = (h - 0.12) / levels;
  const random = seeded(Math.round(w * 100 + h * 10));
  for (let k = 0; k <= levels; k++) {
    const y = 0.08 + k * step;
    kit.box(m.get('woodLight'), w, 0.04, d, 0, y - 0.02, 0, 0.008);
    if (k === levels) break;
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.15; x += 0.27) {
      if (random() < 0.3) kit.cyl(m.get('woodLight'), 0.11, 0.09, 0.2, x, y + 0.02, 0, 10);
      else if (random() < 0.6) bottle(kit, m, x, y + 0.02, 0, random() < 0.5 ? 'velvet' : 'copper');
      else kit.cyl(m.get(random() < 0.5 ? 'terracotta' : 'white'), 0.07, 0.1, 0.24, x, y + 0.02, 0, 12);
    }
  }
  if (h < 1.2) {
    fruitBowl(kit, m, w / 4, h - 0.04, 0);
    tableLamp(kit, m, -w / 3, h - 0.04, 0);
  }
}

// A run of kitchen units along its long side; `front` is the direction the doors face.
function units(kit: Kit, m: VillaMaterials, length: number, depth: number, front: 'south' | 'west', extras: (at: number) => void): void {
  kit.with(0, 0, 0, front === 'south' ? 0 : -Math.PI / 2, () => {
    kit.box(m.get('black'), length, 0.1, depth - 0.1, 0, 0, -0.05);
    kit.box(m.get('cabinet'), length, 0.76, depth - 0.04, 0, 0.1, -0.02);
    const doors = Math.round(length / 0.62);
    const step = length / doors;
    for (let i = 0; i < doors; i++) {
      const x = -length / 2 + step * (i + 0.5);
      kit.box(m.get('cabinet'), step - 0.03, 0.54, 0.025, x, 0.12, depth / 2 - 0.028, 0.008);
      kit.box(m.get('cabinet'), step - 0.03, 0.15, 0.025, x, 0.69, depth / 2 - 0.028, 0.008);
      kit.box(m.get('coping'), step * 0.55, 0.022, 0.024, x, 0.755, depth / 2 - 0.006);
      kit.box(m.get('coping'), 0.022, 0.24, 0.024, x + (i % 2 ? -1 : 1) * step * 0.34, 0.38, depth / 2 - 0.006);
    }
    extras(length);
  });
}

// A block with its corners rounded in plan, standing on `y`.
function slab(kit: Kit, material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r: number): void {
  const [a, b, c] = [w / 2, d / 2, Math.min(r, w / 2 - 0.001, d / 2 - 0.001)];
  const shape = new THREE.Shape().moveTo(-a + c, -b).lineTo(a - c, -b).absarc(a - c, -b + c, c, -Math.PI / 2, 0).lineTo(a, b - c).absarc(a - c, b - c, c, 0, Math.PI / 2)
    .lineTo(-a + c, b).absarc(-a + c, b - c, c, Math.PI / 2, Math.PI).lineTo(-a, -b + c).absarc(-a + c, -b + c, c, Math.PI, Math.PI * 1.5);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 5 });
  kit.add(material, geometry.rotateX(-Math.PI / 2), x, y, z);
}

// Large beige tiles from the worktop to the ceiling, `long` along x.
function wallTiles(kit: Kit, m: VillaMaterials, long: number, z: number): void {
  const across = Math.round(long / 0.62);
  for (let i = 0; i < across; i++) for (let y = 0.92, k = 0; k < 6; y += 0.345, k++) kit.box(m.get('linen'), long / across - 0.006, 0.339, 0.012, -long / 2 + (i + 0.5) * (long / across), y, z);
}

// Black granite with a bright line along the edges facing the room.
function worktop(kit: Kit, m: VillaMaterials, long: number, depth: number, y: number, edges: readonly number[]): void {
  kit.box(m.get('stoneTop'), long, 0.05, depth, 0, y, 0, 0.008);
  for (const side of edges) kit.box(m.get('coping'), long - 0.02, 0.008, 0.008, 0, y + 0.04, side * (depth / 2));
}

function cupboards(kit: Kit, m: VillaMaterials, from: number, to: number, depth: number): void {
  const doors = Math.max(1, Math.round((to - from) / 0.7));
  const step = (to - from) / doors;
  kit.box(m.get('cabinet'), to - from, 0.92, 0.34, (from + to) / 2, 1.52, -depth / 2 + 0.18, 0.008);
  for (let i = 0; i < doors; i++) {
    const x = from + step * (i + 0.5);
    kit.box(m.get('cabinet'), step - 0.02, 0.9, 0.02, x, 1.53, -depth / 2 + 0.36, 0.006);
    kit.box(m.get('coping'), 0.022, 0.3, 0.028, x + (i % 2 ? -1 : 1) * step * 0.38, 1.6, -depth / 2 + 0.385);
  }
}

// A black-framed window with a laser-cut screen behind the glass, its leaf-shaped holes showing the light outside.
function screenWindow(kit: Kit, m: VillaMaterials, x: number, wide: number, z: number, random: () => number): void {
  kit.box(m.get('black'), wide, 1.34, 0.02, x, 1.08, z);
  for (let u = -wide / 2 + 0.14; u < wide / 2 - 0.08; u += 0.22) for (let y = 1.2; y < 2.34; y += 0.19) {
    const leaf = blade(0.085 + random() * 0.035);
    kit.add(m.get('strip'), leaf, x + u + (random() - 0.5) * 0.08, y + (random() - 0.5) * 0.06, z + 0.013, tilt(0, 0, random() * 6.3));
    // A small one in the gap between four.
    kit.add(m.get('strip'), blade(0.04 + random() * 0.025), x + u + 0.11, y + 0.095 - (y > 2.2 ? 0.09 : 0), z + 0.014, tilt(0, 0, random() * 6.3));
  }
  for (const dx of [-wide / 2, 0, wide / 2]) kit.box(m.get('black'), 0.06, 1.42, 0.07, x + dx, 1.04, z + 0.04);
  for (const y of [1.02, 2.42]) kit.box(m.get('black'), wide + 0.06, 0.06, 0.07, x, y, z + 0.04);
}

export const THINGS: Record<string, Draw> = {
  // The island in black granite: the gas hob with its pan, and what is waiting to be put away.
  'proc.island': (kit, m, s) => {
    kit.box(m.get('black'), s.w - 0.3, 0.1, s.d - 0.4, 0, 0, 0);
    kit.box(m.get('cabinet'), s.w - 0.14, s.h - 0.16, s.d - 0.24, 0, 0.1, 0, 0.012);
    const doors = Math.round((s.w - 0.14) / 0.62);
    const step = (s.w - 0.14) / doors;
    for (const side of [-1, 1]) for (let i = 0; i < doors; i++) {
      const x = -(s.w - 0.14) / 2 + step * (i + 0.5);
      kit.box(m.get('cabinet'), step - 0.025, s.h - 0.22, 0.02, x, 0.13, side * (s.d / 2 - 0.11), 0.008);
      kit.box(m.get('coping'), 0.022, 0.26, 0.025, x + (i % 2 ? -1 : 1) * step * 0.36, s.h - 0.45, side * (s.d / 2 - 0.092));
    }
    worktop(kit, m, s.w, s.d, s.h - 0.06, [1, -1]);
    kit.box(m.get('chrome'), 0.86, 0.015, 0.54, -0.1, s.h, 0, 0.004);
    for (const x of [-0.3, 0.12]) {
      for (const turn of [0, Math.PI / 2]) kit.box(m.get('black'), 0.34, 0.035, 0.022, x, s.h + 0.02, 0, 0, tilt(0, turn));
      kit.add(m.get('black'), new THREE.TorusGeometry(0.11, 0.014, 5, 16), x, s.h + 0.04, 0, tilt(Math.PI / 2));
    }
    kit.cyl(m.get('copper'), 0.2, 0.15, 0.07, -0.3, s.h + 0.055, 0, 18);
    kit.rod(m.get('black'), 0.018, [-0.12, s.h + 0.11, -0.03], [0.16, s.h + 0.14, -0.2]);
    // A tissue box, a red shopping bag, packs of water, a bottle of oil, a bowl and a tray.
    kit.box(m.get('linen'), 0.24, 0.11, 0.14, -0.95, s.h, 0.22, 0.015);
    kit.add(m.get('white'), new THREE.ConeGeometry(0.07, 0.12, 5), -0.95, s.h + 0.17, 0.22);
    kit.ball(m.get('fabricRed'), 0.22, 0.78, s.h + 0.12, 0.16, 1.3, 0.65, 0.9);
    kit.ball(m.get('fabricRed'), 0.11, 0.98, s.h + 0.22, 0.1);
    for (let i = 0; i < 8; i++) bottle(kit, m, 0.95 + (i % 4) * 0.105, s.h, -0.3 + Math.floor(i / 4) * 0.11, 'glass');
    bottle(kit, m, -0.68, s.h, 0.02, 'glass');
    kit.cyl(m.get('lemon'), 0.036, 0.036, 0.16, -0.68, s.h + 0.02, 0.02, 8);
    kit.cyl(m.get('terracotta'), 0.1, 0.07, 0.07, -0.72, s.h, -0.28, 14);
    kit.box(m.get('white'), 0.32, 0.03, 0.22, -1.15, s.h, -0.2, 0.008);
    for (let i = 0; i < 5; i++) kit.ball(m.get('bread'), 0.045, -1.24 + i * 0.045, s.h + 0.06, -0.22 + (i % 2) * 0.06);
  },
  // A slatted screen with shelves low down, or a low one you can see over.
  'proc.divider': (kit, m, s) => {
    const posts = Math.max(3, Math.round(s.w / 0.16));
    for (const x of [-1, 1]) kit.box(m.get('woodDark'), 0.07, s.h, s.d, x * (s.w / 2 - 0.035), 0, 0, 0.01);
    for (let i = 1; i < posts; i++) kit.box(m.get('woodLight'), 0.045, s.h - 0.62, 0.05, -s.w / 2 + (i * s.w) / posts, 0.55, 0);
    for (const y of [0.04, 0.52, s.h - 0.07]) kit.box(m.get('woodDark'), s.w, 0.06, s.d, 0, y, 0, 0.01);
    for (let x = -s.w / 2 + 0.28, i = 0; x < s.w / 2 - 0.2; x += 0.34, i++) {
      if (i % 3 === 0) kit.cyl(m.get('terracotta'), 0.08, 0.11, 0.26, x, 0.1, 0, 12);
      else if (i % 3 === 1) for (let k = 0; k < 4; k++) kit.box(m.get((['velvet', 'fabricRed', 'linen', 'fabricMustard'] as const)[k]!), 0.05, 0.3 - k * 0.02, s.d * 0.7, x - 0.09 + k * 0.058, 0.1, 0);
      else kit.ball(m.get('brass'), 0.1, x, 0.2, 0);
    }
    leaves(kit, m.get('leaf'), s.w / 4, s.h + 0.1, 0, 0.18, 36, 0.07, seeded(Math.round(s.x * 9) >>> 0));
    kit.cyl(m.get('white'), 0.09, 0.07, 0.12, s.w / 4, s.h - 0.01, 0, 12);
  },
  // A round leather pouf with a stitched seam.
  'proc.foosball': (kit, m, s) => {
    legs(kit, m.get('woodDark'), s.w - 0.1, s.d - 0.15, 0.6, 0.05, 0.05);
    kit.box(m.get('woodDark'), s.w, 0.2, s.d - 0.12, 0, 0.6, 0, 0.02);
    kit.box(m.get('court'), s.w - 0.12, 0.01, s.d - 0.24, 0, 0.8, 0);
    for (const z of [-1, 1]) kit.box(m.get('woodLight'), s.w, 0.12, 0.05, 0, 0.8, z * (s.d / 2 - 0.09), 0.01);
    for (const x of [-1, 1]) kit.box(m.get('woodLight'), 0.05, 0.12, s.d - 0.12, x * (s.w / 2 - 0.025), 0.8, 0, 0.01);
    for (let k = 0; k < 8; k++) {
      const x = -0.6 + k * 0.17;
      kit.rod(m.get('chrome'), 0.008, [x, 0.9, -s.d / 2], [x, 0.9, s.d / 2], 6);
      kit.cyl(m.get('black'), 0.018, 0.018, 0.09, x, 0.882, (k % 2 ? 1 : -1) * (s.d / 2 - 0.05), 8, tilt(Math.PI / 2));
      for (const z of [-0.18, 0, 0.18]) kit.box(m.get(k % 3 ? 'fabricRed' : 'towelBlue'), 0.03, 0.1, 0.045, x, 0.83, z + (k % 2) * 0.04, 0.008);
    }
    kit.ball(m.get('white'), 0.018, 0.08, 0.828, 0.1);
  },
  'proc.slidingPanel': (kit, m, s) => {
    for (const x of [-1, 0, 1]) kit.box(m.get('black'), x ? 0.06 : 0.02, s.h, s.d - 0.02, x * (s.w / 2 - 0.03), 0, 0);
    for (const y of [0, s.h - 0.08]) kit.box(m.get('black'), s.w - 0.1, 0.08, s.d - 0.02, 0, y, 0);
    kit.box(m.get('glass'), s.w - 0.1, s.h - 0.16, 0.012, 0, 0.08, 0);
    kit.box(m.get('chrome'), 0.025, 0.36, s.d, (s.x < -7.5 ? 1 : -1) * (s.w / 2 - 0.09), 0.9, 0);
  },
  'proc.pouf': (kit, m, s) => {
    const colour = (['fabricMustard', 'terracotta', 'fabricRed', 'velvet'] as const)[Math.abs(Math.round(s.x * 3 + s.z)) % 4]!;
    kit.cyl(m.get(colour), s.w / 2 - 0.05, s.w / 2 - 0.05, s.h * 0.3, 0, 0, 0, 16);
    kit.cyl(m.get(colour), s.w / 2, s.w / 2 - 0.05, s.h * 0.3, 0, s.h * 0.3, 0, 16);
    kit.cyl(m.get(colour), s.w / 2 - 0.09, s.w / 2, s.h * 0.4, 0, s.h * 0.6, 0, 16);
    kit.add(m.get('linen'), new THREE.TorusGeometry(s.w / 2 - 0.004, 0.008, 5, 24), 0, s.h * 0.6, 0, tilt(Math.PI / 2));
  },
  'proc.floorLamp': (kit, m, s) => {
    kit.cyl(m.get('iron'), s.w * 0.32, s.w * 0.36, 0.035, 0, 0, 0, 14);
    kit.cyl(m.get('brass'), 0.014, 0.014, s.h - 0.34, 0, 0.035, 0, 8);
    kit.cyl(m.get('lamp'), s.w * 0.3, s.w / 2, 0.32, 0, s.h - 0.32, 0, 16);
  },
  // Along the far wall: the sink, the two machines built in, tiles to the ceiling, cupboards and the screened windows, and a worktop in use.
  'proc.counterNorth': (kit, m, s) =>
    units(kit, m, s.w, s.d, 'south', () => {
      wallTiles(kit, m, s.w, -s.d / 2 + 0.006);
      for (const [from, to] of [[-3.95, -2.7], [-0.65, 0.75], [2.75, 3.95]] as const) cupboards(kit, m, from, to, s.d);
      for (const at of [-1.65, 1.75]) screenWindow(kit, m, at, 1.75, -s.d / 2 + 0.03, seeded(Math.round(at * 10) + 40));
      worktop(kit, m, s.w, s.d, 0.87, [1]);
      // The sink with the dish rack and the teal basin beside it.
      kit.box(m.get('chrome'), 0.75, 0.012, 0.45, -2.5, 0.92, 0, 0.004);
      kit.box(m.get('black'), 0.58, 0.005, 0.34, -2.5, 0.933, 0.01);
      kit.rod(m.get('chrome'), 0.018, [-2.5, 0.92, -0.23], [-2.5, 1.2, -0.23], 8);
      kit.rod(m.get('chrome'), 0.015, [-2.5, 1.2, -0.23], [-2.5, 1.16, -0.05], 8);
      kit.cyl(m.get('poolTile'), 0.26, 0.19, 0.16, -3.55, 0.92, 0.02, 18);
      for (let k = 0; k < 7; k++) kit.cyl(m.get('white'), 0.11, 0.11, 0.016, -3.15 + k * 0.045, 1.02, -0.1, 14, tilt(0, 0, Math.PI / 2));
      for (const y of [0.95, 1.14]) kit.box(m.get('black'), 0.4, 0.014, 0.28, -3.01, y, -0.1);
      // Pots, the teapot, the kettle, the grill and two tagines.
      kit.cyl(m.get('chrome'), 0.15, 0.14, 0.2, -1.75, 0.92, -0.02, 18);
      kit.cyl(m.get('chrome'), 0.16, 0.16, 0.015, -1.75, 1.12, -0.02, 18);
      kit.ball(m.get('chrome'), 0.1, -0.15, 1.02, -0.08);
      kit.rod(m.get('chrome'), 0.015, [-0.08, 1.0, -0.08], [0.08, 1.11, -0.08]);
      kit.cyl(m.get('chrome'), 0.09, 0.11, 0.25, 1.5, 0.92, -0.1, 14);
      kit.box(m.get('black'), 0.44, 0.12, 0.3, 0.95, 0.92, -0.05, 0.03);
      kit.box(m.get('chrome'), 0.44, 0.03, 0.3, 0.95, 1.03, -0.05, 0.01);
      for (const [at, r] of [[2.25, 0.18], [2.75, 0.16]] as const) {
        kit.cyl(m.get('terracotta'), r + 0.02, r, 0.05, at, 0.92, 0, 18);
        kit.cyl(m.get('terracotta'), 0.03, r - 0.01, 0.2, at, 0.97, 0, 18);
        kit.ball(m.get('terracotta'), 0.033, at, 1.19, 0);
      }
      // Vegetables everywhere, on a board and loose, with bags and bottles.
      kit.box(m.get('woodLight'), 0.55, 0.03, 0.36, -1.05, 0.92, 0.04, 0.008);
      const random = seeded(77);
      for (let i = 0; i < 46; i++) kit.box(m.get(i % 7 === 0 ? 'orange' : i % 9 === 0 ? 'fabricRed' : 'leaf'), 0.19, 0.03, 0.04, -0.85 + random() * 0.8 - 0.4, 0.95 + random() * 0.07, random() * 0.34 - 0.17, 0, tilt(0, random() * 3, random() * 0.4 - 0.2));
      for (let i = 0; i < 9; i++) kit.ball(m.get(i % 3 ? 'orange' : 'fabricRed'), 0.055, 0.35 + random() * 0.35, 0.975, random() * 0.3 - 0.15);
      for (const [at, colour] of [[-1.35, 'linen'], [3.2, 'white'], [0.42, 'glass']] as const) kit.ball(m.get(colour), 0.13, at, 1.0, -0.12, 1.1, 0.8, 0.9);
      for (const at of [-2.02, -0.35, 1.25, 3.55, 3.68]) bottle(kit, m, at, 0.92, -0.18, at > 0 ? 'glass' : 'white');
      kit.box(m.get('fabricRed'), 0.24, 0.05, 0.3, 3.3, 0.92, 0.08, 0.02);
      // Jars, a roll of paper on its stand, cloths, a chopping board against the tiles and more packets.
      for (const [at, h, colour] of [[-1.5, 0.17, 'terracotta'], [-1.38, 0.13, 'orange'], [1.9, 0.19, 'lemon'], [2.02, 0.15, 'white'], [3.05, 0.22, 'glass']] as const) {
        kit.cyl(m.get(colour), 0.05, 0.05, h, at, 0.92, -0.2, 10);
        kit.cyl(m.get('woodLight'), 0.052, 0.052, 0.025, at, 0.92 + h, -0.2, 10);
      }
      kit.cyl(m.get('white'), 0.065, 0.065, 0.24, -2.05, 1.14, -0.14, 12);
      kit.box(m.get('curtain'), 0.34, 0.035, 0.26, -3.0, 0.92, 0.12, 0.012, tilt(0, 0.4));
      kit.box(m.get('towelBlue'), 0.3, 0.025, 0.22, -0.4, 0.92, 0.16, 0.01, tilt(0, -0.3));
      kit.box(m.get('woodLight'), 0.42, 0.3, 0.025, 0.55, 0.93, -0.25, 0.008, tilt(-0.14));
      for (const [at, colour] of [[1.15, 'lemon'], [3.8, 'towelBlue']] as const) kit.box(m.get(colour), 0.13, 0.22, 0.08, at, 0.92, -0.18, 0.02);
      // The white fronts of the two machines.
      for (const [at, washer] of [[-3.4, false], [-0.9, true]] as const) {
        kit.box(m.get('white'), 0.6, 0.76, 0.03, at, 0.1, s.d / 2 - 0.01, 0.01);
        kit.box(m.get('black'), 0.2, 0.045, 0.012, at + 0.12, 0.76, s.d / 2 + 0.008);
        kit.cyl(m.get('chrome'), 0.03, 0.03, 0.025, at - 0.18, 0.77, s.d / 2 + 0.01, 10, tilt(Math.PI / 2));
        if (washer) kit.add(m.get('black'), new THREE.TorusGeometry(0.19, 0.035, 8, 24), at, 0.42, s.d / 2 + 0.012);
      }
    }),
  // The short leg of the L, along the east wall.
  'proc.counterEast': (kit, m, s) =>
    units(kit, m, s.d, s.w, 'west', () => {
      wallTiles(kit, m, s.d, -s.w / 2 + 0.006);
      cupboards(kit, m, -s.d / 2 + 0.05, s.d / 2 - 0.9, s.w);
      worktop(kit, m, s.d, s.w, 0.87, [1]);
      for (let k = 0; k < 4; k++) bottle(kit, m, -1.6 + k * 0.1, 0.92, -0.05, 'glass');
      kit.box(m.get('black'), 0.3, 0.36, 0.3, -0.6, 0.92, -0.08, 0.05);
      kit.cyl(m.get('terracotta'), 0.03, 0.17, 0.18, 0.3, 0.96, -0.02, 16);
      kit.cyl(m.get('terracotta'), 0.19, 0.16, 0.05, 0.3, 0.92, -0.02, 16);
      fruitBowl(kit, m, 1.2, 0.92, 0);
      bottle(kit, m, 1.9, 0.92, 0.1, 'glass');
    }),
  'proc.tallUnit': (kit, m, s) => {
    kit.box(m.get('cabinet'), s.w, s.h, s.d - 0.02, 0, 0, -0.01, 0.01);
    for (const [y, h] of [[0.1, 1.25], [1.4, 0.85]] as const) for (const side of [-1, 1]) {
      kit.box(m.get('cabinet'), s.w / 2 - 0.02, h, 0.02, (side * s.w) / 4, y, s.d / 2 - 0.012, 0.006);
      kit.box(m.get('chrome'), 0.02, 0.22, 0.03, side * 0.06, y + h / 2 - 0.11, s.d / 2 + 0.01);
    }
  },
  'proc.diningTable': (kit, m, s) => {
    legs(kit, m.get('blackWood'), s.w, s.d, s.h - 0.05, 0.045, 0.14);
    kit.box(m.get('blackWood'), s.w, 0.05, s.d, 0, s.h - 0.05, 0, 0.012);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) for (const z of [-1, 1]) {
      kit.box(m.get('linen'), 0.44, 0.008, 0.3, x, s.h, z * 0.27);
      for (let k = -2; k <= 2; k++) kit.box(m.get('black'), 0.44, 0.002, 0.012, x, s.h + 0.008, z * 0.27 + k * 0.05);
    }
    bottle(kit, m, 0.05, s.h, 0.05, 'glass');
  },
  // A black wing chair, its wings on the side away from the table.
  'proc.wingChair': (kit, m, s) => {
    const back = s.z < -11.4 ? -1 : 1;
    legs(kit, m.get('blackWood'), s.w - 0.04, s.d - 0.04, 0.4, 0.025, 0.04);
    kit.box(m.get('chair'), s.w - 0.03, 0.1, s.d - 0.03, 0, 0.4, 0, 0.04);
    kit.box(m.get('chair'), s.w - 0.1, s.h - 0.46, 0.09, 0, 0.46, back * (s.d / 2 - 0.06), 0.05);
    for (const side of [-1, 1]) kit.box(m.get('chair'), 0.07, s.h - 0.52, 0.2, side * (s.w / 2 - 0.05), 0.5, back * (s.d / 2 - 0.12), 0.035);
  },
  // The brown velvet U: its back, its two arms and the broad end of the east one, each of seat and back cushions with seams between.
  'proc.sofa': (kit, m, s) => {
    const velvet = m.get('velvet');
    const puff = (w: number, h: number, d: number, x: number, y: number, z: number) => kit.add(velvet, new RoundedBoxGeometry(w, h, d, 3, Math.min(0.1, h / 2 - 0.01)), x, y + h / 2, z);
    const throwOn = (x: number, z: number, yaw: number, dark: boolean) => kit.with(x, 0.45, z, yaw, () => kit.add(m.get(dark ? 'shag' : 'curtain'), new RoundedBoxGeometry(0.46, 0.38, 0.14, 3, 0.065), 0, 0.19, 0, tilt(-0.22)));
    const chaise = s.w === 1.6;
    slab(kit, velvet, s.w, 0.2, s.d, 0, 0.02, 0, chaise ? 0.45 : 0.12);
    if (chaise) {
      puff(s.w - 0.02, 0.24, s.d - 0.02, 0, 0.21, 0);
      puff(0.3, s.h - 0.42, s.d - 0.1, s.w / 2 - 0.16, 0.4, 0);
      throwOn(s.w / 2 - 0.4, 0.1, -Math.PI / 2, true);
    } else if (s.w > s.d) {
      const seats = Math.round(s.w / 1.2);
      const each = s.w / seats;
      for (let i = 0; i < seats; i++) {
        const x = -s.w / 2 + (i + 0.5) * each;
        puff(each - 0.025, 0.24, s.d - 0.02, x, 0.21, 0);
        puff(each - 0.04, s.h - 0.43, 0.3, x, 0.43, -s.d / 2 + 0.16);
      }
      for (const [x, dark] of [[-1.9, true], [-1.35, false], [0.25, true], [1.5, false], [2.0, true]] as const) throwOn(x, -s.d / 2 + 0.4, x * 0.1, dark);
    } else {
      const out = s.x < -8.5 ? -1 : 1;
      const each = s.d / 2;
      for (let i = 0; i < 2; i++) {
        const z = -s.d / 2 + (i + 0.5) * each;
        puff(s.w - 0.02, 0.24, each - 0.025, 0, 0.21, z);
        puff(0.3, s.h - 0.43, each - 0.04, out * (s.w / 2 - 0.16), 0.43, z);
      }
      for (const [z, dark] of [[-0.9, false], [0.35, true]] as const) throwOn(out * (s.w / 2 - 0.4), z, -out * (Math.PI / 2), dark);
    }
  },
  // The round marble top on its brass drum, on the black shaggy rug, with cans, a cap and a remote.
  'proc.coffeeTable': (kit, m, s) => {
    const r = s.w / 2 + 0.06;
    slab(kit, m.get('shag'), 3.1, 0.012, 2.9, 0, 0, 0, 0.05);
    const random = seeded(23);
    for (let i = 0; i < 500; i++) kit.add(m.get('shag'), blade(0.035), random() * 3.0 - 1.5, 0.025, random() * 2.8 - 1.4, tilt(random() * 2 - 1, random() * 6.3, random() * 2 - 1));
    kit.cyl(m.get('brass'), 0.24, 0.27, s.h - 0.07, 0, 0.012, 0, 24);
    kit.cyl(m.get('floorLiving'), r, r, 0.07, 0, s.h - 0.058, 0, 32);
    for (const [x, z] of [[0.33, -0.1], [0.18, 0.3], [-0.36, 0.04]] as const) kit.cyl(m.get('fabricRed'), 0.033, 0.033, 0.12, x, s.h, z, 10);
    kit.ball(m.get('white'), 0.1, -0.05, s.h + 0.03, 0.3, 1, 0.55, 1);
    kit.box(m.get('white'), 0.11, 0.012, 0.08, -0.05, s.h + 0.01, 0.39, 0);
    kit.box(m.get('black'), 0.05, 0.02, 0.17, 0.08, s.h, -0.33, 0.006, tilt(0, 0.7));
  },
  'proc.ironing': (kit, m, s) => {
    for (const x of [-1, 1]) {
      kit.rod(m.get('chrome'), 0.015, [x * 0.45, 0, -s.d / 2 + 0.02], [-x * 0.35, s.h - 0.1, 0]);
      kit.rod(m.get('chrome'), 0.015, [x * 0.45, 0, s.d / 2 - 0.02], [-x * 0.35, s.h - 0.1, 0]);
      kit.rod(m.get('chrome'), 0.015, [x * 0.45, 0.015, -s.d / 2 + 0.02], [x * 0.45, 0.015, s.d / 2 - 0.02]);
    }
    slab(kit, m.get('linen'), s.w, 0.04, s.d - 0.08, 0, s.h - 0.1, 0, 0.17);
    // The iron standing on its heel, and a pile of clothes.
    kit.add(m.get('black'), new THREE.ConeGeometry(0.11, 0.24, 8), 0.42, s.h + 0.06, 0);
    for (const [k, colour] of (['white', 'towelBlue', 'linen', 'shag'] as const).entries()) kit.box(m.get(colour), 0.45 - k * 0.04, 0.05, 0.3, -0.25 + (k % 2) * 0.06, s.h - 0.06 + k * 0.048, 0, 0.02, tilt(0, k * 0.25));
  },
  'proc.partySpeaker': (kit, m, s) => {
    slab(kit, m.get('black'), s.w, s.h - 0.28, s.d, 0, 0.08, 0, 0.18);
    for (const x of [-1, 1]) kit.cyl(m.get('black'), 0.08, 0.08, 0.06, x * (s.w / 2 - 0.08), 0.08 - 0.03, s.d / 2 - 0.12, 12, tilt(0, 0, Math.PI / 2));
    kit.box(m.get('black'), s.w - 0.1, 0.08, s.d - 0.1, 0, 0, 0);
    for (const x of [-0.14, 0.14]) kit.rod(m.get('black'), 0.018, [x, s.h - 0.2, -s.d / 2 + 0.08], [x, s.h, -s.d / 2 + 0.08]);
    kit.rod(m.get('black'), 0.022, [-0.14, s.h - 0.01, -s.d / 2 + 0.08], [0.14, s.h - 0.01, -s.d / 2 + 0.08]);
    for (const [y, r] of [[0.32, 0.17], [0.66, 0.1]] as const) kit.add(m.get('chrome'), new THREE.TorusGeometry(r, 0.01, 5, 20), 0, y, s.d / 2 + 0.006);
  },
  'proc.console': (kit, m, s) => {
    legs(kit, m.get('woodLight'), s.w, s.d, s.h - 0.07, 0.04, 0.07);
    kit.box(m.get('woodLight'), s.w, 0.07, s.d, 0, s.h - 0.07, 0, 0.012);
    kit.box(m.get('woodLight'), s.w - 0.1, 0.03, s.d - 0.1, 0, 0.2, 0, 0.008);
    // A scented candle, a tin and a key.
    kit.cyl(m.get('glass'), 0.07, 0.07, 0.11, 0, s.h, 0.3, 14);
    kit.cyl(m.get('lamp'), 0.012, 0.018, 0.04, 0, s.h + 0.06, 0.3, 8);
    kit.cyl(m.get('towelBlue'), 0.045, 0.045, 0.17, 0.05, s.h, -0.35, 12);
    kit.box(m.get('black'), 0.09, 0.025, 0.05, -0.1, s.h, -0.05, 0.01);
  },
  'proc.stems': (kit, m, s) => {
    kit.cyl(m.get('white'), s.w / 2, s.w / 2 - 0.08, 0.45, 0, 0, 0, 16);
    const random = seeded(61);
    for (let i = 0; i < 16; i++) {
      const top: [number, number, number] = [random() * 0.56 - 0.28, s.h - random() * 0.35, random() * 0.56 - 0.28];
      kit.rod(m.get('brass'), 0.006, [0, 0.4, 0], top, 3);
      leaves(kit, m.get('brass'), top[0], top[1], top[2], 0.08, 9, 0.03, random);
    }
  },
  'proc.squatRack': (kit, m, s) => {
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) kit.box(m.get('black'), 0.08, s.h, 0.08, x * (s.w / 2 - 0.2), 0, z * (s.d / 2 - 0.12));
      kit.box(m.get('black'), 0.08, 0.07, s.d, x * (s.w / 2 - 0.2), 0, 0);
      kit.box(m.get('black'), 0.08, 0.08, s.d - 0.2, x * (s.w / 2 - 0.2), s.h - 0.08, 0);
    }
    for (const z of [-1, 1]) kit.box(m.get('black'), s.w - 0.4, 0.08, 0.08, 0, s.h - 0.08, z * (s.d / 2 - 0.12));
    kit.rod(m.get('chrome'), 0.018, [-s.w / 2, 1.25, -s.d / 2 + 0.04], [s.w / 2, 1.25, -s.d / 2 + 0.04], 8);
    for (const x of [-1, 1]) kit.cyl(m.get('black'), 0.22, 0.22, 0.08, x * (s.w / 2 - 0.08), 1.03, -s.d / 2 + 0.04, 20, tilt(0, 0, Math.PI / 2));
  },
  // An adjustable bench, its back rest raised.
  'proc.flatBench': (kit, m, s) => {
    for (const z of [-1, 1]) {
      kit.box(m.get('black'), s.w, 0.06, 0.09, 0, 0, z * (s.d / 2 - 0.12));
      kit.box(m.get('black'), 0.07, 0.38, 0.07, 0, 0.04, z * (s.d / 2 - 0.3));
    }
    kit.box(m.get('black'), 0.07, 0.07, s.d - 0.1, 0, 0.06, 0);
    kit.box(m.get('shag'), 0.3, 0.09, 0.5, 0, 0.42, s.d / 2 - 0.27, 0.03);
    kit.box(m.get('shag'), 0.3, 0.09, 0.85, 0, s.h - 0.19, -0.24, 0.03, tilt(0.22));
  },
  'proc.board': (kit, m, s) => {
    for (const x of [-1, 1]) {
      kit.rod(m.get('woodDark'), 0.025, [x * (s.w / 2 - 0.06), 0, 0.14], [x * (s.w / 2 - 0.06), s.h, 0]);
      kit.rod(m.get('woodDark'), 0.025, [x * (s.w / 2 - 0.06), 0, -0.14], [x * (s.w / 2 - 0.06), s.h, 0]);
    }
    kit.box(m.get('woodLight'), s.w, 1.15, 0.05, 0, s.h - 1.2, -0.02, 0.01);
    kit.box(m.get('white'), s.w - 0.1, 1.05, 0.012, 0, s.h - 1.15, -0.05);
    const random = seeded(5);
    for (let k = 0; k < 14; k++) kit.box(m.get((['lemon', 'fabricRed', 'towelBlue', 'leaf', 'orange'] as const)[k % 5]!), 0.14, 0.14, 0.006, -0.65 + (k % 7) * 0.21 + random() * 0.04, 1.05 + Math.floor(k / 7) * 0.34 + random() * 0.1, -0.059, 0, tilt(0, 0, random() * 0.2 - 0.1));
    kit.box(m.get('woodDark'), s.w - 0.2, 0.03, 0.1, 0, s.h - 1.24, -0.08);
  },
  'proc.bookcase': (kit, m, s) => {
    // One along a north wall faces south; the others face away from their side wall.
    const along = s.w > s.d;
    const face = along ? 0 : s.x < -10 || (s.x < 0 && s.x > -4) ? Math.PI / 2 : -Math.PI / 2;
    kit.with(0, 0, 0, face, () => {
      const [w, d] = along ? [s.w, s.d] : [s.d, s.w];
      kit.box(m.get('woodDark'), w, s.h, 0.03, 0, 0, -d / 2 + 0.015);
      for (let k = 0; k <= 4; k++) kit.box(m.get('woodDark'), 0.035, s.h, d, -w / 2 + 0.018 + (k * (w - 0.036)) / 4, 0, 0);
      const random = seeded(Math.round(s.z * 11) >>> 0);
      for (let row = 0; row < 6; row++) {
        const y = 0.06 + row * ((s.h - 0.09) / 5);
        kit.box(m.get('woodLight'), w, 0.03, d, 0, y - 0.03, 0);
        if (row === 5) break;
        for (let x = -w / 2 + 0.07; x < w / 2 - 0.1; ) {
          const pick = random();
          if (pick < 0.78) {
            const wide = 0.025 + random() * 0.035;
            const tall = 0.2 + random() * 0.14;
            kit.box(m.get((['velvet', 'fabricRed', 'towelBlue', 'white', 'fabricMustard', 'black', 'linen'] as const)[Math.floor(random() * 7)]!), wide, tall, d * 0.62, x + wide / 2, y, 0.02);
            x += wide + 0.004;
          } else if (pick < 0.86) {
            kit.cyl(m.get(random() < 0.5 ? 'terracotta' : 'brass'), 0.04, 0.08, 0.16 + random() * 0.1, x + 0.09, y, 0, 10);
            x += 0.2;
          } else x += 0.12;
        }
      }
      leaves(kit, m.get('leaf'), w / 2 - 0.45, s.h + 0.12, 0, 0.2, 40, 0.07, random);
    });
  },
  'proc.pingPong': (kit, m, s) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box(m.get('iron'), 0.06, 0.73, 0.06, x * 1.05, 0, z * 0.6);
    for (const x of [-1, 1]) kit.box(m.get('iron'), 0.05, 0.05, 1.2, x * 1.05, 0.14, 0);
    kit.box(m.get('court'), s.w, 0.035, s.d, 0, 0.73, 0);
    for (const z of [-s.d / 2 + 0.012, 0, s.d / 2 - 0.012]) kit.box(m.get('white'), s.w, 0.004, z === 0 ? 0.008 : 0.022, 0, 0.765, z);
    for (const x of [-s.w / 2 + 0.012, s.w / 2 - 0.012]) kit.box(m.get('white'), 0.022, 0.004, s.d, x, 0.766, 0);
    kit.box(m.get('white'), 0.015, 0.025, s.d, 0, 0.895, 0);
    for (let z = -s.d / 2 + 0.03; z < s.d / 2; z += 0.07) kit.box(m.get('black'), 0.006, 0.13, 0.006, 0, 0.765, z);
    for (const [x, z] of [[-0.9, 0.3], [0.85, -0.25]] as const) {
      kit.cyl(m.get(x < 0 ? 'fabricRed' : 'black'), 0.08, 0.08, 0.016, x, 0.766, z, 16);
      kit.box(m.get('woodLight'), 0.1, 0.018, 0.028, x + 0.11, 0.766, z, 0.006);
    }
    kit.ball(m.get('white'), 0.02, 0.35, 0.786, 0.2);
  },
  'proc.clothesRail': (kit, m, s) => {
    for (const z of [-1, 1]) {
      kit.rod(m.get('iron'), 0.02, [0, 0, z * (s.d / 2 - 0.05)], [0, s.h, z * (s.d / 2 - 0.05)]);
      kit.box(m.get('iron'), s.w, 0.04, 0.06, 0, 0, z * (s.d / 2 - 0.05));
    }
    kit.rod(m.get('chrome'), 0.016, [0, s.h - 0.03, -s.d / 2 + 0.05], [0, s.h - 0.03, s.d / 2 - 0.05], 8);
    const random = seeded(23);
    for (let z = -s.d / 2 + 0.18; z < s.d / 2 - 0.12; z += 0.12) {
      const long = 0.65 + random() * 0.4;
      kit.box(m.get((['velvet', 'fabricRed', 'towelBlue', 'white', 'fabricMustard', 'black', 'linen'] as const)[Math.floor(random() * 7)]!), 0.42 + random() * 0.1, long, 0.045, 0, s.h - 0.14 - long, z, 0.02);
      kit.rod(m.get('chrome'), 0.006, [0, s.h - 0.14, z], [0, s.h - 0.03, z]);
    }
    for (const z of [-0.5, 0.2]) kit.box(m.get('black'), 0.22, 0.09, 0.3, 0.1, 0.02, z, 0.03);
  },
  'proc.crates': (kit, m, s) => {
    for (let k = 0; k < 3; k++) kit.box(m.get('woodLight'), s.w, 0.3, s.d, 0, k * 0.31, 0, 0.02);
    for (let i = 0; i < 6; i++) kit.ball(m.get(s.x > 5 ? 'orange' : 'lemon'), 0.07, -0.18 + (i % 3) * 0.18, 0.93, -0.09 + Math.floor(i / 3) * 0.18);
  },
  'proc.gymBall': (kit, m, s) => kit.ball(m.get('velvet'), s.w / 2, 0, s.w / 2, 0),
  'proc.luggage': (kit, m, s) => {
    // Two hard cases and a soft bag on top of one.
    kit.box(m.get('velvet'), s.w - 0.05, s.h, s.d / 2 - 0.05, 0, 0, -s.d / 4, 0.08);
    kit.box(m.get('black'), s.w - 0.05, s.h - 0.22, s.d / 2 - 0.05, 0, 0, s.d / 4, 0.08);
    kit.box(m.get('fabricMustard'), s.w - 0.3, 0.2, s.d / 2 - 0.2, 0, s.h - 0.22, s.d / 4, 0.08);
    for (const [z, y] of [[-s.d / 4, s.h], [s.d / 4, s.h - 0.02]] as const) kit.box(m.get('chrome'), 0.16, 0.02, 0.04, 0, y, z);
  },
  'proc.pot': (kit, m, s) => pot(kit, m, s.w, s.h, Math.round(s.x * 13 + s.z * 7) >>> 0),
  'proc.desk': (kit, m, s) => {
    kit.box(m.get('woodLight'), s.w, 0.055, s.d, 0, s.h - 0.055, 0, 0.012);
    for (let k = 0; k <= 6; k++) kit.box(m.get('black'), 0.05, s.h - 0.055, s.d - 0.15, -s.w / 2 + 0.1 + k * ((s.w - 0.2) / 6), 0, -0.02);
    for (let i = 0; i < 6; i++) {
      const x = -2.5 + 1.8 * i - s.x;
      // Each screen's cable down the back, and the odd mug and lamp.
      kit.rod(m.get('black'), 0.007, [x, s.h + 0.05, -0.33], [x + 0.25, s.h - 0.02, -0.53]);
      kit.rod(m.get('black'), 0.007, [x + 0.25, s.h - 0.02, -0.53], [x + 0.35, 0.02, -0.5]);
      if (i % 2) cup(kit, m, x + 0.45, s.h, 0.05, i % 4 === 1 ? 'fabricRed' : 'white');
      else tableLamp(kit, m, x - 0.55, s.h, -0.3);
      if (i === 2) for (let k = 0; k < 3; k++) kit.box(m.get(k ? 'fabricMustard' : 'towelBlue'), 0.22, 0.04, 0.3, x + 0.6, s.h + k * 0.042, -0.05, 0.006, tilt(0, k * 0.15));
    }
  },
  'proc.pergolaPost': (kit, m, s) => {
    kit.box(m.get('plinth'), s.w, 0.18, s.d, 0, 0, 0, 0.01);
    kit.box(m.get('beam'), s.w - 0.05, s.h - 0.18, s.d - 0.05, 0, 0.18, 0, 0.012);
  },
  // A black slatted frame on two wheels, its striped cushion leaving the slats at the foot bare.
  'proc.lounger': (kit, m, s) => kit.with(0, 0, 0, s.w > s.d ? 0 : -Math.PI / 2, () => {
    const [long, wide] = [Math.max(s.w, s.d), Math.min(s.w, s.d)];
    for (const z of [-1, 1]) {
      const side = z * (wide / 2 - 0.035);
      kit.box(m.get('black'), long, 0.06, 0.05, 0, 0.24, side, 0.012);
      for (const x of [-long / 2 + 0.3, long / 2 - 0.05]) kit.box(m.get('black'), 0.05, 0.25, 0.05, x, 0, side);
      kit.add(m.get('black'), new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), -long / 2 + 0.11, 0.1, side, tilt(Math.PI / 2));
      kit.rod(m.get('black'), 0.022, [-0.38, 0.28, side], [-long / 2 + 0.1, 0.72, side]);
    }
    for (let x = -0.45; x < long / 2 - 0.05; x += 0.13) kit.box(m.get('black'), 0.07, 0.025, wide - 0.06, x, 0.28, 0);
    cushion(kit, m, 1.05, 0.12, wide - 0.1, 0.02, 0.37, 0);
    cushion(kit, m, 0.66, 0.11, wide - 0.1, -0.62, 0.57, -0.75);
  }),
  'proc.drumTable': (kit, m, s) => kit.cyl(m.get('black'), s.w / 2, s.w / 2, s.h, 0, 0, 0, 24),
  // A high table on a wooden frame with a white marble top, long along z.
  'proc.barTable': (kit, m, s) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box(m.get('woodLight'), 0.08, s.h - 0.05, 0.08, x * (s.w / 2 - 0.06), 0, z * (s.d / 2 - 0.06), 0.01);
    for (const y of [0.22, s.h - 0.13]) {
      for (const x of [-1, 1]) kit.box(m.get('woodLight'), 0.05, 0.08, s.d - 0.1, x * (s.w / 2 - 0.06), y, 0, 0.01);
      for (const z of [-1, 1]) kit.box(m.get('woodLight'), s.w - 0.1, 0.08, 0.05, 0, y, z * (s.d / 2 - 0.06), 0.01);
    }
    kit.box(m.get('white'), s.w, 0.05, s.d, 0, s.h - 0.05, 0, 0.012);
    for (const [z, x] of [[-0.3, 0.08], [0.15, -0.1], [0.35, 0.1]] as const) cup(kit, m, x, s.h, z);
  },
  'proc.gazeboPost': (kit, m, s) => kit.box(m.get('terracotta'), s.w, s.h, s.d, 0, 0, 0, 0.02),
  'proc.gazeboTable': (kit, m, s) => {
    legs(kit, m.get('woodLight'), s.w, s.d, s.h - 0.06, 0.035, 0.1);
    kit.box(m.get('woodLight'), s.w, 0.06, s.d, 0, s.h - 0.06, 0, 0.012);
    for (const [x, z] of [[-0.4, 0.15], [0.1, -0.2], [0.45, 0.1]] as const) cup(kit, m, x, s.h, z);
  },
  'proc.wickerChair': (kit, m, s) => {
    // Its back is on the side away from the table.
    const back = s.z < -2.8 ? -1 : 1;
    kit.box(m.get('woodLight'), s.w - 0.02, 0.3, s.d - 0.02, 0, 0.16, 0, 0.04);
    legs(kit, m.get('woodLight'), s.w - 0.04, s.d - 0.04, 0.18, 0.02, 0.04);
    kit.box(m.get('woodLight'), s.w - 0.02, s.h - 0.46, 0.07, 0, 0.46, back * (s.d / 2 - 0.05), 0.03);
    kit.box(m.get('linen'), s.w - 0.1, 0.05, s.d - 0.14, 0, 0.46, -back * 0.03, 0.02);
  },
  'proc.stripedCover': (kit, m, s) => {
    const cloth = new THREE.BoxGeometry(s.w, s.h - 0.15, 0.1);
    const uv = cloth.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * s.w) / 0.7);
    kit.add(m.get('stripes'), cloth, 0, 0.15 + (s.h - 0.15) / 2, 0);
    for (const x of [-1, 1]) kit.box(m.get('black'), 0.07, 0.15, s.d, x * (s.w / 2 - 0.1), 0, 0);
  },
  'proc.gymPost': (kit, m, s) => kit.box(m.get('black'), s.w, s.h, s.d, 0, 0, 0),
  'proc.speaker': (kit, m, s) => {
    kit.box(m.get('black'), s.w, s.h, s.d, 0, 0, 0, 0.04);
    for (const [y, r] of [[0.32, 0.17], [0.74, 0.11]] as const) kit.add(m.get('chrome'), new THREE.TorusGeometry(r, 0.012, 5, 20), 0, y, -s.d / 2 - 0.008);
  },
  'proc.blueReturn': (kit, m, s) => {
    kit.box(m.get('cobalt'), s.w, s.h - 0.06, s.d, 0, 0, 0);
    kit.box(m.get('white'), s.w + 0.06, 0.06, s.d + 0.04, 0, s.h - 0.06, 0, 0.02);
  },
  'proc.gardenWall': (kit, m, s) => {
    kit.box(m.get('ochre'), s.w, s.h, s.d, 0, 0, 0);
    ivy(kit, m, s.w, s.h, s.x);
  },
  'proc.blueWall': (kit, m, s) => {
    kit.box(m.get('cobalt'), s.w, s.h - 0.08, s.d, 0, 0, 0);
    kit.box(m.get('white'), s.w + 0.08, 0.08, s.d + 0.08, 0, s.h - 0.08, 0, 0.02);
  },
  // A fan palm with the stubs of cut fronds up its trunk.
  'proc.fanPalm': (kit, m, s) => {
    const top = s.h + 1.1;
    kit.cyl(m.get('woodDark'), 0.15, s.w / 2, top, 0, 0, 0, 10);
    for (let k = 0; k < 70; k++) {
      const a = k * 2.4;
      const y = 0.15 + (k / 70) * (top - 0.3);
      const r = s.w / 2 - 0.06 - (y / top) * 0.08;
      kit.box(m.get(k % 3 ? 'woodDark' : 'woodLight'), 0.07, 0.16, 0.05, Math.sin(a) * r, y, Math.cos(a) * r, 0, tilt(0.5, a, 0));
    }
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + 0.3;
      const rise = 0.25 + (k % 3) * 0.35;
      const hub: [number, number, number] = [Math.sin(a) * 0.75, top + rise, Math.cos(a) * 0.75];
      kit.rod(m.get('leafGrey'), 0.025, [0, top, 0], hub, 4);
      for (let i = -5; i <= 5; i++) {
        const b = a + i * 0.19;
        const long = 1.05 - Math.abs(i) * 0.07;
        const tip: [number, number, number] = [hub[0] + Math.sin(b) * long, hub[1] + 0.25 - Math.abs(i) * 0.03 - 0.45, hub[2] + Math.cos(b) * long];
        const leaf = new THREE.ConeGeometry(0.075, long, 3).scale(1, 1, 0.15);
        const along = new THREE.Vector3(...tip).sub(new THREE.Vector3(...hub));
        const length = along.length();
        leaf.scale(1, length / long, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
        kit.add(m.get('leaf'), leaf, (hub[0] + tip[0]) / 2, (hub[1] + tip[1]) / 2, (hub[2] + tip[2]) / 2);
      }
    }
  },
  // A domed cream canopy with a knotted fringe and long tassels.
  'proc.parasol': (kit, m, s) => {
    kit.cyl(m.get('iron'), 0.22, 0.26, 0.06, 0, 0, 0, 16);
    kit.cyl(m.get('woodLight'), 0.025, 0.03, s.h - 0.1, 0, 0, 0, 8);
    const [r, open] = [1.3, 0.95];
    const sphere = r / Math.sin(open);
    const rim = s.h - sphere * (1 - Math.cos(open));
    const dome = () => new THREE.SphereGeometry(sphere, 16, 5, 0, Math.PI * 2, 0, open);
    kit.add(m.get('linen'), dome(), 0, s.h - sphere, 0);
    // The underside, so that the canopy is seen from below too.
    kit.add(m.get('linen'), dome().scale(-1, 1, 1), 0, s.h - sphere - 0.012, 0);
    kit.ball(m.get('brass'), 0.04, 0, s.h + 0.02, 0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      kit.rod(m.get('woodLight'), 0.008, [0, s.h - 0.25, 0], [Math.sin(a) * r, rim, Math.cos(a) * r]);
    }
    const count = 44;
    const on = (k: number, y: number): [number, number, number] => [Math.sin((k / count) * Math.PI * 2) * r, y, Math.cos((k / count) * Math.PI * 2) * r];
    for (let k = 0; k < count; k++) {
      kit.rod(m.get('linen'), 0.007, on(k, rim), on(k + 1, rim - 0.2), 3);
      kit.rod(m.get('linen'), 0.007, on(k + 1, rim), on(k, rim - 0.2), 3);
      const [x, , z] = on(k, 0);
      kit.ball(m.get('linen'), 0.028, x, rim - 0.21, z);
      kit.cyl(m.get('linen'), 0.012, 0.035, k % 2 ? 0.34 : 0.26, x, rim - 0.21 - (k % 2 ? 0.34 : 0.26), z, 4);
    }
  },
  'proc.shower': (kit, m, s) => {
    kit.box(m.get('woodDark'), 0.9, 0.02, 0.9, 0, 0, 0);
    for (let k = 0; k < 8; k++) kit.box(m.get('woodLight'), 0.9, 0.015, 0.085, 0, 0.02, -0.4 + k * 0.115, 0.004);
    kit.cyl(m.get('black'), 0.03, 0.04, s.h, 0, 0, 0, 10);
    kit.rod(m.get('black'), 0.022, [0, s.h - 0.03, 0], [-0.35, s.h - 0.03, 0], 8);
    kit.cyl(m.get('black'), 0.05, 0.13, 0.05, -0.35, s.h - 0.11, 0, 14);
    kit.box(m.get('black'), 0.12, 0.09, 0.09, 0, 1.05, 0, 0.02);
  },
  // Rolled towels in a round basket.
  'proc.towelBasket': (kit, m, s) => {
    kit.cyl(m.get('woodLight'), s.w / 2, s.w / 2 - 0.05, 0.4, 0, 0, 0, 14);
    for (let k = 0; k < 4; k++) kit.add(m.get(k % 2 ? 'towelBlue' : 'white'), new THREE.CylinderGeometry(0.09, 0.09, 0.55, 10), (k - 1.5) * 0.13, 0.44 + (k % 2) * 0.07, 0, tilt(Math.PI / 2));
  },
  'proc.net': (kit, m, s) => {
    for (const x of [-1, 1]) kit.cyl(m.get('iron'), 0.04, 0.05, s.h + 0.06, x * (s.w / 2 - 0.05), 0, 0, 10);
    kit.box(m.get('white'), s.w - 0.1, 0.06, 0.035, 0, s.h - 0.06, 0);
    for (let x = -s.w / 2 + 0.12; x < s.w / 2 - 0.08; x += 0.11) kit.box(m.get('black'), 0.008, s.h - 0.14, 0.008, x, 0.08, 0);
    for (let y = 0.1; y < s.h - 0.08; y += 0.11) kit.box(m.get('black'), s.w - 0.14, 0.008, 0.008, 0, y, 0);
  },
  'proc.fencePost': (kit, m, s) => {
    kit.cyl(m.get('iron'), 0.035, 0.05, s.h, 0, 0, 0, 8);
    kit.ball(m.get('iron'), 0.055, 0, s.h, 0);
  },
  'proc.bench': (kit, m, s) => {
    for (const z of [-1, 0, 1]) {
      kit.rod(m.get('iron'), 0.028, [-0.2, 0, z * (s.d / 2 - 0.12)], [-0.2, 0.45, z * (s.d / 2 - 0.12)]);
      kit.rod(m.get('iron'), 0.028, [0.2, 0, z * (s.d / 2 - 0.12)], [0.24, s.h, z * (s.d / 2 - 0.12)]);
    }
    for (let k = 0; k < 4; k++) kit.box(m.get('woodLight'), 0.1, 0.035, s.d, -0.2 + k * 0.125, 0.45, 0, 0.012);
    for (const y of [0.62, 0.78]) kit.box(m.get('woodLight'), 0.035, 0.11, s.d, 0.23, y, 0, 0.012);
    // Paddles and balls left on the seat and under it.
    for (const [z, colour] of [[-0.6, 'fabricRed'], [-0.35, 'towelBlue']] as const) {
      kit.cyl(m.get(colour), 0.11, 0.11, 0.018, -0.08, 0.487, z, 16);
      kit.box(m.get('black'), 0.13, 0.02, 0.035, -0.22, 0.487, z, 0.008);
    }
    for (const [x, y, z] of [[0, 0.52, 0.4], [0.05, 0.52, 0.52], [-0.45, 0.045, 0.8], [-0.7, 0.045, -0.9]] as const) kit.ball(m.get('lemon'), 0.037, x, y, z);
  },
  // A round ice bath: a black tub with a white rim.
  'proc.plunge': (kit, m, s) => {
    const r = s.w / 2;
    kit.cyl(m.get('black'), r - 0.03, r - 0.06, s.h - 0.04, 0, 0, 0, 24);
    kit.add(m.get('white'), new THREE.TorusGeometry(r - 0.05, 0.05, 8, 28), 0, s.h - 0.05, 0, tilt(Math.PI / 2));
    kit.add(m.get('glass'), new THREE.CircleGeometry(r - 0.08, 24), 0, s.h - 0.035, 0, tilt(-Math.PI / 2));
  },
  'proc.gateLeaf': (kit, m, box) => kit.with(0, 0, 0, box.d > box.w ? Math.PI / 2 : 0, () => {
    const s = { ...box, w: Math.max(box.w, box.d) };
    for (const y of [0.12, 0.55, s.h - 0.45]) kit.box(m.get('iron'), s.w, 0.07, 0.06, 0, y, 0, 0.01);
    for (let x = -s.w / 2 + 0.08; x <= s.w / 2 - 0.05; x += 0.18) {
      kit.box(m.get('iron'), 0.04, s.h - 0.22, 0.04, x, 0.06, 0);
      kit.cyl(m.get('brass'), 0, 0.035, 0.14, x, s.h - 0.16, 0, 6);
    }
    for (const x of [-s.w / 4, s.w / 4]) kit.add(m.get('brass'), new THREE.TorusGeometry(0.16, 0.018, 6, 18), x, 0.34, 0);
  }),
  'proc.pillar': (kit, m, s) => {
    kit.box(m.get('plinth'), s.w, 0.45, s.d, 0, 0, 0, 0.02);
    kit.box(m.get('render'), s.w - 0.06, s.h - 0.65, s.d - 0.06, 0, 0.45, 0, 0.02);
    kit.box(m.get('coping'), s.w + 0.1, 0.12, s.d + 0.1, 0, s.h - 0.2, 0, 0.03);
    kit.cyl(m.get('iron'), 0.05, 0.08, 0.08, 0, s.h - 0.08, 0, 8);
    kit.cyl(m.get('lamp'), 0.14, 0.1, 0.26, 0, s.h, 0, 8);
    kit.cyl(m.get('iron'), 0, 0.2, 0.13, 0, s.h + 0.26, 0, 8);
  },
  'proc.glassLeaf': (kit, m, s) => {
    // The two leaves of a half-shut slider: one in the opening, the other slid behind it.
    for (const z of [-0.028, 0.028]) {
      for (const x of [-s.w / 2 + 0.03, s.w / 2 - 0.03]) kit.box(m.get('black'), 0.06, s.h, 0.035, x, 0, z);
      for (const y of [0, s.h - 0.06]) kit.box(m.get('black'), s.w - 0.12, 0.06, 0.035, 0, y, z);
      kit.box(m.get('glass'), s.w - 0.12, s.h - 0.12, 0.008, 0, 0.06, z);
      kit.box(m.get('chrome'), 0.025, 0.35, 0.025, s.w / 2 - 0.11, 0.95, z + Math.sign(z) * 0.03);
    }
  },
};
