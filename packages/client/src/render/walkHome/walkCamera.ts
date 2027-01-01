import * as THREE from 'three';
import { createLaneCamera } from '../trolley/laneCamera';

// The trolley's side camera stops at the ends of its 300 m lane, so it is held in the middle of it and carried by a parent.

export const HELD = 150;
const FOLLOW = 5;
const PUSH = { z: -3.6, y: 0.15 };

export interface WalkTarget {
  x: number;
  facing: 1 | -1;
  // Where the door is and how far in toward it the picture has moved, 0 to 1.
  door: number | null;
  near: number;
}

export interface WalkCamera {
  rig: THREE.Group;
  camera: THREE.PerspectiveCamera;
  // The middle of the picture, metres along the street.
  readonly x: number;
  snap(target: WalkTarget, aspect: number): void;
  update(target: WalkTarget, seconds: number, aspect: number): void;
}

export function createWalkCamera(options: { reducedMotion?: boolean } = {}): WalkCamera {
  const lane = createLaneCamera(options);
  const rig = new THREE.Group();
  rig.name = 'walk-rig';
  rig.add(lane.camera);
  let followed = 0;

  const place = (t: WalkTarget) => {
    const near = t.door === null ? 0 : t.near;
    const free = followed - HELD;
    rig.position.set(t.door === null ? free : free + (t.door - lane.x - free) * near, PUSH.y * near, PUSH.z * near);
    rig.updateMatrixWorld(true);
  };
  const held = (t: WalkTarget) => ({ x: HELD, floor: 0, facing: t.facing });

  return {
    rig,
    camera: lane.camera,
    get x() {
      return rig.position.x + lane.x;
    },
    snap(target, aspect) {
      followed = target.x;
      lane.snap(held(target), aspect);
      place(target);
    },
    update(target, seconds, aspect) {
      followed += (target.x - followed) * (1 - Math.exp(-FOLLOW * seconds));
      lane.update(held(target), seconds, aspect);
      place(target);
    },
  };
}
