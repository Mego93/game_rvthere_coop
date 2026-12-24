import { EMOTE_SECONDS, type Emote } from '@lodgy/shared';
import * as THREE from 'three';
import { EMOTE_NODES, emotePose, emoteWeight, type PoseNode } from './emotePose';
import type { ClipName } from './humanMotion';

export type HumanBone = 'hips' | 'spine' | 'neck' | 'head' | 'handRight' | 'handLeft' | 'upperArmLeft' | 'upperArmRight' | 'lowerArmLeft' | 'lowerArmRight';

export interface AnimatedHuman {
  root: THREE.Object3D;
  bones: Record<HumanBone, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  actions: Map<ClipName, THREE.AnimationAction>;
}

export interface AnimatorMotion {
  base: ClipName;
  upper?: ClipName | null;
  rate?: number;
  // Plays once and holds its last frame.
  once?: boolean;
  // Seconds the whole clip is fitted into.
  duration?: number;
  // Where in the clip to stand, 0..1, instead of playing it by time.
  phase?: number;
}

export interface Animator {
  // `now` is the clock `emote` was given; without it the animator counts `seconds` from the emote's start.
  update(motion: AnimatorMotion, seconds: number, now?: number): void;
  // `from` starts the clip that many seconds in.
  playOnce(clip: ClipName, from?: number): void;
  // Ends a whole-body playOnce early; the motion's clip fades back in.
  stopOnce(clip: ClipName): void;
  // Extra turns over the playing clip, radians about the side axis (negative raises); null ends them.
  bend(turns: { arms: number; spine: number } | null): void;
  // null stops a running emote.
  emote(emote: Emote | null, now: number): void;
}

const FADE_SECONDS = 0.15;
const AIRBORNE_SECONDS = 0.12;
const UPPER_ONCE: readonly ClipName[] = ['shoot', 'aim', 'consume'];
// kneelFix starts standing and ends standing: it kneels once, then loops this part while it is asked for.
export const KNEEL_LOOP = { from: 1, to: 4.2 } as const;

// Radians about the character's side axis, negative raising, that stand the hunched idle clip up: level eyes and a straighter chest.
// With the gun up the arms hang from the chest, so only the neck and head move.
const degrees = (value: number) => (value * Math.PI) / 180;
const POSTURE = {
  chest: { idle: degrees(-7), aim: 0 },
  neck: { idle: degrees(-3), aim: degrees(-7) },
  head: { idle: degrees(-3), aim: degrees(-11) },
} as const;

// One clip as it plays: its lower and upper body halves, kept at one time.
interface Channel {
  lower: THREE.AnimationAction;
  upper: THREE.AnimationAction;
  duration: number;
  time: number;
  speed: number;
  loop: boolean;
  // Seconds looped once reached; without it a looping clip loops whole.
  span?: { from: number; to: number };
}

// Weights of one layer, always summing to 1 once it has a clip.
type Weights = Map<Channel, number>;

function fade(weights: Weights, target: Channel, step: number): void {
  if (weights.size === 0) {
    weights.set(target, 1);
    return;
  }
  const before = weights.get(target) ?? 0;
  const after = Math.min(1, before + step);
  const scale = before < 1 ? (1 - after) / (1 - before) : 0;
  for (const [channel, weight] of weights) {
    if (channel === target) continue;
    const next = weight * scale;
    if (next > 1e-6) weights.set(channel, next);
    else weights.delete(channel);
  }
  weights.set(target, after);
}

const ARM_NODES: Partial<Record<PoseNode, readonly [HumanBone, HumanBone]>> = {
  'arm-left': ['upperArmLeft', 'lowerArmLeft'],
  'arm-right': ['upperArmRight', 'lowerArmRight'],
};

export function createAnimator(human: AnimatedHuman): Animator {
  const { root, bones, mixer, actions } = human;

  const upperBones = new Set<string>();
  bones.spine.traverse((node) => upperBones.add(node.name));

  // Rest rotations in the root's frame, read before the mixer has posed anything.
  root.updateMatrixWorld(true);
  const rootInverse = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const inRoot = (node: THREE.Object3D) => rootInverse.clone().multiply(node.getWorldQuaternion(new THREE.Quaternion()));
  const at = (node: THREE.Object3D) => root.worldToLocal(node.getWorldPosition(new THREE.Vector3()));

  // The character's frame (+Y up, +Z front), found from the arms so that any turn of the model is allowed.
  const up = new THREE.Vector3(0, 1, 0);
  const side = at(bones.upperArmLeft).sub(at(bones.upperArmRight)).setY(0).normalize();
  const frame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up)));
  const frameInverse = frame.clone().invert();
  const hanging = new THREE.Vector3(0, -1, 0).applyQuaternion(frame);

  // For each posed bone: its rest rotation with the arm hung down (the old model's zero), and its parent's rest.
  const zero = (bone: THREE.Bone, to?: THREE.Bone) => {
    const rest = inRoot(bone);
    if (to) rest.premultiply(new THREE.Quaternion().setFromUnitVectors(at(to).sub(at(bone)).normalize(), hanging));
    return { bone, rest, parentInverse: inRoot(bone.parent!).invert() };
  };
  const poseZero = {
    head: zero(bones.head),
    'arm-left': zero(bones.upperArmLeft, bones.lowerArmLeft),
    'arm-right': zero(bones.upperArmRight, bones.lowerArmRight),
  };
  const restLocal = new Map<THREE.Bone, THREE.Quaternion>(
    [bones.lowerArmLeft, bones.lowerArmRight].map((bone) => [bone, bone.quaternion.clone()]),
  );

  const chest = bones.neck.parent !== bones.spine ? (bones.neck.parent as THREE.Bone) : null;
  const posture = ([[chest, POSTURE.chest], [bones.neck, POSTURE.neck], [bones.head, POSTURE.head]] as const).flatMap(([bone, angle]) =>
    bone ? [{ bone, angle, axis: side.clone().applyQuaternion(inRoot(bone).invert()), saved: new THREE.Quaternion(), applied: false }] : [],
  );
  const offset = new THREE.Quaternion();

  const bendable = (['upperArmLeft', 'upperArmRight', 'spine'] as const).map((name) => ({
    part: name === 'spine' ? ('spine' as const) : ('arms' as const),
    bone: bones[name],
    axis: side.clone().applyQuaternion(inRoot(bones[name].parent!).invert()),
    saved: new THREE.Quaternion(),
    applied: false,
  }));
  let bent: { arms: number; spine: number } | null = null;

  const channels = new Map<string, Channel | null>();
  const channel = (name: ClipName, once: boolean): Channel | null => {
    const key = once ? `${name}!` : name;
    let found = channels.get(key);
    if (found !== undefined) return found;
    const clip = actions.get(name)?.getClip();
    found = null;
    if (clip) {
      const half = (part: 'lower' | 'upper') => {
        const tracks = clip.tracks.filter((track) => upperBones.has(THREE.PropertyBinding.parseTrackName(track.name).nodeName) === (part === 'upper'));
        const action = mixer.clipAction(new THREE.AnimationClip(`${key}:${part}`, clip.duration, tracks));
        action.play();
        action.setEffectiveWeight(0);
        return action;
      };
      found = { lower: half('lower'), upper: half('upper'), duration: clip.duration, time: 0, speed: 1, loop: !once };
      if (name === 'kneelFix' && !once && clip.duration > KNEEL_LOOP.to) found.span = KNEEL_LOOP;
    }
    channels.set(key, found);
    return found;
  };

  const base: Weights = new Map();
  const over: Weights = new Map();
  let overAmount = 0;
  let overTarget: Channel | null = null;
  // A clip asked for by playOnce or by entering `lie`, on the whole body or the upper body.
  let wholeOnce: { name: ClipName; channel: Channel } | null = null;
  let upperOnce: Channel | null = null;
  let requested: ClipName | null = null;
  let requestedFor = 0;
  let previous: ClipName | null = null;
  let running: { emote: Emote; start: number } | null = null;
  let clock = 0;
  // Bones an emote overwrote, with the mixer's own value: the mixer rewrites a bone only when its value changes.
  const overwritten = new Map<THREE.Bone, THREE.Quaternion>();

  const restore = () => {
    for (const [bone, quaternion] of overwritten) bone.quaternion.copy(quaternion);
    overwritten.clear();
    for (const entry of posture) {
      if (entry.applied) entry.bone.quaternion.copy(entry.saved);
      entry.applied = false;
    }
    for (const entry of bendable) {
      if (entry.applied) entry.bone.quaternion.copy(entry.saved);
      entry.applied = false;
    }
  };

  // `idle` and `aim` are how much of the pose is the idle clip, without and with the gun up.
  const stand = (idle: number, aim: number) => {
    for (const entry of posture) {
      const angle = entry.angle.idle * idle + entry.angle.aim * aim;
      if (angle === 0) continue;
      entry.saved.copy(entry.bone.quaternion);
      entry.applied = true;
      entry.bone.quaternion.multiply(offset.setFromAxisAngle(entry.axis, angle));
    }
  };

  const startOnce = (name: ClipName): Channel | null => {
    const found = channel(name, true);
    if (found) found.time = 0;
    return found;
  };

  const overwrite = (bone: THREE.Bone, target: THREE.Quaternion, weight: number) => {
    overwritten.set(bone, bone.quaternion.clone());
    bone.quaternion.slerp(target, weight);
  };

  const euler = new THREE.Euler();
  const applyEmote = (emote: Emote, t: number, weight: number) => {
    const pose = emotePose(emote, t);
    for (const node of EMOTE_NODES[emote]) {
      if (node === 'torso') continue;
      const { bone, rest, parentInverse } = poseZero[node];
      const { x, y, z } = pose[node];
      const turn = frame.clone().multiply(new THREE.Quaternion().setFromEuler(euler.set(x, y, z))).multiply(frameInverse);
      overwrite(bone, parentInverse.clone().multiply(turn).multiply(rest), weight);
      // The old arm is one straight piece.
      const lower = ARM_NODES[node] && bones[ARM_NODES[node][1]];
      if (lower) overwrite(lower, restLocal.get(lower)!, weight);
    }
  };

  return {
    playOnce(name, from = 0) {
      const found = startOnce(name);
      if (!found) return;
      found.time = from;
      if (UPPER_ONCE.includes(name)) upperOnce = found;
      else wholeOnce = { name, channel: found };
    },

    stopOnce(name) {
      if (wholeOnce?.name === name) wholeOnce = null;
    },

    bend(turns) {
      bent = turns;
    },

    emote(emote, now) {
      running = emote === null ? null : { emote, start: now };
      clock = now;
    },

    update(motion, seconds, now) {
      restore();
      const step = seconds / FADE_SECONDS;

      if (motion.base !== requested) {
        requested = motion.base;
        requestedFor = 0;
      }
      requestedFor += seconds;
      // A hop shorter than AIRBORNE_SECONDS keeps the clip from before it.
      const name = motion.base === 'jumpLoop' && previous !== null && requestedFor <= AIRBORNE_SECONDS ? previous : motion.base;

      if (name !== previous) {
        if (name === 'lie') {
          const fall = previous !== null && previous !== 'knockback' && previous !== 'death' ? startOnce('death') : null;
          wholeOnce = fall ? { name: 'death', channel: fall } : null;
        } else if (previous === 'lie' && wholeOnce?.name === 'death') {
          wholeOnce = null;
        }
      }

      const wanted = channel(name, motion.once === true);
      if (wanted) {
        if (name !== previous && (motion.once === true || !base.has(wanted))) wanted.time = 0;
        wanted.speed = motion.duration !== undefined ? wanted.duration / motion.duration : (motion.rate ?? 1);
      }
      previous = name;
      const target = wholeOnce?.channel ?? wanted;
      if (target) fade(base, target, step);

      const upperName = wholeOnce ? null : (motion.upper ?? null);
      const upperTarget = wholeOnce ? null : (upperOnce ?? (upperName ? channel(upperName, false) : null));
      if (upperTarget) {
        if (overAmount === 0) over.clear();
        if (upperTarget !== overTarget && !over.has(upperTarget)) upperTarget.time = 0;
        fade(over, upperTarget, step);
      }
      overTarget = upperTarget;
      overAmount = upperTarget ? Math.min(1, overAmount + step) : Math.max(0, overAmount - step);

      let emoteBlend = 0;
      let emoteTime = 0;
      if (running) {
        clock = now ?? clock + seconds;
        emoteTime = clock - running.start;
        if (emoteTime >= EMOTE_SECONDS) running = null;
        else emoteBlend = emoteWeight(emoteTime);
      }
      const dance = running?.emote === 'dance' ? channel('dance', false) : null;
      const danceWeight = dance ? emoteBlend : 0;

      for (const found of channels.values()) {
        if (!found) continue;
        let lower = (base.get(found) ?? 0) * (1 - danceWeight);
        let upper = (base.get(found) ?? 0) * (1 - overAmount) * (1 - danceWeight) + (over.get(found) ?? 0) * overAmount * (1 - danceWeight);
        if (found === dance) {
          lower += danceWeight;
          upper += danceWeight;
          found.time = emoteTime % found.duration;
        } else if (lower > 0 || upper > 0) {
          const speed = found === upperOnce ? 1 : found.speed;
          const time = found.time + seconds * speed;
          const span = found.span;
          if (span && time > span.to) found.time = span.from + ((time - span.from) % (span.to - span.from));
          else found.time = found.loop ? time % found.duration : Math.min(found.duration, time);
          if (found === wanted && motion.phase !== undefined) found.time = motion.phase * found.duration;
        }
        found.lower.setEffectiveWeight(lower).time = found.time;
        found.upper.setEffectiveWeight(upper).time = found.time;
      }
      mixer.update(0);

      const idle = channels.get('idle');
      const standing = idle ? (base.get(idle) ?? 0) * (1 - danceWeight) : 0;
      if (standing > 0) {
        const aim = channels.get('aim');
        const shot = channels.get('shoot!');
        const armed = (aim ? (over.get(aim) ?? 0) : 0) + (shot ? (over.get(shot) ?? 0) : 0);
        stand(standing * (1 - overAmount), standing * armed * overAmount);
      }

      if (running && running.emote !== 'dance' && emoteBlend > 0) applyEmote(running.emote, emoteTime, emoteBlend);

      if (bent) {
        for (const entry of bendable) {
          entry.saved.copy(entry.bone.quaternion);
          entry.applied = true;
          // Turned in the parent's frame, so the clip's own pose is carried with it.
          entry.bone.quaternion.premultiply(offset.setFromAxisAngle(entry.axis, bent[entry.part]));
        }
      }

      if (wholeOnce && wholeOnce.channel.time >= wholeOnce.channel.duration) wholeOnce = null;
      if (upperOnce && upperOnce.time >= upperOnce.duration) upperOnce = null;
    },
  };
}
