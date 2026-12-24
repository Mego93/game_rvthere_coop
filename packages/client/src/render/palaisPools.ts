import { palaisFloorAt } from '@lodgy/shared';
import * as THREE from 'three';
import { SPOTS, type FollowSpot } from './palaisMaterials';

// The warm rings the follow spots draw on the floor: one draw, added to what is there.
export interface Pools {
  mesh: THREE.InstancedMesh;
  set(list: readonly FollowSpot[]): void;
  dispose(): void;
}

export function createPools(): Pools {
  const geometry = new THREE.RingGeometry(0.001, 1, 40, 6).rotateX(-Math.PI / 2);
  const at = geometry.getAttribute('position');
  const tone = new THREE.Color(0xffb866);
  // Soft in the middle, a little brighter before the edge, gone at it.
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => {
    const r = Math.hypot(at.getX(i), at.getZ(i));
    const share = r > 0.99 ? 0 : 0.55 + 0.45 * Math.max(0, 1 - Math.abs(r - 0.66) * 5);
    return [tone.r * share, tone.g * share, tone.b * share];
  }).flat(), 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, SPOTS);
  mesh.name = 'spot-pools';
  mesh.userData.soft = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.4;
  mesh.count = 0;
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  return {
    mesh,
    set(list) {
      let n = 0;
      for (const s of list) {
        if (!s.pool || s.strength < 0.02) continue;
        mesh.setMatrixAt(n, matrix.makeScale(s.radius * 0.75, 1, s.radius * 0.75).setPosition(s.x, (palaisFloorAt(s.x, s.z) ?? 0) + 0.014, s.z));
        mesh.setColorAt(n++, colour.setScalar(0.2 * s.strength));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
