import { VILLA_GYM_RECT, VILLA_POOL_RECT } from '@lodgy/shared';
import * as THREE from 'three';

// Leaves out of the drawing what cannot be seen on Friday, without splitting a mesh: each mesh's triangles are put in the order in which they stay, and only the first of them are drawn.

export type Cull = 'none' | 'dark' | 'seated';

// m² from which a triangle is taken for the building or the ground, which is always drawn when everyone sits.
const STRUCTURE = 1.5;
// The living room and the kitchen behind it, as the sofa sees them.
export const ROOM = { x0: -14.5, x1: -2, z0: -18, z1: -1.5 };
// The villa's plot: what lies outside is beyond the garden wall.
const PLOT = { x0: -36, x1: 36, z0: -26, z1: 24 };
const COURT = { x0: -34, x1: -16, z0: 8, z1: 24 };

type Rect = { x0: number; x1: number; z0: number; z1: number };
const within = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

// 0: seen from the sofa too; 1: walked past in the dark, not seen from the sofa; 2: behind walls and out of the torch's reach.
export function cullClass(x: number, z: number, area: number): 0 | 1 | 2 {
  const far = !within(PLOT, x, z) || within(VILLA_GYM_RECT, x, z) || within(COURT, x, z);
  // Out through the doors past the screen.
  const through = z > -2 && z < 22 && Math.abs(x + 8.5) < 3.5 + 0.3 * (z + 2);
  if (within(ROOM, x, z) || through) return 0;
  if (area >= STRUCTURE && !within(VILLA_GYM_RECT, x, z) && !within(VILLA_POOL_RECT, x, z) && !within(COURT, x, z)) return 0;
  return far ? 2 : 1;
}

export interface Culler {
  set(cull: Cull): void;
}

export function createCuller(meshes: readonly THREE.Mesh[]): Culler {
  const cut: { mesh: THREE.Mesh; counts: Record<Cull, number> }[] = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const triangle = new THREE.Triangle();
  for (const mesh of meshes) {
    const { geometry } = mesh;
    const at = geometry.getAttribute('position');
    if (!at || geometry.groups.length > 0) continue;
    mesh.updateWorldMatrix(true, false);
    const index = geometry.index;
    const total = index ? index.count : at.count;
    const classes: number[][] = [[], [], []];
    for (let i = 0; i + 2 < total; i += 3) {
      const [p, q, r] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
      triangle.set(a.fromBufferAttribute(at, p).applyMatrix4(mesh.matrixWorld), b.fromBufferAttribute(at, q).applyMatrix4(mesh.matrixWorld), c.fromBufferAttribute(at, r).applyMatrix4(mesh.matrixWorld));
      const area = triangle.getArea();
      classes[cullClass((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3, area)]!.push(p, q, r);
    }
    const [seated, dark, far] = classes as [number[], number[], number[]];
    if (dark.length + far.length === 0) continue;
    geometry.setIndex([...seated, ...dark, ...far]);
    cut.push({ mesh, counts: { seated: seated.length, dark: seated.length + dark.length, none: total } });
  }
  return {
    set(cull) {
      for (const { mesh, counts } of cut) {
        mesh.geometry.setDrawRange(0, cull === 'none' ? Infinity : counts[cull]);
        mesh.visible = counts[cull] > 0;
      }
    },
  };
}
