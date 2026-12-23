import { terrainHeightAt, type Box, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { composedAt, coverPieces, palms as streetPalms } from './arrivalLayout';
import { groundYAt } from './dressMap';
import { groundTexture, type TextureSet } from './groundTextures';

// The arrival's paving, concrete and planted beds (step 43a2 D1): flat rectangles laid a hair over the asphalt of the shared ground, each with its own texture. Kerbs take the kerb stone in arrivalGround.

export type SurfaceKind = 'pavers' | 'large' | 'concrete' | 'grass';

export interface SurfaceRect {
  kind: SurfaceKind;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  // The ground's height under it; the mesh lies SURFACE_LIFT over this.
  y: number;
}

export const SURFACE_LIFT = 0.006;
const CELL = 1;
const FLAT = 0.015;

type Rect = { x0: number; x1: number; z0: number; z1: number };
// The sidewalk under the canopy; south of it the drop-off lane is left as road.
const SIDEWALK = { x0: -41, x1: 41, z0: -28.8, z1: -24.4 };
// The forecourt plaza between the gravel gardens, the terrace on top of it, the rental stop's apron and the loading yard behind the terminal.
const PLAZA = { x0: -18, x1: 16, z0: -62, z1: -35.5 };
const TERRACE = { x0: -10, x1: 10, z0: -48, z1: -38 };
const APRON = { x0: 58.2, x1: 77, z0: -120, z1: -100 };
const YARD = { x0: -34, x1: 34, z0: 26.7, z1: 30.8 };
// The goods yard north of the deck and the paving south of it.
const YARDS: readonly Rect[] = [{ x0: 45, x1: 96, z0: -28, z1: 12 }, { x0: 44, x1: 96, z0: -97, z1: -76 }];
// The sidewalk of the rank, behind the taxis.
const RANK_WALK = { x0: -46, x1: -13, z0: -64.2, z1: -61.8 };
// Grass: a square round each palm, the planted medians and lawns, and a margin round each planter.
const PALM_BED = 1.6;
export const MEDIANS: readonly Rect[] = [{ x0: -15.5, x1: -12.5, z0: -54, z1: -38 }, { x0: 12, x1: 15, z0: -54, z1: -38 }, { x0: 41.5, x1: 55, z0: -29, z1: -5 }, { x0: 78, x1: 96, z0: -104, z1: -99 }];
const PLANTER_BED = 1;

const inside = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

const yawOf = (box: Box) => 2 * Math.atan2(box.rot.y, box.rot.w);

function inWall(course: BuiltCourse, x: number, z: number, y: number): boolean {
  for (const w of course.walls) {
    if (y < w.center.y - w.halfExtents.y - 0.02 || y > w.center.y + w.halfExtents.y) continue;
    const yaw = yawOf(w);
    const dx = x - w.center.x;
    const dz = z - w.center.z;
    const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    if (Math.abs(lx) <= w.halfExtents.x && Math.abs(lz) <= w.halfExtents.z) return true;
  }
  return false;
}

// What a point's surface is, by priority: grass beds, then the concrete yards, then slabs, the sidewalks and the terrace, then the plaza's pavers.
function kindAt(palms: readonly { x: number; z: number }[], planters: readonly Box[], x: number, z: number): SurfaceKind | null {
  if (palms.some((p) => Math.abs(x - p.x) < PALM_BED && Math.abs(z - p.z) < PALM_BED) || MEDIANS.some((r) => inside(r, x, z))) return 'grass';
  for (const p of planters) {
    if (Math.abs(x - p.center.x) < p.halfExtents.x + PLANTER_BED && Math.abs(z - p.center.z) < p.halfExtents.z + PLANTER_BED) return 'grass';
  }
  if (inside(APRON, x, z) || inside(YARD, x, z) || YARDS.some((r) => inside(r, x, z))) return 'concrete';
  if (inside(TERRACE, x, z) || inside(SIDEWALK, x, z) || inside(RANK_WALK, x, z)) return 'large';
  if (inside(PLAZA, x, z)) return 'pavers';
  return null;
}

// A cell is laid only where the ground under it is flat and exists, off the gravel mounds and clear of the wall boxes.
function flatBase(course: BuiltCourse, x: number, z: number): number | null {
  const h = CELL / 2;
  const heights = [[0, 0], [-h, -h], [h, -h], [-h, h], [h, h]].map(([dx, dz]) => groundYAt(course, x + dx!, z + dz!));
  if (heights.some((v) => v === null)) return null;
  const known = heights as number[];
  if (Math.max(...known) - Math.min(...known) > FLAT) return null;
  for (const [dx, dz] of [-h, -h / 2, 0, h / 2, h].flatMap((dx) => [-h, -h / 2, 0, h / 2, h].map((dz) => [dx, dz] as const))) {
    if (composedAt(x + dx!, z + dz!) || terrainHeightAt(course, x + dx!, z + dz!) !== null || inWall(course, x + dx!, z + dz!, known[0]! + 0.05)) return null;
  }
  return known[0]!;
}

export function arrivalSurfaces(course: BuiltCourse): SurfaceRect[] {
  const palms = streetPalms();
  const planters = coverPieces(course).filter((p) => p.kind === 'planter').map((p) => p.box);
  const cells = new Map<string, { kind: SurfaceKind; y: number }>();
  for (let x = -63.5; x < 100; x += CELL) {
    for (let z = -125.5; z < 31; z += CELL) {
      const kind = kindAt(palms, planters, x, z);
      if (!kind) continue;
      const y = flatBase(course, x, z);
      if (y === null) continue;
      cells.set(`${x},${z}`, { kind, y });
    }
  }
  // Runs along x of one kind and height, then runs of equal rows stacked along z.
  const rows = new Map<string, SurfaceRect>();
  const out: SurfaceRect[] = [];
  for (let z = -125.5; z < 31; z += CELL) {
    let run: SurfaceRect | null = null;
    const flush = () => {
      if (!run) return;
      const key = `${run.kind}|${run.x0}|${run.x1}|${run.y}`;
      const above = rows.get(key);
      if (above && Math.abs(above.z1 - run.z0) < 1e-9) above.z1 = run.z1;
      else {
        const stored = { ...run };
        rows.set(key, stored);
        out.push(stored);
      }
      run = null;
    };
    for (let x = -63.5; x < 100 + CELL; x += CELL) {
      const cell = cells.get(`${x},${z}`);
      if (cell && run && cell.kind === run.kind && Math.abs(cell.y - run.y) < 1e-9 && Math.abs(run.x1 - (x - CELL / 2)) < 1e-9) run.x1 = x + CELL / 2;
      else {
        flush();
        if (cell) run = { kind: cell.kind, x0: x - CELL / 2, x1: x + CELL / 2, z0: z - CELL / 2, z1: z + CELL / 2, y: cell.y };
      }
    }
    flush();
  }
  return out;
}

const METRES_PER_REPEAT: Record<SurfaceKind, number> = { pavers: 2, large: 4, concrete: 4, grass: 2 };
const SET_OF: Record<SurfaceKind, TextureSet> = { pavers: 'paving-pavers', large: 'paving-large', concrete: 'concrete', grass: 'grass' };
const TINT: Record<SurfaceKind, number> = { pavers: 0xf2e6d4, large: 0xf4efe6, concrete: 0xeae6de, grass: 0xe4f0c0 };
// What each surface is drawn in where its texture is missing (tests, software GL).
const FLAT_COLOUR: Record<SurfaceKind, number> = { pavers: 0xb9a58c, large: 0xcfc8bb, concrete: 0xb5b2aa, grass: 0x6f8f3e };

function surfaceGeometry(rects: readonly SurfaceRect[], repeat: (r: SurfaceRect) => number): THREE.BufferGeometry {
  const positions = new Float32Array(rects.length * 12);
  const normals = new Float32Array(rects.length * 12);
  const uvs = new Float32Array(rects.length * 8);
  const indices = new Uint32Array(rects.length * 6);
  rects.forEach((r, i) => {
    const y = r.y + SURFACE_LIFT;
    const m = repeat(r);
    const corners = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]] as const;
    corners.forEach(([x, z], k) => {
      positions.set([x, y, z], (i * 4 + k) * 3);
      normals.set([0, 1, 0], (i * 4 + k) * 3);
      uvs.set([x / m, z / m], (i * 4 + k) * 2);
    });
    // Counter-clockwise seen from above (+y).
    indices.set([i * 4, i * 4 + 3, i * 4 + 1, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

export interface SurfaceMeshOptions {
  // Touch or software GL: no normal maps, no shadows, and the slabs and the concrete are drawn in the pavers' mesh to save draw calls.
  phone: boolean;
  // Software GL: flat colours.
  flat?: boolean;
}

export interface SurfaceMeshes {
  group: THREE.Group;
  drawCalls: number;
  rects: SurfaceRect[];
}

function surfaceMaterial(kind: SurfaceKind, options: SurfaceMeshOptions, set: TextureSet = SET_OF[kind]): THREE.MeshStandardMaterial {
  const map = options.flat ? null : groundTexture(set, 'diffuse');
  const normalMap = options.flat || options.phone ? null : groundTexture(set, 'normal');
  if (map) map.anisotropy = options.phone ? 1 : 4;
  return new THREE.MeshStandardMaterial({
    color: map ? TINT[kind] : FLAT_COLOUR[kind],
    map,
    normalMap,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}

export function createSurfaceMeshes(course: BuiltCourse, options: SurfaceMeshOptions): SurfaceMeshes {
  const group = new THREE.Group();
  group.name = 'ground-surfaces';
  const rects = arrivalSurfaces(course);
  // On a phone the slabs and the concrete share the pavers' texture (at their own scale), so the plaza is one draw call.
  const meshKind = (kind: SurfaceKind): SurfaceKind => (options.phone && (kind === 'large' || kind === 'concrete') ? 'pavers' : kind);
  const kinds: SurfaceKind[] = ['pavers', 'large', 'concrete', 'grass'];
  for (const kind of kinds) {
    if (meshKind(kind) !== kind) continue;
    const list = rects.filter((r) => meshKind(r.kind) === kind);
    if (list.length === 0) continue;
    const mesh = new THREE.Mesh(surfaceGeometry(list, (r) => METRES_PER_REPEAT[r.kind]), surfaceMaterial(kind, options));
    mesh.name = `ground-${kind}`;
    mesh.receiveShadow = !options.phone;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return { group, drawCalls: group.children.length, rects };
}
