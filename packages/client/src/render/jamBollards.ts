import type { QuarterSolid } from '@lodgy/shared';
import * as THREE from 'three';

// The posts along the kerbs that keep a car to the street: hundreds of one shape, drawn row by row and only near.

const CELL = 30;
const REACH = { full: 80, lite: 42 };

export interface Bollards {
  group: THREE.Group;
  update(eye: THREE.Vector3): void;
  dispose(): void;
}

// A cast-iron post with a collar, a pale reflecting band and a ball on top; 0.9 m high as its box is.
function post(lite: boolean): THREE.BufferGeometry {
  const profile: readonly (readonly [number, number])[] = [[0.1, 0], [0.1, 0.06], [0.065, 0.1], [0.055, 0.62], [0.056, 0.63], [0.056, 0.71], [0.055, 0.72], [0.09, 0.77], [0.045, 0.8], [0.075, 0.85], [0.001, 0.9]];
  // A phone leaves out the steps too small to see on its screen.
  const kept = lite ? profile.filter((_, i) => ![1, 4, 6, 8].includes(i)) : profile;
  const geometry = new THREE.LatheGeometry(kept.map(([r, y]) => new THREE.Vector2(r, y)), lite ? 5 : 10);
  const at = geometry.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  const iron = new THREE.Color(0x24262b);
  const band = new THREE.Color(0xe8e2d0);
  for (let i = 0; i < at.count; i++) (at.getY(i) > 0.625 && at.getY(i) < 0.715 ? band : iron).toArray(colours, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

export function createBollards(posts: readonly QuarterSolid[], lite: boolean): Bollards {
  const group = new THREE.Group();
  group.name = 'jam-bollards';
  const shape = post(lite);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5 });
  const cells = new Map<string, QuarterSolid[]>();
  for (const s of posts) {
    const key = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
    cells.set(key, [...(cells.get(key) ?? []), s]);
  }
  const matrix = new THREE.Matrix4();
  const rows = [...cells.values()].map((own) => {
    const mesh = new THREE.InstancedMesh(shape, material, own.length);
    own.forEach((s, i) => mesh.setMatrixAt(i, matrix.makeTranslation(s.x, s.floor, s.z)));
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    update(eye) {
      const reach = REACH[lite ? 'lite' : 'full'];
      for (const row of rows) {
        const { center, radius } = row.boundingSphere!;
        row.visible = Math.hypot(center.x - eye.x, center.z - eye.z) - radius < reach;
      }
    },
    dispose() {
      shape.dispose();
      material.dispose();
      for (const row of rows) row.dispose();
      group.removeFromParent();
    },
  };
}
