import * as THREE from 'three';
import { WINDOW_COLUMNS, WINDOW_ROWS } from './quarterMaterials';
import type { QuarterKit, QuarterMaterial, Uv } from './quarterKit';

// One upright face of a building: u runs left to right as seen from outside, y is the world's height, d stands out of the face.
export class Face {
  constructor(
    readonly kit: QuarterKit,
    private readonly x: number,
    private readonly z: number,
    readonly along: readonly [number, number],
    readonly out: readonly [number, number],
  ) {}

  at(u: number, y: number, d = 0): THREE.Vector3 {
    return new THREE.Vector3(this.x + this.along[0] * u + this.out[0] * d, y, this.z + this.along[1] * u + this.out[1] * d);
  }

  // Turns a shape whose front is +z to face out of the wall.
  matrix(u: number, y: number, d = 0): THREE.Matrix4 {
    return new THREE.Matrix4().makeRotationY(Math.atan2(this.out[0], this.out[1])).setPosition(this.at(u, y, d));
  }

  panel(material: QuarterMaterial, u0: number, u1: number, y0: number, y1: number, d: number, tint: number | THREE.Color, uvs?: readonly Uv[]): void {
    this.kit.polygon(material, [this.at(u0, y0, d), this.at(u1, y0, d), this.at(u1, y1, d), this.at(u0, y1, d)], tint, uvs);
  }

  // A shape standing out of the face from d0 to d1, with no back.
  slab(material: QuarterMaterial, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, tint: number | THREE.Color): void {
    const k = this.kit;
    this.panel(material, u0, u1, y0, y1, d1, tint);
    k.polygon(material, [this.at(u0, y1, d1), this.at(u1, y1, d1), this.at(u1, y1, d0), this.at(u0, y1, d0)], tint);
    k.polygon(material, [this.at(u0, y0, d0), this.at(u1, y0, d0), this.at(u1, y0, d1), this.at(u0, y0, d1)], tint);
    k.polygon(material, [this.at(u0, y0, d0), this.at(u0, y0, d1), this.at(u0, y1, d1), this.at(u0, y1, d0)], tint);
    k.polygon(material, [this.at(u1, y0, d1), this.at(u1, y0, d0), this.at(u1, y1, d0), this.at(u1, y1, d1)], tint);
  }

  // A flat convex shape on the face, its points anticlockwise as seen from outside.
  shape(material: QuarterMaterial, points: readonly Point[], d: number, tint: number | THREE.Color, uvs?: readonly Uv[]): void {
    this.kit.polygon(material, points.map(([u, y]) => this.at(u, y, d)), tint, uvs);
  }
}

export type Point = readonly [u: number, y: number];

export type ArchStyle = 'flat' | 'round' | 'horseshoe' | 'pointed';

// The head of an opening `w` wide from its springing line at `y`, from the right foot over to the left.
export function archPoints(u: number, y: number, w: number, style: ArchStyle, steps = 10): Point[] {
  const half = w / 2;
  if (style === 'flat') return [[u + half, y], [u - half, y]];
  if (style === 'pointed') {
    const rise = half * 1.25;
    const points: Point[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const side = t < 0.5 ? 1 : -1;
      const s = t < 0.5 ? t * 2 : (1 - t) * 2;
      points.push([u + side * half * Math.cos((s * Math.PI) / 2), y + rise * Math.sin((s * Math.PI) / 2) ** 1.15]);
    }
    return points;
  }
  // A horseshoe turns in again below its middle.
  const extra = style === 'horseshoe' ? 0.5 : 0;
  const radius = half / Math.cos(extra);
  const middle = y + radius * Math.sin(extra);
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const a = -extra + ((Math.PI + 2 * extra) * i) / steps;
    return [u + radius * Math.cos(a), middle + radius * Math.sin(a)];
  });
}

export const archRise = (w: number, style: ArchStyle): number => Math.max(...archPoints(0, 0, w, style).map(([, y]) => y));

export interface Opening {
  u: number;
  w: number;
  sill: number;
  // Where the sides end and the head begins.
  spring: number;
  style: ArchStyle;
}

// The outline of an opening, anticlockwise from its bottom left corner.
export function outline(o: Opening, steps?: number): Point[] {
  return [[o.u - o.w / 2, o.sill], [o.u + o.w / 2, o.sill], ...archPoints(o.u, o.spring, o.w, o.style, steps)];
}

// The wall of the cell u0..u1, y0..y1 round an opening, and the sides of the hole going back `depth`.
export function wallAround(face: Face, material: QuarterMaterial, tint: number | THREE.Color, u0: number, u1: number, y0: number, y1: number, o: Opening, depth: number, revealTint: number | THREE.Color = tint): void {
  const head = archPoints(o.u, o.spring, o.w, o.style);
  const left = Math.min(o.u - o.w / 2, ...head.map(([u]) => u));
  const right = Math.max(o.u + o.w / 2, ...head.map(([u]) => u));
  if (left > u0) face.panel(material, u0, left, y0, y1, 0, tint);
  if (right < u1) face.panel(material, right, u1, y0, y1, 0, tint);
  if (o.sill > y0) face.panel(material, left, right, y0, o.sill, 0, tint);
  // Beside the jambs, where a horseshoe is wider than they are.
  if (left < o.u - o.w / 2) {
    face.panel(material, left, o.u - o.w / 2, o.sill, o.spring, 0, tint);
    face.panel(material, o.u + o.w / 2, right, o.sill, o.spring, 0, tint);
  }
  for (let i = 0; i + 1 < head.length; i++) {
    const [au, ay] = head[i]!;
    const [bu, by] = head[i + 1]!;
    face.shape(material, [[bu, by], [au, ay], [au, y1], [bu, y1]], 0, tint);
  }
  const edge = outline(o);
  if (depth <= 0) return;
  for (let i = 0; i < edge.length; i++) {
    const [au, ay] = edge[i]!;
    const [bu, by] = edge[(i + 1) % edge.length]!;
    face.kit.polygon(material, [face.at(au, ay, 0), face.at(bu, by, 0), face.at(bu, by, -depth), face.at(au, ay, -depth)], revealTint);
  }
}

// The window sheet's cell `n` laid over an opening.
export function paneUv(o: Opening, points: readonly Point[], n: number): Uv[] {
  const top = o.spring + archRise(o.w, o.style);
  const column = n % WINDOW_COLUMNS;
  const row = Math.floor(n / WINDOW_COLUMNS) % WINDOW_ROWS;
  return points.map(([u, y]) => [
    (column + Math.min(1, Math.max(0, (u - o.u) / o.w + 0.5))) / WINDOW_COLUMNS,
    1 - (row + 1 - Math.min(1, Math.max(0, (y - o.sill) / (top - o.sill)))) / WINDOW_ROWS,
  ]);
}

export function pane(face: Face, o: Opening, d: number, n: number, tint: number | THREE.Color): void {
  const points = outline(o);
  face.shape('window', points, d, tint, paneUv(o, points, n));
}

// A band following the head of an arch and down its sides, `band` wide, on the face at `d`.
export function archBand(face: Face, material: QuarterMaterial, o: Opening, band: number, d: number, tint: number | THREE.Color): void {
  const points: Point[] = [[o.u + o.w / 2, o.sill], ...archPoints(o.u, o.spring, o.w, o.style), [o.u - o.w / 2, o.sill]];
  const centre: Point = [o.u, o.spring];
  const outer = points.map(([u, y], i): Point => {
    if (i === 0) return [u + band, y];
    if (i === points.length - 1) return [u - band, y];
    const du = u - centre[0];
    const dy = y - centre[1];
    const l = Math.hypot(du, dy) || 1;
    return [u + (du / l) * band, y + (dy / l) * band];
  });
  for (let i = 0; i + 1 < points.length; i++) {
    const uv = (k: number, s: number): Uv => [(k * o.w) / points.length / 0.6, s];
    face.shape(material, [points[i]!, outer[i]!, outer[i + 1]!, points[i + 1]!], d, tint, [uv(i, 0), uv(i, band / 0.6), uv(i + 1, band / 0.6), uv(i + 1, 0)]);
  }
}
