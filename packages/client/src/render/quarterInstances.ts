import * as THREE from 'three';
import { instantiate } from './models';

// A model's meshes as plain geometry in the model's own frame (origin at the foot's centre), so that many are drawn as one.

export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

const floats = (from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute => {
  const out = new Float32Array(from.count * from.itemSize);
  for (let i = 0; i < from.count; i++) for (let k = 0; k < from.itemSize; k++) out[i * from.itemSize + k] = from.getComponent(i, k);
  return new THREE.BufferAttribute(out, from.itemSize);
};

export function partsOf(root: THREE.Object3D): Part[] {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = new THREE.BufferGeometry();
    // Quantized files hold whole numbers, which a turn or a stretch would clip.
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, floats(attribute as THREE.BufferAttribute));
    if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    parts.push({ geometry, material: Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material });
  });
  return parts;
}

export interface Batch {
  meshes: THREE.InstancedMesh[];
  // Turns and stretches one more copy into place; false when full.
  add(matrix: THREE.Matrix4, tint?: THREE.Color): boolean;
  clear(): void;
  commit(): void;
  dispose(): void;
}

const WHITE = new THREE.Color(1, 1, 1);

// Instances of one model; the materials are copied so that the caller may light them its own way.
export function batchOf(key: string, capacity: number, dress: (material: THREE.Material) => void, tinted = false): Batch | null {
  const model = instantiate(key);
  if (!model) return null;
  const meshes = partsOf(model).map(({ geometry, material }) => {
    const own = material.clone();
    own.userData = { ...own.userData, shared: false };
    dress(own);
    const mesh = new THREE.InstancedMesh(geometry, own, capacity);
    mesh.name = key;
    mesh.frustumCulled = false;
    mesh.count = 0;
    if (tinted) mesh.setColorAt(0, WHITE);
    return mesh;
  });
  let count = 0;
  return {
    meshes,
    add(matrix, tint) {
      if (count >= capacity) return false;
      for (const mesh of meshes) {
        mesh.setMatrixAt(count, matrix);
        if (tinted) mesh.setColorAt(count, tint ?? WHITE);
      }
      count++;
      return true;
    },
    clear() {
      count = 0;
    },
    commit() {
      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
  };
}
