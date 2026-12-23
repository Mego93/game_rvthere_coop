// Test helpers: steps and holes in a course's ground, measured on the boxes themselves.
import type { GroundBox } from './course';
import { add, rotate, vec3 } from './math';
import { surfaceYAt } from './surfaceHeight';
import type { BuiltCourse } from './course';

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
