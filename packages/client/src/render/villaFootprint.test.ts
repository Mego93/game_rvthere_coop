import { VILLA_SOLIDS, type VillaSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { loadManifestModel } from './modelTestHelper';
import type { ModelKey } from './modelManifest';
import { fitted } from './models';
import { Kit } from './villaKit';
import { PLACEMENTS } from './villaLayout';
import { createVillaMaterials } from './villaMaterials';
import { THINGS } from './villaThings';

const STEP = 0.25;
// A sample counts as filled when a triangle below 1.2 m comes this close to it in plan.
const NEAR = 0.06;
// Open-legged things, whose box is the whole piece and not its parts: tables, the net, the clothes rail and the bench's weight frame.
const OPEN = new Set(['villa.cafeTable', 'proc.diningTable', 'proc.squatRack', 'proc.flatBench', 'proc.ironing', 'proc.net', 'proc.clothesRail', 'proc.pingPong', 'proc.foosball', 'part.rack']);

type Triangle = [THREE.Vector2, THREE.Vector2, THREE.Vector2];

function trianglesOf(root: THREE.Object3D, floor: number): Triangle[] {
  root.updateMatrixWorld(true);
  const out: Triangle[] = [];
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
      if (Math.min(v[0]!.y, v[1]!.y, v[2]!.y) - floor > 1.2) continue;
      out.push(v.map((p) => new THREE.Vector2(p.x, p.z)) as Triangle);
    }
  });
  return out;
}

const segment = new THREE.Line3();
const nearest = new THREE.Vector3();
function reaches(triangle: Triangle, x: number, z: number): boolean {
  const [a, b, c] = triangle;
  const side = (p: THREE.Vector2, q: THREE.Vector2) => (q.x - p.x) * (z - p.y) - (q.y - p.y) * (x - p.x);
  const [s, t, u] = [side(a, b), side(b, c), side(c, a)];
  if ((s > 0 && t > 0 && u > 0) || (s < 0 && t < 0 && u < 0)) return true;
  return ([[a, b], [b, c], [c, a]] as const).some(([p, q]) => {
    segment.start.set(p.x, 0, p.y);
    segment.end.set(q.x, 0, q.y);
    const at = new THREE.Vector3(x, 0, z);
    return segment.closestPointToPoint(at, true, nearest).distanceTo(at) <= NEAR;
  });
}

// The bare samples of a box's footprint: the share of them, and whether any two-by-two block is bare.
function bare(solid: VillaSolid, triangles: Triangle[]): { share: number; block: boolean; map: string } {
  const nx = Math.max(1, Math.round(solid.w / STEP));
  const nz = Math.max(1, Math.round(solid.d / STEP));
  const empty = Array.from({ length: nz }, (_, j) =>
    Array.from({ length: nx }, (_, i) => {
      const x = solid.x - solid.w / 2 + ((i + 0.5) * solid.w) / nx;
      const z = solid.z - solid.d / 2 + ((j + 0.5) * solid.d) / nz;
      return !triangles.some((triangle) => reaches(triangle, x, z));
    }),
  );
  const block = empty.some((row, j) => row.some((v, i) => v && row[i + 1] === true && empty[j + 1]?.[i] === true && empty[j + 1]?.[i + 1] === true));
  return { share: empty.flat().filter(Boolean).length / (nx * nz), block, map: empty.map((row) => row.map((v) => (v ? '.' : '#')).join('')).join('\n') };
}

const overlapping = (solid: VillaSolid, triangle: Triangle) =>
  [0, 1].every((axis) => {
    const [mid, half] = axis === 0 ? [solid.x, solid.w / 2 + NEAR] : [solid.z, solid.d / 2 + NEAR];
    const values = triangle.map((p) => (axis === 0 ? p.x : p.y));
    return Math.max(...values) >= mid - half && Math.min(...values) <= mid + half;
  });

it('leaves no invisible wall: every solid thing has its model over its box', async () => {
  const materials = createVillaMaterials(false);
  const models = new Map<ModelKey, THREE.Group>();
  const placed: Triangle[] = [];
  const own = new Map<string, Triangle[]>();
  for (const p of PLACEMENTS) {
    if (!VILLA_SOLIDS.some((s) => s.key === p.key)) continue;
    let model = models.get(p.key);
    if (!model) models.set(p.key, (model = await loadManifestModel(p.key)));
    const root = fitted(model.clone(true), p.size, p.yaw);
    root.position.set(p.x, p.y, p.z);
    const triangles = trianglesOf(root, p.y);
    own.set(`${p.key} ${p.x} ${p.z}`, triangles);
    for (const t of triangles) placed.push(t);
  }
  const failed: string[] = [];
  for (const solid of VILLA_SOLIDS) {
    // Trunk boxes are held to their trees in villaLayout.test.ts.
    if (OPEN.has(solid.key) || solid.key === 'tree.trunk') continue;
    // A box of its own drawing is held to that drawing alone, so that a neighbour cannot hide its gaps.
    const at = solid.drawn ?? solid;
    let triangles = own.get(`${solid.key} ${at.x} ${at.z}`) ?? placed;
    const draw = THINGS[solid.key];
    if (draw) {
      const kit = new Kit();
      kit.with(solid.x, solid.floor, solid.z, 0, () => draw(kit, materials, solid));
      const group = new THREE.Group();
      kit.flush(group);
      triangles = trianglesOf(group, solid.floor);
    }
    const found = bare(solid, triangles.filter((t) => overlapping(solid, t)));
    if (found.share > 0.15 || found.block) failed.push(`${solid.key} at ${solid.x},${solid.z}: ${Math.round(found.share * 100)}% bare\n${found.map}`);
  }
  expect(failed.join('\n\n')).toBe('');
}, 120_000);
