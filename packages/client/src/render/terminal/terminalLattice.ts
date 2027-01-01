import * as THREE from 'three';
import type { Surface } from './terminalBatch';
import { at, type Brush } from './terminalShapes';

// The white diamonds over a wall of glass: one row, as high as the glass, with triangles between them above and below.

export const LATTICE_CELL = 3.2;
export const LATTICE_BAR = 0.28;
export const LATTICE_DEPTH = 0.28;
const BEVEL = 0.07;

// An upright rectangle of a wall by its middle, facing (sin yaw, cos yaw).
export interface LatticeRect {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  yaw: number;
}

// An opening left clear: metres along the wall from the rectangle's middle, and heights in the world.
export interface LatticeHole {
  u0: number;
  u1: number;
  y0: number;
  y1: number;
}

// A bar's centre line, in the same coordinates.
export interface LatticeBar {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

// The parts of a line outside a box.
function outside(bar: LatticeBar, box: LatticeHole): LatticeBar[] {
  const du = bar.u1 - bar.u0;
  const dv = bar.v1 - bar.v0;
  let enter = 0;
  let leave = 1;
  for (const [p, q] of [[-du, bar.u0 - box.u0], [du, box.u1 - bar.u0], [-dv, bar.v0 - box.y0], [dv, box.y1 - bar.v0]] as const) {
    if (p === 0) {
      if (q <= 0) return [bar];
      continue;
    }
    const t = q / p;
    if (p < 0) enter = Math.max(enter, t);
    else leave = Math.min(leave, t);
  }
  if (enter >= leave) return [bar];
  const part = (a: number, b: number): LatticeBar => ({ u0: bar.u0 + du * a, v0: bar.v0 + dv * a, u1: bar.u0 + du * b, v1: bar.v0 + dv * b });
  return [...(enter > 0.01 ? [part(0, enter)] : []), ...(leave < 0.99 ? [part(leave, 1)] : [])];
}

export function latticeBars(rect: LatticeRect, holes: readonly LatticeHole[]): LatticeBar[] {
  const half = LATTICE_BAR / 2;
  const left = -rect.w / 2 + half;
  const right = rect.w / 2 - half;
  const low = rect.y - rect.h / 2 + half;
  const high = rect.y + rect.h / 2 - half;
  const mid = (low + high) / 2;
  const line = (u0: number, v0: number, u1: number, v1: number): LatticeBar => ({ u0, v0, u1, v1 });
  const bars = [line(left, low, right, low), line(left, high, right, high), line(left, low, left, high), line(right, low, right, high)];
  const n = Math.max(1, Math.round(rect.w / LATTICE_CELL));
  const cell = rect.w / n;
  const clamp = (u: number) => Math.min(right, Math.max(left, u));
  for (let i = 0; i < n; i++) {
    const a = -rect.w / 2 + i * cell;
    const c = a + cell / 2;
    const b = a + cell;
    for (const [u, v] of [[a, low], [b, low], [a, high], [b, high]] as const) bars.push(line(clamp(c), v, clamp(u), mid));
  }
  const grown = holes.map((h) => ({ u0: h.u0 - LATTICE_BAR, u1: h.u1 + LATTICE_BAR, y0: h.y0 - LATTICE_BAR, y1: h.y1 + LATTICE_BAR }));
  // A frame round each hole, for the bars to end on.
  for (const h of holes) {
    const u0 = clamp(h.u0 - half);
    const u1 = clamp(h.u1 + half);
    const top = h.y1 + half;
    if (top <= low || top >= high) continue;
    const foot = Math.max(low, h.y0 - half);
    bars.push(line(u0, top, u1, top), line(u0, foot, u0, top), line(u1, foot, u1, top));
  }
  return bars.flatMap((bar) => holes.reduce<LatticeBar[]>((parts, h, i) => {
    // A hole's own frame is half a bar from it, inside the grown box of every other bar.
    const g = grown[i]!;
    const framed = (bar.v0 === bar.v1 && Math.abs(bar.v0 - h.y1 - half) < 1e-6) || (bar.u0 === bar.u1 && (Math.abs(bar.u0 - h.u0 + half) < 1e-6 || Math.abs(bar.u0 - h.u1 - half) < 1e-6));
    const keep = framed ? { u0: h.u0 - half + 1e-6, u1: h.u1 + half - 1e-6, y0: h.y0 - half + 1e-6, y1: h.y1 + half - 1e-6 } : { u0: g.u0 + half, u1: g.u1 - half, y0: g.y0 + half, y1: g.y1 - half };
    return parts.flatMap((p) => outside(p, keep));
  }, [bar]));
}

// One bar: an eight-sided prism along x, its front and back edges bevelled, a shade to each side so that it reads under flat light.
function barGeometry(length: number, depth: number, outer: number): THREE.BufferGeometry {
  const t = LATTICE_BAR / 2;
  const d = depth / 2;
  const b = BEVEL;
  const ring: readonly (readonly [number, number])[] = [[-t + b, d], [t - b, d], [t, d - b], [t, -d + b], [t - b, -d], [-t + b, -d], [-t, -d + b], [-t, d - b]];
  const shade = [1, 0.9, 0.78, 0.9, 1, 0.86, 0.7, 0.86];
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [y0, z0] = ring[i]!;
    const [y1, z1] = ring[(i + 1) % ring.length]!;
    const first = positions.length / 3;
    positions.push(-length / 2, y0, z0, length / 2, y0, z0, length / 2, y1, z1, -length / 2, y1, z1);
    // The faces toward the back of the rectangle are seen from outside, where no lamp helps them.
    const k = shade[i]! * ((z0 + z1) / 2 < -0.01 ? outer : 1);
    for (let v = 0; v < 4; v++) colours.push(k, k, k);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function lattice(brush: Brush, surface: Surface, rect: LatticeRect, holes: readonly LatticeHole[], depth: number, options: { colour?: number; outer?: number } = {}): void {
  const wall = at(rect.x, 0, rect.z, rect.yaw);
  const turn = new THREE.Matrix4();
  const half = LATTICE_BAR / 2;
  for (const bar of latticeBars(rect, holes)) {
    const du = bar.u1 - bar.u0;
    const dv = bar.v1 - bar.v0;
    const long = Math.hypot(du, dv);
    const slant = Math.abs(du) > 1e-6 && Math.abs(dv) > 1e-6;
    // A slanted bar's square end pokes past the rail it meets unless it stops short of it.
    const length = long - (slant ? LATTICE_BAR : 0) + (slant ? 0 : LATTICE_BAR);
    if (length <= 0.02) continue;
    const geometry = barGeometry(length, depth, options.outer ?? 1);
    const matrix = wall.clone().multiply(turn.makeTranslation((bar.u0 + bar.u1) / 2, Math.min(rect.y + rect.h / 2 - half, Math.max(rect.y - rect.h / 2 + half, (bar.v0 + bar.v1) / 2)), 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(dv, du)));
    brush.batch.add(brush.group, brush.zone, surface, geometry, { matrix, colour: options.colour });
    geometry.dispose();
  }
}
