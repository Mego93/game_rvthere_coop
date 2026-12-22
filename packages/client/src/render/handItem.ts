import * as THREE from 'three';
import { posedHand } from './humanRig';
import { MELEE_STRIKE, type ClipName } from './humanMotion';

// The point of the model the hand holds, as fractions of its box (x is always the middle): the pistol's grip, the knives' handles and a hand's width up the driver's shaft.
export const GRIPS = { gun: { y: 0.45, z: 0.12 }, knife: { y: 0.47, z: 0.2 }, karambit: { y: 0.72, z: 0.38 }, driver: { y: 0.5, z: 0.11 } } as const;
// A little over life size, so that they read at the game's distances.
export const HELD_SCALE = { gun: 0.8, knife: 1.2, karambit: 1.5, driver: 1 } as const;
export type GripKind = keyof typeof GRIPS;

// The moment each item is set by, and where the model's +z (muzzle, blade, club head) points then, in the figure's frame (+Z front).
export const HOLDS: Record<GripKind, { clip: ClipName; seconds: number; direction: readonly [number, number, number] }> = {
  gun: { clip: 'aim', seconds: 0, direction: [0, 0, 1] },
  knife: { clip: 'melee', seconds: MELEE_STRIKE, direction: [0, 0, 1] },
  karambit: { clip: 'melee', seconds: MELEE_STRIKE, direction: [0, 0, 1] },
  // Down and a little forward, to the ball on the ground at address.
  driver: { clip: 'golfSwing', seconds: 0, direction: [0, -0.91, 0.41] },
};

// Puts a model in the right hand of a figure whose hand bone is in its rest pose; the model's +y is up.
export function holdInRightHand(hand: THREE.Object3D, model: THREE.Object3D, grip: GripKind): THREE.Group {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const at = GRIPS[grip];
  const point = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + size.y * at.y, box.min.z + size.z * at.z);
  const wrapper = new THREE.Group();
  wrapper.name = `held-${grip}`;
  hand.updateWorldMatrix(true, false);
  // The bone's units are not metres (the figure is scaled).
  wrapper.scale.setScalar(HELD_SCALE[grip] / new THREE.Vector3().setFromMatrixScale(hand.matrixWorld).x);
  // In the palm, towards the knuckle of the middle finger.
  const finger = hand.children.find((child) => child.name === 'middle_01_r');
  if (finger) wrapper.position.copy(finger.position).multiplyScalar(0.75);
  const hold = HOLDS[grip];
  const posed = posedHand(hold.clip, hold.seconds);
  if (posed) {
    const wanted = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...hold.direction).normalize());
    wrapper.quaternion.copy(posed.rotation).invert().multiply(wanted);
  }
  model.position.sub(point);
  wrapper.add(model);
  hand.add(wrapper);
  return wrapper;
}
