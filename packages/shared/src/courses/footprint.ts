import type { Box } from '../course';
import { rotate, vec3, yawOf } from '../math';

// For tests: a footprint on the ground, its centre, half width, half length and heading.
export interface Foot {
  id: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
  yaw: number;
}

const corners = (f: Foot): [number, number][] =>
  ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
    const at = rotate({ x: 0, y: Math.sin(f.yaw / 2), z: 0, w: Math.cos(f.yaw / 2) }, vec3(a * f.hx, 0, b * f.hz));
    return [f.x + at.x, f.z + at.z];
  });

// Separating axes over both footprints' sides.
export function overlap(a: Foot, b: Foot, slack = 0.01): boolean {
  return [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2].every((angle) => {
    const [ux, uz] = [Math.cos(angle), -Math.sin(angle)];
    const span = (f: Foot) => corners(f).map(([x, z]) => x * ux + z * uz);
    const [p, q] = [span(a), span(b)];
    return Math.min(Math.max(...p), Math.max(...q)) - Math.max(Math.min(...p), Math.min(...q)) > slack;
  });
}

export const footOfBox = (id: string, box: Box): Foot => ({ id, x: box.center.x, z: box.center.z, hx: box.halfExtents.x, hz: box.halfExtents.z, yaw: yawOf(box.rot) });
export const footOfRect = (r: { id: string; x0: number; x1: number; z0: number; z1: number }): Foot => ({ id: r.id, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, hx: (r.x1 - r.x0) / 2, hz: (r.z1 - r.z0) / 2, yaw: 0 });
