import * as THREE from 'three';
import { applyConditions } from '../conditions';
import { applySky } from '../environment';
import { RETURN_LOOK } from './returnScene';

// The midday over the return bay, for the demo and for the game.
export function lightReturnBay(renderer: THREE.WebGLRenderer, scene: THREE.Scene, lite: boolean): { update: ReturnType<typeof applyConditions>['update']; dispose(): void } {
  const look = RETURN_LOOK;
  const hdri = applySky(renderer, scene, look, 'midday');
  const environment = scene.environment;
  const conditions = applyConditions(scene, look, lite, { x: 0.88, y: 0.55, z: 2.25 }, hdri);
  scene.environment = environment;
  const suns: THREE.DirectionalLight[] = [];
  // The bay is small: the game's 80 m shadow box is too coarse for legs and thins them away from the shoes.
  scene.traverse((o) => {
    if (!(o instanceof THREE.DirectionalLight) || !o.castShadow) return;
    Object.assign(o.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 });
    o.shadow.camera.updateProjectionMatrix();
    o.shadow.bias = -0.00005;
    o.shadow.normalBias = 0.01;
    suns.push(o);
  });
  scene.environmentIntensity = look.environmentIntensity;
  return {
    update: conditions.update,
    dispose() {
      // Its shadow map too.
      for (const sun of suns) sun.dispose();
      conditions.dispose();
    },
  };
}
