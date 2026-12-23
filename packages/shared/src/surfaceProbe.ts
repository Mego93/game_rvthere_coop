// Test helpers: steps and holes in a course's ground, measured on the boxes themselves.
import type { Box, BuiltCourse, GroundBox } from './course';
import { add, rotate, vec3 } from './math';
import { surfaceYAt } from './surfaceHeight';


// m, how far to each side of a box edge the two heights are read.
const NUDGE = 0.001;

export interface Jump {
  step: number;
  x: number;
  z: number;
}

// The surface is the top of the highest box, so it can only step at a box's top edge: every edge is walked and both sides compared.
// `wanted` says where a step counts. Returns the largest.
export function largestStep(course: BuiltCourse, boxes: readonly GroundBox[], wanted: (x: number, z: number) => boolean, spacing = 0.25): Jump {
  let worst: Jump = { step: 0, x: 0, z: 0 };
  for (const box of boxes) {
    const { x: hx, y: hy, z: hz } = box.halfExtents;
    const corner = (sx: number, sz: number) => add(box.center, rotate(box.rot, vec3(sx * hx, hy, sz * hz)));
    const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let e = 0; e < 4; e++) {
      const a = corners[e]!;
      const b = corners[(e + 1) % 4]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const nx = -(b.z - a.z) / length;
      const nz = (b.x - a.x) / length;
      for (let at = 0.01; at < length; at += spacing) {
        const x = a.x + ((b.x - a.x) * at) / length;
        const z = a.z + ((b.z - a.z) * at) / length;
        if (!wanted(x, z)) continue;
        const one = surfaceYAt(course, x + nx * NUDGE, z + nz * NUDGE);
        const two = surfaceYAt(course, x - nx * NUDGE, z - nz * NUDGE);
        if (one === null || two === null) continue;
        // The slope itself over the two nudges is under a millimetre.
        const step = Math.abs(one - two);
        if (step > worst.step) worst = { step, x, z };
      }
    }
  }
  return worst;
}

// The heights a box covers on the vertical line through (x, z), or null when the line misses it.
export function columnAt(box: Box, x: number, z: number): [low: number, high: number] | null {
  const inverse = { x: -box.rot.x, y: -box.rot.y, z: -box.rot.z, w: box.rot.w };
  const origin = rotate(inverse, vec3(x - box.center.x, -box.center.y, z - box.center.z));
  const up = rotate(inverse, vec3(0, 1, 0));
  let low = -Infinity;
  let high = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const half = box.halfExtents[axis];
    if (Math.abs(up[axis]) < 1e-12) {
      if (Math.abs(origin[axis]) > half) return null;
      continue;
    }
    const a = (-half - origin[axis]) / up[axis];
    const b = (half - origin[axis]) / up[axis];
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
  }
  return high >= low ? [low, high] : null;
}
