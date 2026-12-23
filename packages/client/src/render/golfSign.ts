import * as THREE from 'three';
import type { Kit } from './golfKit';

// The name on the front wall in our own square, rounded letters: strokes on a unit square, `true` closing the loop.
type Stroke = readonly [readonly (readonly [number, number])[], boolean?];
const GLYPHS: Record<string, readonly [number, readonly Stroke[]]> = {
  P: [0.9, [[[[0, 0], [0, 1], [1, 1], [1, 0.45], [0, 0.45]]]]],
  R: [0.9, [[[[0, 0], [0, 1], [1, 1], [1, 0.45], [0, 0.45]]], [[[0.45, 0.45], [1, 0]]]]],
  I: [0.22, [[[[0.5, 0], [0.5, 1]]]]],
  M: [1.15, [[[[0, 0], [0, 1], [1, 1], [1, 0]]], [[[0.5, 1], [0.5, 0.35]]]]],
  E: [0.85, [[[[1, 1], [0, 1], [0, 0], [1, 0]]], [[[0, 0.5], [0.78, 0.5]]]]],
  G: [0.95, [[[[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.45], [0.52, 0.45]]]]],
  O: [0.95, [[[[0, 0], [0, 1], [1, 1], [1, 0]], true]]],
  L: [0.8, [[[[0, 1], [0, 0], [1, 0]]]]],
  F: [0.85, [[[[1, 1], [0, 1], [0, 0]]], [[[0, 0.52], [0.8, 0.52]]]]],
};

export const SIGN = { y: 3.85, height: 1.1, stroke: 0.2, gap: 0.3, space: 0.7, corner: 0.24, depth: 0.12 } as const;
export const SIGN_WORDS = [['PRIME', 0xdcf2ff, 0x6f93b8, 0x5aa8ff], ['GOLF', 0xff3a2c, 0x7a1d18, 0xff2a1c]] as const;

export interface Letter {
  letter: string;
  x: number;
  width: number;
  face: number;
  side: number;
  halo: number;
}

// The letters from left to right, centred on the door.
export function signLetters(): Letter[] {
  const letters: Letter[] = [];
  let x = 0;
  SIGN_WORDS.forEach(([word, face, side, halo], index) => {
    if (index > 0) x += SIGN.space - SIGN.gap;
    for (const letter of word) {
      const width = GLYPHS[letter]![0];
      letters.push({ letter, x, width, face, side, halo });
      x += width + SIGN.gap;
    }
  });
  const half = (x - SIGN.gap) / 2;
  return letters.map((l) => ({ ...l, x: l.x - half }));
}

// A stroke's points with its corners rounded off.
function rounded(points: readonly THREE.Vector2[], closed: boolean): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  const count = points.length;
  points.forEach((p, i) => {
    if (!closed && (i === 0 || i === count - 1)) return void out.push(p);
    const before = points[(i + count - 1) % count]!;
    const after = points[(i + 1) % count]!;
    const toward = (q: THREE.Vector2) => p.clone().lerp(q, Math.min(0.5, SIGN.corner / p.distanceTo(q)));
    out.push(...new THREE.QuadraticBezierCurve(toward(before), p, toward(after)).getPoints(4));
  });
  if (closed) out.push(out[0]!);
  return out;
}

// Each letter stands off a wall facing +z at `wallZ`: a coloured side in `kit` and a lit face in `glow`.
export function drawSign(kit: Kit, glow: Kit, wallZ: number): void {
  const { y, height, stroke, depth } = SIGN;
  for (const { letter, x, width, face, side } of signLetters()) {
    for (const [points, closed = false] of GLYPHS[letter]![1]) {
      const path = rounded(points.map(([u, v]) => new THREE.Vector2(x + stroke / 2 + u * Math.max(0, width - stroke), y + stroke / 2 + v * (height - stroke))), closed);
      for (const [target, colour, z, thick, grow] of [[kit, side, wallZ + depth / 2, depth, 0], [glow, face, wallZ + depth + 0.015, 0.03, -0.03]] as const) {
        const radius = (stroke + grow) / 2;
        path.forEach((p, i) => {
          const cap = new THREE.CylinderGeometry(radius, radius, thick, 8);
          cap.rotateX(Math.PI / 2);
          cap.translate(p.x, p.y, z);
          target.add(cap, colour);
          const next = path[i + 1];
          if (!next) return;
          const bar = new THREE.BoxGeometry(p.distanceTo(next), radius * 2, thick);
          bar.rotateZ(Math.atan2(next.y - p.y, next.x - p.x));
          bar.translate((p.x + next.x) / 2, (p.y + next.y) / 2, z);
          target.add(bar, colour);
        });
      }
    }
  }
}
