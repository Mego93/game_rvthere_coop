import { PALETTE } from './terminalShell';
import { at, type Brush } from './terminalShapes';
import type { Surfaces } from './terminalSurfaces';
import * as THREE from 'three';

// Luggage and other small things, each a few coloured solids.

export const CASE_COLOURS = [0x2f5d8a, 0xa8432f, 0x2e6b55, 0xd9a23c, 0x3a3f46, 0x6b3a6e, 0x8a5a35, 0x2a7d7a, 0xc96a3a];

// A rounded box in the frame of a thing standing at x, y, z and turned `yaw`.
function part(pen: Brush, s: Surfaces, frame: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number, colour: number): void {
  const geometry = new THREE.BoxGeometry(w, h, d);
  pen.batch.add(pen.group, pen.zone, s.plain, geometry, { matrix: frame.clone().multiply(at(x, y, z)), colour });
  geometry.dispose();
}

export interface CaseSize {
  w: number;
  h: number;
  d: number;
}

export const CASE_SIZES: readonly CaseSize[] = [{ w: 0.44, h: 0.62, d: 0.24 }, { w: 0.62, h: 0.44, d: 0.22 }, { w: 0.36, h: 0.52, d: 0.2 }, { w: 0.7, h: 0.3, d: 0.34 }];

// A suitcase standing (or `lying` flat on its back) with a band, corners and a handle; `n` picks colour and size.
export function suitcase(pen: Brush, s: Surfaces, x: number, y: number, z: number, yaw: number, n: number, lying = false): void {
  const size = CASE_SIZES[n % CASE_SIZES.length]!;
  const colour = CASE_COLOURS[n % CASE_COLOURS.length]!;
  const trim = new THREE.Color(colour).multiplyScalar(0.62).getHex();
  const frame = at(x, y, z, yaw);
  if (lying) frame.multiply(new THREE.Matrix4().makeTranslation(0, size.d / 2, 0)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -size.h / 2, 0));
  const { w, h, d } = size;
  part(pen, s, frame, 0, h / 2, 0, w - 0.03, h, d - 0.02, colour);
  part(pen, s, frame, 0, h / 2, 0, w, h - 0.05, d - 0.06, colour);
  for (const side of [-0.27, 0.27]) part(pen, s, frame, w * side, h / 2, 0, 0.05, h + 0.012, d + 0.004, trim);
  part(pen, s, frame, 0, h + 0.045, 0, w * 0.34, 0.025, 0.04, 0x22262a);
  for (const side of [-1, 1]) part(pen, s, frame, side * w * 0.16, h + 0.022, 0, 0.025, 0.05, 0.03, 0x22262a);
  part(pen, s, frame, w * 0.18, h * 0.78, d / 2 - 0.004, 0.09, 0.06, 0.012, PALETTE.cream);
}

// A case that burst: its two halves flat with what was in it.
export function openCase(pen: Brush, s: Surfaces, x: number, y: number, z: number, yaw: number, n: number): void {
  const colour = CASE_COLOURS[n % CASE_COLOURS.length]!;
  const frame = at(x, y, z, yaw);
  for (const side of [-0.23, 0.23]) {
    part(pen, s, frame, 0, 0.02, side, 0.64, 0.04, 0.44, colour);
    for (const [dx, dz, w, d] of [[0, -0.21, 0.64, 0.025], [0, 0.21, 0.64, 0.025], [-0.31, 0, 0.025, 0.42], [0.31, 0, 0.025, 0.42]] as const) part(pen, s, frame, dx, 0.075, side + dz, w, 0.09, d, colour);
  }
  [[-0.14, -0.2, 0.2], [0.12, -0.26, 0.16], [0.6, 0.1, 0.26], [-0.55, 0.3, 0.2], [0.18, 0.52, 0.18], [0.02, 0.2, 0.3]].forEach(([dx, dz, w], i) => {
    const cloth = frame.clone().multiply(at(dx!, 0, dz!, n + i * 1.7));
    part(pen, s, cloth, 0, 0.05 + (i % 3) * 0.008, 0, w!, 0.03, w! * 0.7, [0xe9e6dc, 0x2b4a7a, 0xb85c3c, 0x2a7d7a, 0xd9b27c][(n + i) % 5]!);
  });
}

// Loose sheets blown about.
export function papers(pen: Brush, s: Surfaces, x: number, y: number, z: number, n: number, spread = 1.3): void {
  for (let i = 0; i < 9; i++) {
    const a = n * 1.9 + i * 2.4;
    const r = ((i * 0.37 + n * 0.21) % 1) * spread;
    const frame = at(x + Math.cos(a) * r, y + (i % 4) * 0.0015, z + Math.sin(a) * r, a * 2.3);
    part(pen, s, frame, 0, 0.004, 0, 0.21, 0.003, 0.3, i % 5 === 4 ? 0xe8c25a : 0xf1eee4);
    if (i % 2 === 0) part(pen, s, frame, 0, 0.0062, -0.05, 0.14, 0.001, 0.04, 0x44506a);
  }
}
