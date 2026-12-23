import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DecorPlacement } from './decorScatter';

// m, tyres closer than this are one stack and share a flag.
const STACK = 6;
const HEIGHT = 4.2;

export function flagSpots(placements: readonly DecorPlacement[]): DecorPlacement[] {
  const spots: DecorPlacement[] = [];
  for (const p of placements) if (p.model === 'decor.tyres' && !spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < STACK)) spots.push(p);
  return spots;
}

function painted(geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const c = new THREE.Color(colour).toArray();
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => c).flat(), 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

// A pennant on a pole behind each tyre stack, all in one draw call.
export function createFlags(placements: readonly DecorPlacement[]): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  const spots = flagSpots(placements);
  if (spots.length === 0) return { group, dispose() {} };
  const pole = painted(new THREE.CylinderGeometry(0.05, 0.07, HEIGHT, 5).translate(0, HEIGHT / 2, 0).toNonIndexed(), 0x6b5a45);
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([0, HEIGHT, 0, 0, HEIGHT - 0.8, 0, 1.6, HEIGHT - 0.4, 0], 3));
  cloth.computeVertexNormals();
  const flag = mergeGeometries([pole, painted(cloth, 0xc0392b)])!;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
  const mesh = new THREE.InstancedMesh(flag, material, spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach((s, i) => mesh.setMatrixAt(i, matrix.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z)));
  mesh.name = 'flags';
  group.add(mesh);
  return {
    group,
    dispose() {
      flag.dispose();
      pole.dispose();
      cloth.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
