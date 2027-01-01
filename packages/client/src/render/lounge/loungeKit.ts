import * as THREE from 'three';
import type { Pour } from '../terminal/terminalModels';
import type { Brush } from '../terminal/terminalShapes';
import { LoungeBatch } from './loungeBatch';

// The shapes are the trolley run's.
export { cutOut, pour, rod, sheet, soft, turned } from '../trolley/laneKit';

// A thing of its own that can be moved or hidden: poured round its own origin, lit as if it stood at `lit`.
export function piece(p: Pour, name: string, lit: THREE.Vector3, build: (pen: Brush, pour: Pour) => void): THREE.Group {
  const batch = new LoungeBatch();
  const own: Pour = { ...p, batch };
  build({ batch, group: 'shell', zone: 'hall' }, own);
  const group = new THREE.Group();
  group.name = name;
  for (const set of batch.build({ shadows: false }).values()) {
    for (const child of [...set.children] as THREE.Mesh[]) {
      child.geometry.translate(-lit.x, -lit.y, -lit.z);
      child.geometry.computeBoundingSphere();
      child.name = `${name}-${child.name}`;
      child.matrixAutoUpdate = true;
      group.add(child);
    }
  }
  group.position.copy(lit);
  return group;
}

export function freeMeshes(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    materials.add(mesh.material as THREE.Material);
  });
  for (const material of materials) material.dispose();
}
