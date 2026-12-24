import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RoomSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadRoomModels, type RoomModelEntry } from './palaisModels';

// Test only: the models of a place read from their files (pictures are not decoded), and checks that both places share.
const PUBLIC = resolve(import.meta.dirname, '../../public');
const ROOT = resolve(import.meta.dirname, '../../../..');

export async function readRoomModels(models: Readonly<Record<string, RoomModelEntry>>, lite = false): Promise<void> {
  await loadRoomModels(models, lite, async (file) => {
    const bytes = readFileSync(resolve(PUBLIC, 'models', file));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  });
}

export function modelBytes(models: Readonly<Record<string, RoomModelEntry>>, lite: boolean): number {
  return Object.values(models).reduce((sum, entry) => {
    const file = resolve(PUBLIC, 'models', lite ? entry.phone : entry.file);
    if (!existsSync(file)) throw new Error(`${file} is missing`);
    return sum + statSync(file).size;
  }, 0);
}

export const credits = (): string[] => [resolve(PUBLIC, 'CREDITS.md'), resolve(ROOT, 'CREDITS.md')].map((file) => readFileSync(file, 'utf8'));

// Everything that costs a draw call.
export function draws(group: THREE.Object3D): number {
  let count = 0;
  group.traverseVisible((node) => {
    const mesh = node as THREE.InstancedMesh;
    if ((mesh.isMesh || (node as THREE.Points).isPoints) && !(mesh.isInstancedMesh && mesh.count === 0)) count += 1;
  });
  return count;
}

// Every triangle that is hard to walk through, in the world's frame; reflections under the floors are left out.
export function* hardTriangles(group: THREE.Object3D, floorAt: (x: number, z: number) => number | null): Generator<[THREE.Triangle, string]> {
  const matrix = new THREE.Matrix4();
  const triangle = new THREE.Triangle();
  group.updateMatrixWorld(true);
  const meshes: THREE.InstancedMesh[] = [];
  const gather = (node: THREE.Object3D) => {
    if (node.name.startsWith('person-')) return;
    if ((node as THREE.Mesh).isMesh && !node.userData.soft) meshes.push(node as THREE.InstancedMesh);
    node.children.forEach(gather);
  };
  gather(group);
  for (const mesh of meshes) {
    const at = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const index = mesh.geometry.index;
    const count = index ? index.count : at.count;
    for (let instance = 0; instance < (mesh.isInstancedMesh ? mesh.count : 1); instance++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(instance, matrix);
      else matrix.identity();
      matrix.premultiply(mesh.matrixWorld);
      for (let i = 0; i + 2 < count; i += 3) {
        const [a, b, c] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
        triangle.setFromAttributeAndIndices(at, a!, b!, c!);
        triangle.a.applyMatrix4(matrix);
        triangle.b.applyMatrix4(matrix);
        triangle.c.applyMatrix4(matrix);
        const floor = floorAt((triangle.a.x + triangle.b.x + triangle.c.x) / 3, (triangle.a.z + triangle.b.z + triangle.c.z) / 3);
        if (floor !== null && Math.max(triangle.a.y, triangle.b.y, triangle.c.y) < floor - 0.3) continue;
        yield [triangle, mesh.name];
      }
    }
  }
}

const HEAD = 1.75;

// What stands at a height a walker meets, more than `slack` out of every box.
export function strays(group: THREE.Object3D, solids: readonly RoomSolid[], floorAt: (x: number, z: number) => number | null, slack: number): string[] {
  const found = new Set<string>();
  for (const [{ a, b, c }, name] of hardTriangles(group, floorAt)) {
    for (const p of [a, b, c, { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 }]) {
      const floor = floorAt(p.x, p.z);
      if (floor === null || p.y - floor < 0.12 || p.y - floor > HEAD) continue;
      // Steps and kerbs next to it carry the higher floor.
      if ([[0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05], [0.05, 0.05], [-0.05, 0.05], [0.05, -0.05], [-0.05, -0.05]].some(([x, z]) => p.y - (floorAt(p.x + x!, p.z + z!) ?? 99) < 0.12)) continue;
      if (solids.some((s) => Math.abs(p.x - s.x) <= s.w / 2 + slack && Math.abs(p.z - s.z) <= s.d / 2 + slack && p.y <= s.floor + s.h + 0.9)) continue;
      found.add(`${name} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}, ${(p.y - floor).toFixed(2)} up`);
    }
  }
  return [...found];
}

// The boxes whose footprint shows too little of what stands in them.
export function bare(group: THREE.Object3D, solids: readonly RoomSolid[], floorAt: (x: number, z: number) => number | null, share: number): string[] {
  const STEP = 0.2;
  const cells = solids.map((s) => ({ s, seen: new Set<number>(), nx: Math.max(1, Math.round(s.w / STEP)), nz: Math.max(1, Math.round(s.d / STEP)), top: 0 }));
  // Which boxes reach into each square metre.
  const near = new Map<string, typeof cells>();
  for (const cell of cells) {
    const { s } = cell;
    for (let x = Math.floor(s.x - s.w / 2); x <= Math.floor(s.x + s.w / 2); x++) for (let z = Math.floor(s.z - s.d / 2); z <= Math.floor(s.z + s.d / 2); z++) {
      const key = `${x},${z}`;
      near.set(key, [...(near.get(key) ?? []), cell]);
    }
  }
  const none: typeof cells = [];
  for (const [{ a, b, c }] of hardTriangles(group, floorAt)) {
    const [x0, x1, z0, z1] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x), Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
    const [low, high] = [Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y)];
    const one = Math.floor(x0) === Math.floor(x1) && Math.floor(z0) === Math.floor(z1);
    for (const cell of one ? (near.get(`${Math.floor(x0)},${Math.floor(z0)}`) ?? none) : cells) {
      const { s, nx, nz } = cell;
      const floor = Math.max(s.floor, floorAt(s.x, s.z) ?? -9);
      if (x0 > s.x + s.w / 2 || x1 < s.x - s.w / 2 || z0 > s.z + s.d / 2 || z1 < s.z - s.d / 2 || high < floor + 0.05 || low > s.floor + s.h + 0.05) continue;
      cell.top = Math.max(cell.top, Math.min(high, s.floor + s.h));
      if (cell.seen.size === nx * nz) continue;
      if (Math.max(x1 - x0, z1 - z0) > 2) {
        // A long face: which cells have their middle under it.
        const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(area) > 1e-6) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const [px, pz] = [s.x + ((i + 0.5) / nx - 0.5) * s.w - a.x, s.z + ((j + 0.5) / nz - 0.5) * s.d - a.z];
          const u = (px * (c.z - a.z) - (c.x - a.x) * pz) / area;
          const v = ((b.x - a.x) * pz - px * (b.z - a.z)) / area;
          if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) cell.seen.add(j * nx + i);
        }
        continue;
      }
      const steps = Math.min(40, Math.ceil(Math.max(x1 - x0, z1 - z0) / 0.1) + 1);
      for (let i = 0; i <= steps; i++) for (let j = 0; i + j <= steps; j++) {
        const [u, v] = [i / steps, j / steps];
        const x = a.x + (b.x - a.x) * u + (c.x - a.x) * v;
        const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
        const [p, q] = [((x - s.x) / s.w + 0.5) * nx, ((z - s.z) / s.d + 0.5) * nz];
        for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]] as const) {
          const [cx, cz] = [Math.floor(p + dx), Math.floor(q + dz)];
          if (cx >= 0 && cx < nx && cz >= 0 && cz < nz) cell.seen.add(cz * nx + cx);
        }
      }
    }
  }
  return cells.filter(({ s, seen, nx, nz, top }) => seen.size < nx * nz * share || top < s.floor + s.h - 0.15).map(({ s, seen, nx, nz, top }) => `${s.key} at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}: ${seen.size}/${nx * nz}, ${(top - s.floor).toFixed(2)} of ${s.h.toFixed(2)} high`);
}
