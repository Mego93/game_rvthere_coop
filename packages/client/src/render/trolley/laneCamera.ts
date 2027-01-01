import * as THREE from 'three';
import { LANE_END } from './shared';

// The side camera: it stands off the lane, slides along with the player's friend and never turns.

// Metres; `width` and `height` are what the picture shows at the lane itself.
export const LANE_VIEW = Object.freeze({ width: 16, height: 9, fov: 30, tilt: (7 * Math.PI) / 180, middle: 2.75, lead: 1, shake: 0.22 });
const FOLLOW = 5;
const FLOOR_FOLLOW = 3.2;
const SHAKE_FADE = 6;

// Height shown at the lane: 9 m, and more on a window too narrow to show the 16 m otherwise.
export const viewHeight = (aspect: number): number => Math.max(LANE_VIEW.height, LANE_VIEW.width / aspect);

export interface LaneTarget {
  x: number;
  // The lane's floor under him, not his feet: jumps do not move the picture.
  floor: number;
  // 1 to the plane, -1 to the lounge.
  facing: number;
}

export interface LaneCamera {
  camera: THREE.PerspectiveCamera;
  // The middle of the picture, metres along the lane.
  readonly x: number;
  snap(target: LaneTarget, aspect: number): void;
  update(target: LaneTarget, seconds: number, aspect: number): void;
  // 0 to 1; does nothing for those who asked for less motion.
  shake(strength: number): void;
}

const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

export function createLaneCamera(options: { reducedMotion?: boolean; middle?: number } = {}): LaneCamera {
  const middle = options.middle ?? LANE_VIEW.middle;
  const camera = new THREE.PerspectiveCamera(LANE_VIEW.fov, 16 / 9, 1, 260);
  camera.rotation.x = -LANE_VIEW.tilt;
  let x = 0;
  let floor = 0;
  let shaking = 0;
  let clock = 0;

  const clampX = (wanted: number, aspect: number) => {
    const half = (viewHeight(aspect) * aspect) / 2;
    return Math.min(LANE_END - half, Math.max(half, wanted));
  };
  const place = (aspect: number) => {
    const distance = viewHeight(aspect) / 2 / Math.tan((LANE_VIEW.fov * Math.PI) / 360);
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const jolt = shaking * LANE_VIEW.shake;
    camera.position.set(x, floor + middle + distance * Math.sin(LANE_VIEW.tilt) + Math.sin(clock * 47 + 1) * jolt, distance * Math.cos(LANE_VIEW.tilt));
    camera.updateMatrixWorld(true);
  };
  const wanted = (t: LaneTarget, aspect: number) => clampX(t.x + Math.sign(t.facing) * LANE_VIEW.lead, aspect);

  return {
    camera,
    get x() {
      return x;
    },
    snap(target, aspect) {
      x = wanted(target, aspect);
      floor = target.floor;
      shaking = 0;
      place(aspect);
    },
    update(target, seconds, aspect) {
      x = clampX(x + (wanted(target, aspect) - x) * ease(FOLLOW, seconds), aspect);
      floor += (target.floor - floor) * ease(FLOOR_FOLLOW, seconds);
      clock += seconds;
      place(aspect);
      shaking *= Math.exp(-SHAKE_FADE * seconds);
    },
    shake(strength) {
      if (!options.reducedMotion) shaking = Math.min(1, Math.max(shaking, strength));
    },
  };
}
