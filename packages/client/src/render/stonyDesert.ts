// Everything drawn only for the stony desert: loose stones, dust, the landmarks and the balloons far off.
import { VEHICLES, type BuiltCourse, type VehicleState } from '@lodgy/shared';
import * as THREE from 'three';
import { createAgafayLandmarks } from './agafayLandmarks';
import { createSkyBalloons } from './balloon';
import { createDust } from './dustPuffs';
import { createStoneScatter } from './stoneScatter';

export interface StonyDesert {
  readonly group: THREE.Group;
  // Each frame; `drawn` is the vehicle's mesh, null before the first snapshot.
  update(camera: { x: number; z: number }, seconds: number, dt: number, drawn: THREE.Object3D | null, vehicle: VehicleState | null): void;
  dispose(): void;
}

export function createStonyDesert(course: BuiltCourse, { lite = false, flat = false } = {}): StonyDesert {
  const group = new THREE.Group();
  const landmarks = createAgafayLandmarks(course, { lite });
  const balloons = createSkyBalloons(course);
  // Software GL draws neither stones nor dust: both cost it pixels for little.
  const stones = flat ? null : createStoneScatter(course, lite ? { radius: 30, density: 0.35 } : { radius: 50, density: 0.65 });
  const dust = flat ? null : createDust();
  group.add(landmarks, balloons.group);
  if (stones) group.add(stones.mesh);
  if (dust) group.add(dust.points);
  const config = VEHICLES.buggy;
  const feet = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    group,
    update(camera, seconds, dt, drawn, vehicle) {
      balloons.update(seconds, camera);
      stones?.update(camera);
      if (!dust) return;
      if (!drawn || !vehicle) return dust.update(dt, [], 0);
      drawn.updateMatrixWorld();
      const low = config.wheelY - config.suspensionRest - config.wheelRadius;
      feet.forEach((foot, i) => drawn.localToWorld(foot.set((i === 0 ? -1 : 1) * config.wheelX, low, config.wheelZ + 0.35)));
      dust.update(dt, feet, Math.hypot(vehicle.linvel.x, vehicle.linvel.z));
    },
    dispose() {
      balloons.dispose();
      stones?.dispose();
      dust?.dispose();
      landmarks.geometry.dispose();
      const material = landmarks.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    },
  };
}
