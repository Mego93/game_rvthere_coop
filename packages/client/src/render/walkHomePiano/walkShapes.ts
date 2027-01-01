import * as THREE from 'three';
import type { Surface } from '../terminal/terminalBatch';
import type { Brush } from '../terminal/terminalShapes';
import { cutOut, pour, rod, sheet, soft, turned } from '../trolley/laneKit';
import type { WalkBatch } from './walkBatch';
import { ATLAS, CELLS, type Cell } from './walkPaint';

// The street's surfaces and the few shapes it adds to the lane's: flat quads cut finely enough for the light, mouldings and cells of the atlas.

export interface WalkSurfaces {
  // Everything painted in one colour: stone trim, wood, iron, leaves.
  solid: Surface;
  // Lit windows and lamps, their colour as it is; drawn in the same mesh as `solid`.
  glow: Surface;
  stone: Surface;
  // Ironwork and lettering with holes, from the atlas.
  cut: Surface;
  glass: Surface;
  // Soft round light or shadow, by its colour.
  soft: Surface;
  paving: Surface;
  cobbles: Surface;
}

export function walkSurfaces(maps: Partial<Record<'stone' | 'paving' | 'cobbles' | 'atlas' | 'glow', THREE.Texture | null>> = {}): WalkSurfaces {
  return {
    solid: { key: 'solid', kind: 'baked', map: null },
    glow: { key: 'solid', kind: 'glow', map: null },
    stone: { key: 'stone', kind: 'baked', map: maps.stone ?? null, repeat: 1.6 },
    cut: { key: 'cut', kind: 'baked', map: maps.atlas ?? null, cutout: true, doubleSide: true },
    glass: { key: 'glass', kind: 'glass', map: null, opacity: 0.13 },
    soft: { key: 'soft', kind: 'decal', map: maps.glow ?? null, layer: 3, opacity: maps.glow ? 1 : 0.08 },
    paving: { key: 'paving', kind: 'baked', map: maps.paving ?? null, repeat: 2.24 },
    cobbles: { key: 'cobbles', kind: 'baked', map: maps.cobbles ?? null, repeat: 1.6, fallback: 0x55575f },
  };
}

export interface Pen extends Brush {
  s: WalkSurfaces;
}

export type P3 = readonly [number, number, number];
const still = new THREE.Matrix4();

// Four corners, counter-clockwise seen from the face.
export function quad(pen: Pen, surface: Surface, a: P3, b: P3, c: P3, d: P3, colour?: number, gain?: number, uv?: readonly number[]): void {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? [0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  pour(pen, surface, geometry, still, colour, gain);
}

// An upright rectangle facing the camera, in cells of about `step`.
export function face(pen: Pen, surface: Surface, x0: number, x1: number, y0: number, y1: number, z: number, colour?: number, gain?: number, step = 0.45): void {
  if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return;
  const across = Math.max(1, Math.ceil((x1 - x0) / step));
  const up = Math.max(1, Math.ceil((y1 - y0) / step));
  const geometry = new THREE.PlaneGeometry(x1 - x0, y1 - y0, across, up);
  geometry.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  pour(pen, surface, geometry, still, colour, gain);
}

// A level rectangle facing up.
export function floor(pen: Pen, surface: Surface, x0: number, x1: number, z0: number, z1: number, y: number, colour?: number, gain?: number, step = 0.6): void {
  const geometry = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.ceil((x1 - x0) / step)), Math.max(1, Math.ceil((z1 - z0) / step)));
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  pour(pen, surface, geometry, still, colour, gain);
}

// A plain box by its corners, without rounded edges: for what is small or far.
export function brick(pen: Pen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: number, surface: Surface = pen.s.solid, gain?: number): void {
  const geometry = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  geometry.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  pour(pen, surface, geometry, still, colour, gain);
}

// A moulding run along x: `profile` is [out from z, up from y] from the bottom to the top.
export function mould(pen: Pen, x0: number, x1: number, y: number, z: number, profile: readonly (readonly [number, number])[], colour: number, surface: Surface = pen.s.stone): void {
  const step = 0.7;
  const n = Math.max(1, Math.ceil((x1 - x0) / step));
  for (let k = 1; k < profile.length; k++) {
    const [o0, u0] = profile[k - 1]!;
    const [o1, u1] = profile[k]!;
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n;
      const b = x0 + ((x1 - x0) * (i + 1)) / n;
      quad(pen, surface, [a, y + u0, z + o0], [b, y + u0, z + o0], [b, y + u1, z + o1], [a, y + u1, z + o1], colour);
    }
  }
  const ends = [...profile.map(([o, u]) => [o, u] as const), [0, profile[profile.length - 1]![1]] as const];
  for (let k = 1; k < ends.length; k++) {
    const [o0, u0] = ends[k - 1]!;
    const [o1, u1] = ends[k]!;
    quad(pen, surface, [x0, y + u0, z], [x0, y + u0, z + o0], [x0, y + u1, z + o1], [x0, y + u1, z], colour);
    quad(pen, surface, [x1, y + u0, z + o0], [x1, y + u0, z], [x1, y + u1, z], [x1, y + u1, z + o1], colour);
  }
}

export const CORNICE: readonly (readonly [number, number])[] = [[0, 0], [0.06, 0.02], [0.07, 0.09], [0.16, 0.13], [0.2, 0.2], [0.2, 0.25], [0, 0.28]];
export const BAND: readonly (readonly [number, number])[] = [[0, 0], [0.07, 0.02], [0.07, 0.11], [0.03, 0.14], [0, 0.15]];

// A rectangle showing a cell of the atlas; with `repeat` the cell is laid side by side every so many metres.
export function label(pen: Pen, cell: Cell, x0: number, x1: number, y0: number, y1: number, z: number, options: { gain?: number; colour?: number; repeat?: number; surface?: Surface } = {}): void {
  const [px, py, pw, ph] = CELLS[cell];
  const u0 = (px + 0.5) / ATLAS;
  const u1 = (px + pw - 0.5) / ATLAS;
  const v1 = 1 - (py + 0.5) / ATLAS;
  const v0 = 1 - (py + ph - 0.5) / ATLAS;
  const n = options.repeat ? Math.max(1, Math.round((x1 - x0) / options.repeat)) : 1;
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    quad(pen, options.surface ?? pen.s.cut, [a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], options.colour ?? 0xffffff, options.gain, [u0, v0, u1, v0, u1, v1, u0, v1]);
  }
}

// A soft round light (a warm colour) or shadow (a dark one), upright or lying.
export function halo(pen: Pen, x: number, y: number, z: number, w: number, h: number, colour: number, lying = false): void {
  const geometry = new THREE.PlaneGeometry(w, h);
  if (lying) geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, y, z);
  pour(pen, pen.s.soft, geometry, still, colour);
}

// A piece of furniture: see WalkBatch.unit.
export const thing = (pen: Pen, name: string, build: () => void, clear?: { x0: number; x1: number } | null): void => (pen.batch as WalkBatch).unit(name, build, clear);

export { cutOut, pour, rod, sheet, soft, turned };
