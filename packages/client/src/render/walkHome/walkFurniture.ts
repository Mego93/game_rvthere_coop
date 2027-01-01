import * as THREE from 'three';
import type { Surface } from '../terminal/terminalBatch';
import { at } from '../terminal/terminalShapes';
import { WALL, blob, noise } from './walkFacade';
import { brick, cutOut, face, floor, halo, label, pour, quad, rod, sheet, soft, turned, type Pen } from './walkShapes';

// What stands on the pavement, the metro's way out and the arcade with the old piano. Everything with any width stays behind the lane.

export const IRON = 0x262e36;
const IRON_GREEN = 0x2c4a40;

// Pours a loaded model into the batch at `where`: a surface for each of its pictures, its own colour where it has none.
export function pourThing(pen: Pen, root: THREE.Object3D, where: THREE.Matrix4, gain = 1.25, stain?: (name: string) => number | undefined): void {
  root.updateMatrixWorld(true);
  const world = new THREE.Matrix4();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = [mesh.material].flat()[0] as THREE.MeshStandardMaterial;
    const map = material.map;
    const surface: Surface = map ? { key: `map:${map.uuid}`, kind: 'baked', map, cutout: material.alphaTest > 0 || material.transparent } : pen.s.solid;
    world.multiplyMatrices(where, mesh.matrixWorld);
    pen.batch.add(pen.group, pen.zone, surface, mesh.geometry, { matrix: world, colour: stain?.(material.name) ?? material.color.getHex(), gain });
  });
}

// A soft shadow under what stands on the pavement.
export const shadow = (pen: Pen, x: number, z: number, w: number, d: number): void => halo(pen, x, 0.008, z, w * 1.5, d * 1.5, 0x000000, true);

export function bollard(pen: Pen, x: number, z: number): void {
  turned(pen, pen.s.solid, x, 0, z, [[0.085, 0], [0.085, 0.06], [0.05, 0.1], [0.04, 0.68], [0.062, 0.72], [0.062, 0.75], [0.035, 0.78], [0.06, 0.84], [0.035, 0.9], [0, 0.91]], IRON_GREEN, 10);
  shadow(pen, x, z, 0.22, 0.22);
}

// A six-sided lantern with its glass lit, from its base at y.
export function lantern(pen: Pen, x: number, y: number, z: number): void {
  turned(pen, pen.s.glow, x, y + 0.06, z, [[0.09, 0], [0.16, 0.34], [0, 0.34]], 0xffdc9a, 6);
  turned(pen, pen.s.solid, x, y, z, [[0.03, 0], [0.11, 0.04], [0.1, 0.07], [0, 0.07]], IRON_GREEN, 6);
  turned(pen, pen.s.solid, x, y + 0.39, z, [[0.19, 0], [0.19, 0.03], [0.08, 0.14], [0.035, 0.16], [0.045, 0.2], [0, 0.26]], IRON_GREEN, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    rod(pen, pen.s.solid, [x + Math.sin(a) * 0.092, y + 0.06, z + Math.cos(a) * 0.092], [x + Math.sin(a) * 0.162, y + 0.4, z + Math.cos(a) * 0.162], 0.008, IRON_GREEN, 3);
  }
  halo(pen, x, y + 0.23, z + 0.2, 1.7, 1.7, 0xffb155);
}

export function lampPost(pen: Pen, x: number, z: number, h = 3.3): void {
  turned(pen, pen.s.solid, x, 0, z, [[0.17, 0], [0.17, 0.08], [0.13, 0.12], [0.11, 0.42], [0.07, 0.5], [0.09, 0.56], [0.055, 0.62], [0.038, h - 0.35], [0.06, h - 0.3], [0.03, h - 0.24], [0.03, h], [0, h]], IRON_GREEN, 10);
  rod(pen, pen.s.solid, [x - 0.2, h - 0.35, z], [x + 0.2, h - 0.35, z], 0.016, IRON_GREEN);
  lantern(pen, x, h, z);
  shadow(pen, x, z, 0.45, 0.4);
  halo(pen, x, 0.012, z + 0.5, 2.6, 2, 0x6e4515, true);
}

// A plane tree in its iron grate: trunk, forking boughs, twigs and a thin crown of leaves.
export function tree(pen: Pen, x: number, z: number, seed: number): void {
  floor(pen, pen.s.solid, x - 0.5, x + 0.5, z - 0.4, z + 0.4, 0.006, 0x3a3f46);
  for (let i = -4; i <= 4; i++) brick(pen, x + i * 0.1 - 0.012, x + i * 0.1 + 0.012, 0.007, 0.012, z - 0.38, z + 0.38, 0x66707a);
  turned(pen, pen.s.solid, x, 0, z, [[0.17, 0], [0.11, 0.16], [0.095, 1.2], [0.075, 2.3], [0, 2.32]], 0x8d7b66, 9);
  let k = seed;
  const grow = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, depth: number): void => {
    const to = from.clone().addScaledVector(way, long);
    rod(pen, pen.s.solid, from.toArray() as [number, number, number], to.toArray() as [number, number, number], thick, 0x7d6b58, depth > 1 ? 6 : 3);
    if (depth === 0) {
      for (let i = 0; i < 13; i++) {
        k += 1;
        const c = to.clone().add(new THREE.Vector3((noise(k) - 0.5) * 0.7, (noise(k + 0.3) - 0.45) * 0.55, (noise(k + 0.7) - 0.5) * 0.45));
        const a = noise(k + 1.1) * Math.PI;
        const [dx, dy] = [Math.cos(a) * 0.085, Math.sin(a) * 0.085];
        const colour = [0x9aab52, 0x7f9a48, 0xb9a94e, 0x6c8a46][i % 4]!;
        const [p, q, r, s] = [[c.x - dx, c.y - dy, c.z], [c.x + dy * 0.6, c.y - dx * 0.6, c.z + 0.03], [c.x + dx, c.y + dy, c.z], [c.x - dy * 0.6, c.y + dx * 0.6, c.z - 0.03]] as const;
        quad(pen, pen.s.solid, p, q, r, s, colour, 1.15);
        quad(pen, pen.s.solid, s, r, q, p, colour, 1.15);
      }
      return;
    }
    for (let i = 0; i < 3; i++) {
      k += 1;
      const next = way.clone().add(new THREE.Vector3((i - 1) * 0.75 + (noise(k) - 0.5) * 0.4, (noise(k + 0.5) - 0.2) * 0.5, (noise(k + 0.9) - 0.5) * 0.7)).normalize();
      grow(to, next, long * 0.74, thick * 0.55, depth - 1);
    }
  };
  grow(new THREE.Vector3(x, 2.2, z), new THREE.Vector3(0, 1, 0), 0.75, 0.065, 2);
  grow(new THREE.Vector3(x, 1.95, z), new THREE.Vector3(-0.55, 0.75, 0.1).normalize(), 0.8, 0.045, 1);
  grow(new THREE.Vector3(x, 2.05, z), new THREE.Vector3(0.6, 0.72, -0.1).normalize(), 0.8, 0.045, 1);
}

export function bicycle(pen: Pen, x: number, z: number, colour: number): void {
  const wheel = (cx: number) => {
    const tyre = new THREE.TorusGeometry(0.31, 0.022, 5, 22);
    pour(pen, pen.s.solid, tyre, at(cx, 0.33, z), 0x22252c);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 6;
      rod(pen, pen.s.solid, [cx - Math.cos(a) * 0.29, 0.33 - Math.sin(a) * 0.29, z], [cx + Math.cos(a) * 0.29, 0.33 + Math.sin(a) * 0.29, z], 0.004, 0xb9c0c8, 3);
    }
  };
  wheel(x - 0.52);
  wheel(x + 0.52);
  const bar = (a: [number, number], b: [number, number], c = colour, r = 0.018) => rod(pen, pen.s.solid, [a[0] + x, a[1], z], [b[0] + x, b[1], z], r, c, 5);
  bar([-0.52, 0.33], [-0.1, 0.3]);
  bar([-0.52, 0.33], [-0.22, 0.72]);
  bar([-0.1, 0.3], [-0.24, 0.8]);
  bar([-0.1, 0.3], [0.36, 0.72]);
  bar([-0.22, 0.72], [0.34, 0.76]);
  bar([0.52, 0.33], [0.32, 0.92]);
  bar([0.32, 0.92], [0.22, 0.98], 0x22252c);
  soft(pen, pen.s.solid, x - 0.25, 0.83, z, 0.24, 0.06, 0.1, 0x6b4228, { radius: 0.025 });
  soft(pen, pen.s.solid, x + 0.58, 0.82, z, 0.3, 0.2, 0.26, 0xb98a4e, { radius: 0.05 });
  shadow(pen, x, z, 1.4, 0.25);
}

function chair(pen: Pen, x: number, z: number, y = 0, seat = 0xc99a5c): void {
  for (const [dx, dz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as const) rod(pen, pen.s.solid, [x + dx * 1.15, y, z + dz * 1.15], [x + dx, y + 0.46, z + dz], 0.016, IRON_GREEN, 5);
  soft(pen, pen.s.solid, x, y + 0.48, z, 0.4, 0.045, 0.4, seat, { radius: 0.02 });
  for (const dx of [-0.17, 0.17]) rod(pen, pen.s.solid, [x + dx, y + 0.48, z - 0.17], [x + dx * 0.9, y + 0.9, z - 0.2], 0.016, IRON_GREEN, 5);
  for (const h of [0.72, 0.86]) soft(pen, pen.s.solid, x, y + h, z - 0.19, 0.36, 0.07, 0.03, seat, { radius: 0.014 });
}

// A café's terrace before it opens: chairs stacked and two round tables.
export function terrace(pen: Pen, x: number, z: number): void {
  for (let i = 0; i < 3; i++) chair(pen, x + i * 0.015, z, i * 0.13);
  for (let i = 0; i < 2; i++) chair(pen, x + 0.55 + i * 0.015, z - 0.05, i * 0.13);
  for (const tx of [x + 1.35, x + 2.3]) {
    turned(pen, pen.s.solid, tx, 0, z, [[0.2, 0], [0.19, 0.025], [0.03, 0.05], [0.025, 0.7], [0, 0.7]], IRON, 12);
    turned(pen, pen.s.solid, tx, 0.7, z, [[0.02, 0], [0.31, 0.01], [0.32, 0.04], [0, 0.045]], 0xe8e2d4, 18);
    shadow(pen, tx, z, 0.6, 0.5);
  }
  chair(pen, x + 1.85, z - 0.25);
  shadow(pen, x + 0.3, z, 1.0, 0.45);
}

// A cast-iron poster column with its little dome.
export function column(pen: Pen, x: number, z: number): void {
  turned(pen, pen.s.solid, x, 0, z, [[0.46, 0], [0.46, 0.22], [0.4, 0.28], [0.38, 0.34]], IRON_GREEN, 16);
  turned(pen, pen.s.solid, x, 0.34, z, [[0.38, 0], [0.38, 2.15]], 0xd9ccae, 16);
  const bills = [0x9c4a52, 0x35607a, 0xd9a54a, 0x55764f, 0xc86f4a];
  for (let i = 0; i < 7; i++) {
    const a = -1.5 + i * 0.5;
    for (let row = 0; row < 2; row++) {
      const geometry = new THREE.CylinderGeometry(0.386, 0.386, 0.82, 4, 1, true, a, 0.42);
      pour(pen, pen.s.solid, geometry, at(x, 0.9 + row * 0.95, z), bills[(i + row * 2) % bills.length]!);
      const mark = new THREE.CylinderGeometry(0.39, 0.39, 0.1, 3, 1, true, a + 0.06, 0.3);
      pour(pen, pen.s.solid, mark, at(x, 1.15 + row * 0.95 - (i % 3) * 0.12, z), 0xf1e8d4);
    }
  }
  turned(pen, pen.s.solid, x, 2.49, z, [[0.38, 0], [0.5, 0.05], [0.5, 0.12], [0.42, 0.16], [0.4, 0.3], [0.3, 0.46], [0.14, 0.56], [0.05, 0.6], [0.07, 0.68], [0.02, 0.82], [0, 0.82]], IRON_GREEN, 16);
  shadow(pen, x, z, 0.9, 0.7);
}

export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
}

// The pale mount a photo lies in, and the thin frame round it; the photo itself is drawn over it.
export function mount(pen: Pen, box: Box, frame: number): void {
  const { x, y, z, w, h } = box;
  sheet(pen, pen.s.glow, 6, 6, (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z], (u, v) => new THREE.Color(0xcfc6cc).lerp(new THREE.Color(0xfbf3e2), Math.max(0, 1 - Math.hypot(u - 0.6, v - 0.65) * 1.3)).getHex());
  for (const [a, b, c, d] of [[-w / 2 - 0.07, -w / 2, -h / 2 - 0.07, h / 2 + 0.07], [w / 2, w / 2 + 0.07, -h / 2 - 0.07, h / 2 + 0.07], [-w / 2, w / 2, h / 2, h / 2 + 0.07], [-w / 2, w / 2, -h / 2 - 0.07, -h / 2]] as const) brick(pen, x + a, x + b, y + c, y + d, z - 0.03, z + 0.035, frame);
  halo(pen, x, y + h * 0.2, z - 0.015, w * 1.6, h * 1.6, 0x5a3a16);
}

// A poster frame on the pavement: two iron feet, a crest and a small lamp over it.
export function posterStand(pen: Pen, box: Box): void {
  const { x, y, z, w, h } = box;
  const top = y + h / 2;
  for (const side of [-1, 1]) {
    const px = x + side * (w / 2 + 0.11);
    turned(pen, pen.s.solid, px, 0, z - 0.03, [[0.09, 0], [0.05, 0.12], [0.038, top + 0.1], [0.06, top + 0.14], [0.03, top + 0.2], [0, top + 0.22]], IRON_GREEN, 8);
  }
  soft(pen, pen.s.solid, x, y, z - 0.07, w + 0.2, h + 0.2, 0.07, IRON_GREEN, { radius: 0.02 });
  soft(pen, pen.s.solid, x, top + 0.14, z - 0.04, w + 0.34, 0.09, 0.12, IRON_GREEN, { radius: 0.03 });
  const crest = new THREE.Shape();
  crest.moveTo(-w * 0.32, 0);
  crest.bezierCurveTo(-w * 0.18, 0.02, -w * 0.14, 0.2, 0, 0.22);
  crest.bezierCurveTo(w * 0.14, 0.2, w * 0.18, 0.02, w * 0.32, 0);
  cutOut(pen, pen.s.solid, crest, 0.05, at(x, top + 0.18, z - 0.04), IRON_GREEN);
  mount(pen, box, 0xb08d4f);
  shadow(pen, x, z, w + 0.4, 0.35);
}

// A glass shelter from x0, 3.6 m wide: the bench in its left part, the lit poster case in its right.
export function shelter(pen: Pen, x0: number, box: Box): void {
  const z = box.z;
  const x1 = x0 + 3.6;
  for (const px of [x0 + 0.05, x1 - 0.05]) {
    rod(pen, pen.s.solid, [px, 0, z - 0.05], [px, 2.72, z - 0.05], 0.045, IRON, 8);
    rod(pen, pen.s.solid, [px, 2.45, z - 0.05], [px, 2.74, z + 0.6], 0.025, IRON, 6);
  }
  sheet(pen, pen.s.solid, 8, 4, (u, v) => [x0 - 0.2 + u * 4, 2.72 + Math.sin(v * Math.PI) * 0.16, z - 0.35 + v * 1.1], () => 0x6f8494, 1.1);
  for (const dz of [-0.35, 0.75]) rod(pen, pen.s.solid, [x0 - 0.2, 2.72, z + dz], [x1 + 0.2, 2.72, z + dz], 0.04, IRON, 6);
  face(pen, pen.s.glass, x0 + 0.1, box.x - box.w / 2 - 0.14, 0.3, 2.5, z - 0.05, 0xbfd6ee, undefined, 2);
  quad(pen, pen.s.soft, [x0 + 0.3, 0.35, z - 0.03], [x0 + 0.7, 0.35, z - 0.03], [x0 + 1.7, 2.45, z - 0.03], [x0 + 1.2, 2.45, z - 0.03], 0x141c2e);
  for (const y of [0.32, 2.48]) rod(pen, pen.s.solid, [x0 + 0.05, y, z - 0.05], [box.x - box.w / 2 - 0.1, y, z - 0.05], 0.02, IRON, 5);
  soft(pen, pen.s.solid, box.x, box.y, z - 0.08, box.w + 0.22, box.h + 0.22, 0.1, IRON, { radius: 0.03 });
  for (const px of [box.x - box.w * 0.35, box.x + box.w * 0.35]) rod(pen, pen.s.solid, [px, 0, z - 0.08], [px, box.y - box.h / 2, z - 0.08], 0.035, IRON, 6);
  mount(pen, box, 0x8b96a0);
  for (const px of [x0 + 0.55, x0 + 1.45]) rod(pen, pen.s.solid, [px, 0, z + 0.2], [px, 0.45, z + 0.2], 0.03, IRON);
  soft(pen, pen.s.solid, x0 + 1.0, 0.48, z + 0.2, 1.3, 0.06, 0.34, 0x8a5a36, { radius: 0.02 });
  // A small timetable of lines on the left, lit.
  brick(pen, x0 + 0.2, x0 + 0.66, 1.2, 1.95, z - 0.06, z - 0.02, 0xf2ead8, pen.s.glow);
  for (let i = 0; i < 6; i++) brick(pen, x0 + 0.26, x0 + 0.5 + (i % 3) * 0.04, 1.8 - i * 0.1, 1.825 - i * 0.1, z - 0.02, z - 0.017, i === 0 ? 0x8a4bb0 : 0x6b6f80, pen.s.glow);
  shadow(pen, x0 + 1.8, z + 0.15, 3.6, 0.9);
  halo(pen, box.x, 0.012, z + 0.6, 2.4, 1.6, 0x5c4422, true);
}

export function planter(pen: Pen, x: number, z: number, w: number, seed: number): void {
  soft(pen, pen.s.solid, x, 0.2, z, w, 0.4, 0.36, 0x3d5a52, { radius: 0.05 });
  soft(pen, pen.s.solid, x, 0.41, z, w + 0.06, 0.06, 0.42, 0x4f7066, { radius: 0.02 });
  for (let i = 0; i < w * 26; i++) blob(pen, x + (noise(seed + i) - 0.5) * (w - 0.15), 0.46 + noise(seed + i + 0.4) * 0.22, z + (noise(seed + i + 0.8) - 0.5) * 0.24, 0.09, 0.075, 0.08, i % 9 === 0 ? 0xd9607a : i % 2 ? 0x4f7a44 : 0x6c9250);
  shadow(pen, x, z, w, 0.4);
}

// Fallen leaves on the ground.
export function leaves(pen: Pen, x0: number, x1: number, z0: number, z1: number, y: number, count: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const [x, z] = [x0 + noise(seed + i) * (x1 - x0), z0 + noise(seed + i + 0.5) * (z1 - z0)];
    const a = noise(seed + i + 0.9) * 6;
    const [dx, dz] = [Math.cos(a) * 0.07, Math.sin(a) * 0.07];
    quad(pen, pen.s.solid, [x - dx, y, z - dz], [x - dz * 0.6, y, z + dx * 0.6], [x + dx, y, z + dz], [x + dz * 0.6, y, z - dx * 0.6], [0xc99a3e, 0xa9713a, 0x9a8c46][i % 3]!);
  }
}

// The way up from the metro between x0 and x1: stone kerb, the steps going down to the left, iron rails and two globes over the sign.
export function metroExit(pen: Pen, x0: number, x1: number): void {
  const [back, front] = [-2.3, -0.75];
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const a = x0 + ((x1 - x0) * i) / steps;
    const b = x0 + ((x1 - x0) * (i + 1)) / steps;
    const deep = 1 - i / steps;
    const tone = new THREE.Color(0xffc377).multiplyScalar(0.28 + 0.6 * (i / steps)).getHex();
    floor(pen, pen.s.glow, a, b, back, front, 0.01, tone);
    brick(pen, b - 0.035, b, 0.008, 0.022, back, front, 0xf3dfb8, pen.s.glow);
    face(pen, pen.s.glow, a, b, 0.02, 0.1 + deep * 0.5, back + 0.03, new THREE.Color(0x6b4a3c).lerp(new THREE.Color(0xffc984), deep * 0.8).getHex(), 1, 2);
  }
  // The tiled wall of the stair behind.
  for (let x = x0; x < x1 - 0.01; x += 0.3) {
    for (let y = 0.12; y < 0.6; y += 0.16) brick(pen, x + 0.008, x + 0.292, y, y + 0.145, back - 0.04, back + 0.01 + (y < 0.4 ? 0.03 : 0), 0xdfe6da);
  }
  for (const z of [back - 0.08, front + 0.06]) soft(pen, pen.s.stone, (x0 + x1) / 2, 0.06, z, x1 - x0 + 0.24, 0.12, 0.14, 0xc5b8a2, { radius: 0.03 });
  soft(pen, pen.s.stone, x0 - 0.06, 0.06, (back + front) / 2, 0.14, 0.12, front - back, 0xc5b8a2, { radius: 0.03 });
  // The flight seen from the side on the tiles, and its handrail going down.
  for (let i = 0; i < steps; i++) {
    const a = x0 + ((x1 - x0) * i) / steps;
    const h = 0.05 + (i / steps) * 0.52;
    brick(pen, a, a + (x1 - x0) / steps, 0.02, h, back + 0.05, back + 0.09 + i * 0.001, 0x8c7260);
    brick(pen, a, a + (x1 - x0) / steps, h, h + 0.035, back + 0.05, back + 0.12, 0xffe0ae, pen.s.glow);
  }
  rod(pen, pen.s.solid, [x0 + 0.1, 0.42, back + 0.16], [x1 - 0.1, 0.95, back + 0.16], 0.025, 0xc7a45c);
  // Plain thin bars in front, so that the lit stair shows between them.
  for (let x = x0 + 0.24; x < x1 - 0.1; x += 0.24) rod(pen, pen.s.solid, [x, 0.1, front + 0.06], [x, 0.82, front + 0.06], 0.012, IRON_GREEN, 5);
  rod(pen, pen.s.solid, [x0, 0.22, front + 0.06], [x1, 0.22, front + 0.06], 0.018, IRON_GREEN, 5);
  label(pen, 'rail', x0, x1, 0.55, 1.2, back - 0.08, { repeat: 0.82 });
  rod(pen, pen.s.solid, [x0, 0.82, front + 0.06], [x1, 0.82, front + 0.06], 0.03, IRON_GREEN);
  rod(pen, pen.s.solid, [x0, 1.22, back - 0.08], [x1, 1.22, back - 0.08], 0.03, IRON_GREEN);
  for (const x of [x0, x1]) turned(pen, pen.s.solid, x, 0, front + 0.06, [[0.08, 0], [0.045, 0.1], [0.045, 0.84], [0.07, 0.88], [0, 0.96]], IRON_GREEN, 8);
  // The two masts with their globes, and the name between them.
  const z = back - 0.12;
  for (const [x, way] of [[x0 + 0.5, 1], [x0 + 2.9, -1]] as const) {
    const curve: [number, number][] = [[0, 0], [0, 1.6], [0.02, 2.5], [0.1, 2.95], [0.26, 3.2], [0.42, 3.18]];
    for (let i = 1; i < curve.length; i++) rod(pen, pen.s.solid, [x + way * curve[i - 1]![0], curve[i - 1]![1], z], [x + way * curve[i]![0], curve[i]![1], z], 0.05 - i * 0.004, IRON_GREEN, 8);
    turned(pen, pen.s.glow, x + way * 0.42, 2.86, z, [[0, 0], [0.11, 0.05], [0.15, 0.15], [0.12, 0.27], [0.05, 0.31]], 0xffcf80, 12);
    turned(pen, pen.s.solid, x + way * 0.42, 3.16, z, [[0.09, 0], [0.05, 0.05], [0, 0.07]], IRON_GREEN, 8);
    halo(pen, x + way * 0.42, 3.0, z + 0.3, 1.6, 1.6, 0xffac48);
  }
  soft(pen, pen.s.solid, x0 + 1.7, 2.5, z, 2.36, 0.56, 0.08, 0x1f4a3c, { radius: 0.03 });
  for (const y of [2.19, 2.81]) rod(pen, pen.s.solid, [x0 + 0.52, y, z], [x0 + 2.88, y, z], 0.022, 0xc7a45c);
  label(pen, 'fourteen', x0 + 0.62, x0 + 1.08, 2.27, 2.73, z + 0.05, { gain: 1.3 });
  label(pen, 'metro', x0 + 1.18, x0 + 2.78, 2.25, 2.77, z + 0.05, { gain: 1.3 });
  // The warm air from below.
  halo(pen, (x0 + x1) / 2 - 0.6, 0.55, front - 0.3, 4.2, 2.2, 0x9a5a1c);
  halo(pen, (x0 + x1) / 2, 0.02, front + 0.7, 4.5, 2.2, 0x6e4515, true);
}

// The old upright piano and its stool, from the model or else built plainly.
export function piano(pen: Pen, model: THREE.Object3D | null, x: number, z: number): void {
  // The file's wood is white: it is stained walnut, its keys and brass left as they are.
  if (model) pourThing(pen, model, at(x, 0, z), 1.45, (name) => (name.startsWith('Main_Body') ? 0x8a5636 : name === 'Bench' ? 0x9a4a3c : undefined));
  else {
    soft(pen, pen.s.solid, x - 0.05, 0.68, z, 0.55, 1.36, 1.86, 0x6a3f28, { radius: 0.05 });
    soft(pen, pen.s.solid, x - 0.45, 0.74, z, 0.3, 0.1, 1.7, 0x4a2b1c, { radius: 0.03 });
    brick(pen, x - 0.58, x - 0.34, 0.79, 0.81, z - 0.78, z + 0.78, 0xf1ead9);
    soft(pen, pen.s.solid, x - 1.13, 0.5, z, 0.44, 0.08, 0.8, 0x8a2f34, { radius: 0.03 });
    for (const dz of [-0.33, 0.33]) rod(pen, pen.s.solid, [x - 1.13, 0, z + dz], [x - 1.13, 0.47, z + dz], 0.035, 0x4a2b1c);
  }
  shadow(pen, x - 0.1, z, 0.75, 1.7);
  shadow(pen, x - 1.13, z, 0.45, 0.6);
}

// A stone arcade of one bay from x0 to x1, standing out from the house, with a lantern hung in it and a terrace rail above.
export function arcade(pen: Pen, x0: number, x1: number, stone: number): void {
  const z = -0.85;
  const [a, b] = [x0 + 0.42, x1 - 0.42];
  const cx = (a + b) / 2;
  const spring = 2.75;
  const rise = 0.95;
  const top = 4.1;
  for (const x of [x0 + 0.24, x1 - 0.24]) {
    soft(pen, pen.s.stone, x, 0.16, z, 0.38, 0.32, 0.38, stone, { radius: 0.03 });
    turned(pen, pen.s.stone, x, 0.32, z, [[0.17, 0], [0.19, 0.06], [0.14, 0.12], [0.135, 0.9], [0.12, spring - 0.56], [0.15, spring - 0.5], [0.13, spring - 0.46], [0.2, spring - 0.34], [0, spring - 0.34]], stone, 16);
    soft(pen, pen.s.stone, x, spring + 0.04, z, 0.42, 0.12, 0.42, stone, { radius: 0.025 });
    shadow(pen, x, z, 0.45, 0.45);
  }
  const n = 22;
  const archY = (x: number) => spring + rise * Math.sqrt(Math.max(0, 1 - ((x - cx) / ((b - a) / 2)) ** 2));
  face(pen, pen.s.stone, x0, a, spring + 0.1, top, z + 0.12, stone);
  face(pen, pen.s.stone, b, x1, spring + 0.1, top, z + 0.12, stone);
  for (let i = 0; i < n; i++) {
    const p = a + ((b - a) * i) / n;
    const q = a + ((b - a) * (i + 1)) / n;
    const [py, qy] = [archY(p), archY(q)];
    quad(pen, pen.s.stone, [p, py, z + 0.12], [q, qy, z + 0.12], [q, top, z + 0.12], [p, top, z + 0.12], stone);
    quad(pen, pen.s.stone, [p, py, z - 0.14], [q, qy, z - 0.14], [q, qy, z + 0.12], [p, py, z + 0.12], stone, 0.85);
    quad(pen, pen.s.stone, [p, py, z + 0.16], [q, qy, z + 0.16], [q, qy + 0.2, z + 0.16], [p, py + 0.2, z + 0.16], stone, i % 2 ? 0.92 : 1.12);
  }
  soft(pen, pen.s.stone, cx, spring + rise + 0.1, z + 0.18, 0.26, 0.36, 0.1, stone, { radius: 0.05 });
  soft(pen, pen.s.stone, cx, top + 0.08, z - 0.05, x1 - x0 + 0.16, 0.18, 0.56, stone, { radius: 0.05 });
  // The vault seen from below, and the terrace's rail.
  quad(pen, pen.s.stone, [x0, top - 0.02, WALL], [x1, top - 0.02, WALL], [x1, top - 0.02, z], [x0, top - 0.02, z], stone, 0.8);
  label(pen, 'rail', x0 + 0.1, x1 - 0.1, top + 0.17, top + 0.85, z + 0.1, { repeat: 0.58 });
  rod(pen, pen.s.solid, [x0 + 0.1, top + 0.87, z + 0.1], [x1 - 0.1, top + 0.87, z + 0.1], 0.03, IRON);
  planter(pen, x0 + 0.9, WALL + 0.5, 0.9, 3);
  rod(pen, pen.s.solid, [cx, spring + rise, z - 0.4], [cx, 3.33, z - 0.4], 0.008, IRON, 4);
  lantern(pen, cx, 2.9, z - 0.4);
  halo(pen, cx, 2.0, WALL + 0.06, 5.2, 4.2, 0x7a4a18);
  halo(pen, cx, 0.02, -1.5, 5, 3, 0x6e4515, true);
}
