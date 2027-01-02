import * as THREE from 'three';
import { aimBone } from '../palaisFigures';
import type { LoungeVideoKind } from '@lodgy/shared';

// Body poses laid over whatever clip is playing. Directions are in the figure's frame: +z its front, +y up, and for an arm or a leg +x is away from the body.

type Way = readonly [number, number, number];

export interface Pose {
  // Upper arm and forearm.
  left?: readonly [Way, Way];
  right?: readonly [Way, Way];
  // Thigh and shin.
  legs?: readonly [Way, Way];
  // Radians: the body turned toward the viewer's right, bent forward, leaning to the figure's right.
  yaw?: number;
  lean?: number;
  side?: number;
  // The head: turned to the figure's left, chin down, tipped to the figure's right.
  turn?: number;
  nod?: number;
  tip?: number;
  // 0 to 1: knees bent.
  crouch?: number;
}

const HIP: readonly [Way, Way] = [[0.75, -0.65, -0.15], [-0.75, -0.62, 0.2]];
const both = (arm: readonly [Way, Way]) => ({ left: arm, right: arm });

export const LOUNGE_POSE_SHAPES: Readonly<Record<LoungeVideoKind, readonly [Pose, Pose, Pose]>> = {
  sartorial: [
    { left: [[0.95, -0.2, 0.25], [0.35, 0.8, 0.45]], right: [[0.05, -0.55, 0.82], [-0.95, 0.15, 0.55]], turn: 0.75, nod: 0.2, yaw: -0.25 },
    { ...both([[0.85, -0.52, 0.05], [-0.6, 0.6, 0.55]]), lean: -0.14, nod: -0.18 },
    { right: [[0.8, 0.55, -0.1], [-0.72, 0.55, -0.42]], left: HIP, yaw: 1.15, turn: -0.95, nod: -0.15, side: 0.06 },
  ],
  buffet: [
    { right: [[0.3, -0.72, 0.62], [-0.55, 0.82, 0.2]], left: [[0.15, -0.8, 0.58], [-0.62, -0.02, 0.8]], lean: 0.28, nod: 0.2, yaw: 0.5 },
    { right: [[0.92, -0.35, 0.2], [0.25, 0.95, 0.15]], left: [[0.3, -0.75, 0.6], [-0.85, 0.3, 0.45]], turn: -0.5 },
    { right: [[0.95, -0.12, 0.3], [0.72, 0.6, 0.35]], left: HIP, side: -0.34, lean: 0.2, tip: 0.3 },
  ],
  card: [
    { ...both([[0.12, -0.72, 0.68], [-0.28, -0.42, 0.87]]), lean: 0.5, nod: -0.25, crouch: 1, yaw: 0.35 },
    { ...both([[0.5, 0.72, 0.45], [-0.45, 0.88, 0.12]]), lean: -0.14, crouch: 0.5, nod: -0.2 },
    { ...both([[0.22, -0.92, 0.3], [-0.5, 0.25, 0.83]]), crouch: 0.3, yaw: -0.75 },
  ],
  guide: [
    { right: [[1, 0.18, 0.18], [1, 0.22, 0.2]], left: HIP, turn: -0.8, yaw: 0.15 },
    { right: [[0.45, -0.5, 0.74], [-0.75, 0.66, 0.12]], left: [[0.2, -0.9, -0.38], [-0.75, -0.45, -0.45]], lean: 0.42, side: -0.22, crouch: 0.4, yaw: 0.75, turn: -0.6 },
    { ...both([[0.55, -0.72, 0.42], [0.42, 0.66, 0.62]]), lean: -0.08 },
  ],
  review: [
    { ...both([[0.1, -0.98, 0.28], [0.02, -0.98, 0.2]]), lean: 0.5, nod: 0.55, crouch: 0.3, yaw: 0.9 },
    { right: [[0.42, 0.9, 0.1], [0.08, 1, 0.12]], left: HIP, nod: -0.25, turn: -0.3 },
    { ...both([[0.45, -0.9, 0], [0.9, 0.22, 0.38]]), tip: 0.32, nod: -0.05 },
  ],
};

export const POSE_CARRY_CARD: Pose = { ...both([[0.16, -0.97, 0.2], [-0.3, -0.62, 0.72]]), lean: 0.12, crouch: 0.22 };
export const POSE_FILM: Pose = { ...both([[0.2, -0.45, 0.87], [-0.3, 0.55, 0.78]]) };
export const POSE_HOLD_LIGHT: Pose = { right: [[0.25, -0.85, 0.45], [-0.25, 0.1, 0.96]], left: [[0.1, -0.75, 0.65], [-0.75, 0.3, 0.6]] };
// Both hands on the trolley's bars, in front at the hips.
export const POSE_PUSH: Pose = { ...both([[0.08, -0.78, 0.62], [-0.05, 0.36, 0.93]]), lean: 0.1 };
export const POSE_WAG: Pose = { right: [[0.55, -0.2, 0.8], [-0.05, 0.95, 0.3]], left: HIP, side: 0.34, lean: 0.25, nod: -0.05 };
export const POSE_SLIDING: Pose = { ...both([[0.9, 0.35, -0.1], [0.6, 0.75, 0.2]]), lean: -0.3, legs: [[0.18, -0.3, 0.95], [0.08, -0.25, 0.97]] };
export const POSE_SLUMPED: Pose = { ...both([[0.5, -0.8, -0.2], [0.35, -0.9, 0.25]]), lean: -0.2, side: -0.12, nod: 0.3, legs: [[0.2, -0.05, 0.98], [0.12, -0.12, 0.99]] };

const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const BONES = ['pelvis', 'spine_01', 'spine_02', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'] as const;
type BoneName = (typeof BONES)[number];
// Metres at the file's size: a thigh and a shin.
const LEG = 0.42;

export interface Poser {
  // Put back before the animator moves the figure again.
  restore(): void;
  // Eases toward the pose (or none); returns how far the hips drop, metres.
  apply(pose: Pose | null, seconds: number): number;
  // The turn of the whole body that the pose asks for, eased.
  readonly yaw: number;
  world(bone: 'hand_l' | 'hand_r' | 'Head' | 'pelvis', target: THREE.Vector3): THREE.Vector3;
}

const want = new THREE.Vector3();
const facing = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const own = new THREE.Quaternion();
const parent = new THREE.Quaternion();

// `human` is the root of a figure's skeleton, in the file's frame; `scale` its size in the world.
export function createPoser(human: THREE.Object3D, scale: number): Poser {
  const bones = new Map<BoneName, THREE.Bone>();
  for (const name of BONES) {
    const found = human.getObjectByName(name);
    if (found) bones.set(name, found as THREE.Bone);
  }
  const saved = new Map<THREE.Bone, THREE.Quaternion>();
  const limb = () => ({ weight: 0, upper: new THREE.Vector3(0, -1, 0), fore: new THREE.Vector3(0, -1, 0) });
  type Limb = ReturnType<typeof limb>;
  const now = { arms: [limb(), limb()], legs: limb(), yaw: 0, lean: 0, side: 0, turn: 0, nod: 0, tip: 0, crouch: 0 };

  const keep = (bone: THREE.Bone) => {
    if (!saved.has(bone)) saved.set(bone, bone.quaternion.clone());
  };
  // Turns a bone about an axis of the figure.
  const twist = (name: BoneName, axis: THREE.Vector3, angle: number) => {
    const bone = bones.get(name);
    if (!bone || Math.abs(angle) < 1e-3) return;
    keep(bone);
    bone.updateWorldMatrix(true, false);
    spin.setFromAxisAngle(want.copy(axis).applyQuaternion(facing), angle);
    bone.getWorldQuaternion(own).premultiply(spin);
    bone.quaternion.copy(own.premultiply(bone.parent!.getWorldQuaternion(parent).invert()));
    bone.updateMatrixWorld(true);
  };
  const way = new THREE.Vector3();
  const aim = (from: BoneName, to: BoneName, towards: THREE.Vector3, sign: number, weight: number) => {
    const bone = bones.get(from);
    const tip = bones.get(to);
    if (!bone || !tip) return;
    keep(bone);
    aimBone(bone, tip, way.set(towards.x * sign, towards.y, towards.z).applyQuaternion(facing), weight);
  };
  const ease = (part: Limb, wanted: readonly [Way, Way] | undefined, k: number) => {
    if (wanted) {
      const first = part.weight < 0.02;
      part.upper.lerp(want.set(...wanted[0]).normalize(), first ? 1 : k);
      part.fore.lerp(want.set(...wanted[1]).normalize(), first ? 1 : k);
    }
    part.weight += ((wanted ? 1 : 0) - part.weight) * k;
  };
  const thighWay = new THREE.Vector3();
  const shinWay = new THREE.Vector3();

  return {
    restore() {
      for (const [bone, q] of saved) bone.quaternion.copy(q);
      saved.clear();
    },
    apply(pose, seconds) {
      const k = 1 - Math.exp(-14 * seconds);
      ease(now.arms[0]!, pose?.left, k);
      ease(now.arms[1]!, pose?.right, k);
      ease(now.legs, pose?.legs, k);
      for (const key of ['yaw', 'lean', 'side', 'turn', 'nod', 'tip', 'crouch'] as const) now[key] += ((pose?.[key] ?? 0) - now[key]) * k;
      human.updateWorldMatrix(true, true);
      human.getWorldQuaternion(facing);
      twist('spine_01', AXIS.x, now.lean * 0.6);
      twist('spine_02', AXIS.x, now.lean * 0.4);
      twist('spine_01', AXIS.z, now.side);
      const sides = [['upperarm_l', 'lowerarm_l', 'hand_l', 1], ['upperarm_r', 'lowerarm_r', 'hand_r', -1]] as const;
      sides.forEach(([up, low, hand, sign], i) => {
        const arm = now.arms[i]!;
        if (arm.weight < 0.02) return;
        aim(up, low, arm.upper, sign, arm.weight);
        aim(low, hand, arm.fore, sign, arm.weight);
      });
      twist('neck_01', AXIS.y, now.turn * 0.4);
      twist('Head', AXIS.y, now.turn * 0.6);
      twist('Head', AXIS.x, now.nod);
      twist('Head', AXIS.z, now.tip);
      let drop = 0;
      const legs = [['thigh_l', 'calf_l', 'foot_l', 1], ['thigh_r', 'calf_r', 'foot_r', -1]] as const;
      if (now.legs.weight > 0.02) {
        for (const [thigh, shin, foot, sign] of legs) {
          aim(thigh, shin, now.legs.upper, sign, now.legs.weight);
          aim(shin, foot, now.legs.fore, sign, now.legs.weight);
        }
      } else if (now.crouch > 0.02) {
        const [a, b] = [now.crouch * 0.95, now.crouch * 0.85];
        thighWay.set(0.12, -Math.cos(a), Math.sin(a));
        shinWay.set(0.02, -Math.cos(b), -Math.sin(b));
        for (const [thigh, shin, foot, sign] of legs) {
          aim(thigh, shin, thighWay, sign, 1);
          aim(shin, foot, shinWay, sign, 1);
          twist(foot, AXIS.x, b * 0.9);
        }
        drop = LEG * scale * (2 - Math.cos(a) - Math.cos(b));
      }
      return drop;
    },
    get yaw() {
      return now.yaw;
    },
    world(name, target) {
      const bone = bones.get(name);
      if (!bone) return target.setFromMatrixPosition(human.matrixWorld);
      bone.updateWorldMatrix(true, false);
      return target.setFromMatrixPosition(bone.matrixWorld);
    },
  };
}
