import { EMOTE_SECONDS } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { KNEEL_LOOP, createAnimator, type AnimatedHuman, type HumanBone } from './humanAnimator';
import type { ClipName } from './humanMotion';

const Z = new THREE.Vector3(0, 0, 1);

// A skeleton with front +Z (right hand at -X), a T-pose, and bone axes turned so local Eulers differ from the character's frame.
function skeleton(turn = 0) {
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.rotation.y = turn;
  root.add(holder);
  const all = {} as Record<string, THREE.Bone>;
  const bone = (name: string, parent: THREE.Object3D, world: [number, number, number], axes = new THREE.Quaternion()) => {
    const b = new THREE.Bone();
    b.name = name;
    holder.updateMatrixWorld(true);
    parent.add(b);
    b.position.copy(parent.worldToLocal(holder.localToWorld(new THREE.Vector3(...world))));
    b.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(holder.getWorldQuaternion(new THREE.Quaternion())).multiply(axes));
    b.updateMatrixWorld(true);
    all[name] = b;
    return b;
  };
  const turned = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const hips = bone('pelvis', holder, [0, 1, 0], turned(1.2, 0, 0));
  bone('thigh_r', hips, [-0.1, 0.9, 0], turned(Math.PI, 0, 0));
  const spine = bone('spine_01', hips, [0, 1.2, 0], turned(0.3, 0, 0));
  const neck = bone('neck_01', spine, [0, 1.5, 0]);
  bone('Head', neck, [0, 1.6, 0], turned(0, 1, 0));
  for (const [side, sign] of [['r', -1], ['l', 1]] as const) {
    const upper = bone(`upperarm_${side}`, spine, [0.2 * sign, 1.4, 0], turned(0.4, 0, (-sign * Math.PI) / 2));
    const lower = bone(`lowerarm_${side}`, upper, [0.5 * sign, 1.4, 0], turned(0, 0.5, (-sign * Math.PI) / 2));
    bone(`hand_${side}`, lower, [0.8 * sign, 1.4, 0]);
  }
  const bones: Record<HumanBone, THREE.Bone> = {
    hips, spine, neck, head: all.Head!, handRight: all.hand_r!, handLeft: all.hand_l!,
    upperArmLeft: all.upperarm_l!, upperArmRight: all.upperarm_r!, lowerArmLeft: all.lowerarm_l!, lowerArmRight: all.lowerarm_r!,
  };
  return { root, all, bones };
}

const CLIPS: ClipName[] = ['idle', 'walk', 'jog', 'jumpLoop', 'aim', 'shoot', 'consume', 'getUp', 'death', 'lie', 'knockback', 'melee', 'dance', 'golfSwing'];
const LENGTH = 2;

// Each clip turns every bone about Z by its own angle, ramping from `angle` at 0 to `angle + 0.2` at the end, so the pose tells which clips are mixed.
const angleOf = (name: ClipName) => 0.05 * CLIPS.indexOf(name);

function human(turn = 0) {
  const { root, all, bones } = skeleton(turn);
  const rest = Object.fromEntries(Object.entries(all).map(([name, b]) => [name, b.quaternion.clone()]));
  const actions = new Map<ClipName, THREE.AnimationAction>();
  const mixer = new THREE.AnimationMixer(root);
  for (const name of CLIPS) {
    const tracks = Object.entries(all).map(([bone]) => {
      const at = (angle: number) => rest[bone]!.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, angle)).toArray();
      return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, LENGTH], [...at(angleOf(name)), ...at(angleOf(name) + 0.2)]);
    });
    actions.set(name, mixer.clipAction(new THREE.AnimationClip(name, LENGTH, tracks)));
  }
  const figure: AnimatedHuman = { root, bones, mixer, actions };
  const angle = (bone: string) => {
    const q = rest[bone]!.clone().invert().multiply(all[bone]!.quaternion);
    return 2 * Math.atan2(q.z, q.w);
  };
  return { figure, all, rest, angle, animator: createAnimator(figure) };
}

const run = (animator: ReturnType<typeof createAnimator>, motion: Parameters<ReturnType<typeof createAnimator>['update']>[0], seconds: number, step = 0.05) => {
  for (let t = 0; t < seconds - 1e-9; t += step) animator.update(motion, Math.min(step, seconds - t));
};
const still = (base: ClipName, upper: ClipName | null = null) => ({ base, upper, rate: 0 });

describe('humanAnimator', () => {
  test('the first update shows the base at once', () => {
    const h = human();
    h.animator.update(still('walk'), 0);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('walk'), 3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('walk'), 3);
  });

  test('a cross-fade takes 0.15 s and its weights sum to 1', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    h.animator.update(still('walk'), 0.075);
    expect(h.angle('pelvis')).toBeCloseTo((angleOf('idle') + angleOf('walk')) / 2, 3);
    // A third clip joins mid-fade: a sum other than 1 would pull the bone outside the clips' range.
    h.animator.update(still('jog'), 0.075);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('jog') / 2 + (angleOf('idle') + angleOf('walk')) / 4, 3);
    run(h.animator, still('jog'), 0.1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('jog'), 3);
  });

  test('a looping clip advances by its rate', () => {
    const h = human();
    h.animator.update({ base: 'idle', rate: 2 }, 0);
    h.animator.update({ base: 'idle', rate: 2 }, 0.5);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('idle') + 0.1, 3);
  });

  test('phase places the clip and duration fits a once clip into a window', () => {
    const h = human();
    h.animator.update({ base: 'melee', phase: 0.5 }, 0.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('melee') + 0.1, 3);
    const k = human();
    k.animator.update({ base: 'knockback', once: true, duration: 0.4 }, 0);
    k.animator.update({ base: 'knockback', once: true, duration: 0.4 }, 0.2);
    expect(k.angle('pelvis')).toBeCloseTo(angleOf('knockback') + 0.1, 3);
    run(k.animator, { base: 'knockback', once: true, duration: 0.4 }, 1);
    expect(k.angle('pelvis')).toBeCloseTo(angleOf('knockback') + 0.2, 3);
  });

  test('upper clips leave the legs and hips alone', () => {
    const h = human();
    h.animator.update(still('walk'), 0);
    run(h.animator, still('walk', 'aim'), 0.3);
    for (const name of ['pelvis', 'thigh_r']) expect(h.angle(name)).toBeCloseTo(angleOf('walk'), 3);
    for (const name of ['spine_01', 'Head', 'upperarm_r', 'hand_l']) expect(h.angle(name)).toBeCloseTo(angleOf('aim') + 0.03, 3);
    run(h.animator, still('walk'), 0.3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('walk'), 3);
  });

  test('playOnce shoot plays once on the upper body and returns to the base', () => {
    const h = human();
    h.animator.update(still('walk'), 0);
    h.animator.playOnce('shoot');
    run(h.animator, still('walk'), 1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('walk'), 3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('shoot') + 0.1, 2);
    run(h.animator, still('walk'), 1.3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('walk'), 3);
  });

  test('playOnce of a whole-body clip covers base and upper, then returns', () => {
    const h = human();
    h.animator.update(still('golfSwing'), 0);
    h.animator.playOnce('golfSwing');
    run(h.animator, still('golfSwing'), 1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('golfSwing') + 0.1, 2);
    run(h.animator, still('golfSwing'), 1.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('golfSwing'), 3);
    h.animator.playOnce('getUp');
    run(h.animator, still('idle', 'aim'), 1);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('getUp') + 0.1, 2);
    run(h.animator, still('idle'), 1.3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('idle'), 3);
  });

  test('getUp asked before the motion has left lie is kept', () => {
    const h = human();
    h.animator.update(still('lie'), 0);
    h.animator.playOnce('getUp');
    run(h.animator, still('lie'), 0.1);
    run(h.animator, still('idle'), 0.9);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('getUp') + 0.1, 2);
  });

  test('rule 2: lie is entered through death, but not after a knockback or on the first sight', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    run(h.animator, still('lie'), 1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('death') + 0.1, 2);
    run(h.animator, still('lie'), 1.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('lie'), 3);
    const k = human();
    k.animator.update({ base: 'knockback', once: true }, 0);
    run(k.animator, still('lie'), 0.3);
    expect(k.angle('pelvis')).toBeCloseTo(angleOf('lie'), 3);
    const first = human();
    first.animator.update(still('lie'), 0);
    expect(first.angle('pelvis')).toBeCloseTo(angleOf('lie'), 3);
  });

  test('a revive before death ends drops it', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    run(h.animator, still('lie'), 0.5);
    run(h.animator, still('idle'), 0.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('idle'), 3);
  });

  test('rule 2: jumpLoop only after more than 0.12 s off the ground', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    run(h.animator, still('jumpLoop'), 0.1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('idle'), 3);
    run(h.animator, still('idle'), 0.1);
    run(h.animator, still('jumpLoop'), 0.1);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('idle'), 3);
    run(h.animator, still('jumpLoop'), 0.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('jumpLoop'), 3);
  });

  test('a clip missing from the file keeps the pose', () => {
    const h = human();
    h.animator.update(still('walk'), 0);
    run(h.animator, still('slide', 'carry'), 0.3);
    h.animator.playOnce('jumpLand');
    run(h.animator, still('slide'), 0.3);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('walk'), 3);
    expect(h.angle('spine_01')).toBeCloseTo(angleOf('walk'), 3);
  });

  test('rule 7: dance plays its clip with the emote ramp, then the base returns', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    h.animator.emote('dance', 10);
    h.animator.update(still('idle'), 0.1);
    expect(h.angle('pelvis')).toBeGreaterThan(angleOf('idle') + 0.1);
    expect(h.angle('pelvis')).toBeLessThan(angleOf('dance'));
    run(h.animator, still('idle'), 0.9);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('dance') + 0.1, 2);
    run(h.animator, still('idle'), EMOTE_SECONDS);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('idle'), 3);
  });

  // The direction from a bone to its child in the character's frame (+Z front).
  const along = (h: ReturnType<typeof human>, from: string, to: string, turn: number) => {
    h.figure.root.updateMatrixWorld(true);
    return h.all[to]!.getWorldPosition(new THREE.Vector3()).sub(h.all[from]!.getWorldPosition(new THREE.Vector3())).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn).normalize();
  };

  test.each([0, Math.PI])('rule 7: sixSeven, dab and wave move the arms in the character frame (model turned %f)', (turn) => {
    const pose = (emote: 'sixSeven' | 'dab' | 'wave', t: number) => {
      const h = human(turn);
      // The idle clip starts at angle 0, so the spine stays at rest under the arms.
      h.animator.update(still('idle'), 0);
      h.animator.emote(emote, 0);
      h.animator.update(still('idle'), 0, t);
      return h;
    };
    const down = new THREE.Vector3(0, -1, 0);
    const expected = (x: number, z: number) => down.clone().applyEuler(new THREE.Euler(x, 0, z));
    // sixSeven at t = 0.5: both arms at x -1.4, pointing forward.
    let h = pose('sixSeven', 0.5);
    for (const side of ['r', 'l']) {
      expect(along(h, `upperarm_${side}`, `lowerarm_${side}`, turn).distanceTo(expected(-1.4, 0))).toBeLessThan(1e-3);
      expect(along(h, `lowerarm_${side}`, `hand_${side}`, turn).z).toBeGreaterThan(0.9);
    }
    h = pose('dab', 0.5);
    expect(along(h, 'upperarm_l', 'lowerarm_l', turn).distanceTo(expected(-1.7, 0.7))).toBeLessThan(1e-3);
    expect(along(h, 'upperarm_r', 'lowerarm_r', turn).distanceTo(expected(0, -2.3))).toBeLessThan(1e-3);
    // wave at t = 0.5: the right arm up and outward (-X), the left untouched.
    h = pose('wave', 0.5);
    const arm = along(h, 'upperarm_r', 'lowerarm_r', turn);
    expect(arm.distanceTo(expected(0, -2.6))).toBeLessThan(1e-3);
    expect(arm.y).toBeGreaterThan(0.5);
    expect(arm.x).toBeLessThan(0);
    expect(h.angle('upperarm_l')).toBeCloseTo(angleOf('idle'), 3);
    expect(h.angle('thigh_r')).toBeCloseTo(angleOf('idle'), 3);
  });

  test('rule 7: emotes ramp in and restore the clip pose', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    const restArm = h.all.upperarm_r!.quaternion.clone();
    const restHead = h.all.Head!.quaternion.clone();
    h.animator.emote('dab', 0);
    h.animator.update(still('idle'), 0.1);
    const half = h.all.upperarm_r!.quaternion.angleTo(restArm);
    h.animator.update(still('idle'), 0.5);
    const full = h.all.upperarm_r!.quaternion.angleTo(restArm);
    expect(half).toBeCloseTo(full / 2, 3);
    expect(h.all.Head!.quaternion.angleTo(restHead)).toBeGreaterThan(0.3);
    run(h.animator, still('idle'), EMOTE_SECONDS);
    expect(h.all.upperarm_r!.quaternion.angleTo(restArm)).toBeLessThan(1e-3);
    expect(h.all.Head!.quaternion.angleTo(restHead)).toBeLessThan(1e-3);
    h.animator.emote('wave', 100);
    h.animator.update(still('idle'), 0.5);
    h.animator.emote(null, 100.5);
    h.animator.update(still('idle'), 0.05);
    expect(h.all.upperarm_r!.quaternion.angleTo(restArm)).toBeLessThan(1e-3);
  });

  test('two figures animate independently', () => {
    const a = human();
    const b = human();
    a.animator.update(still('idle'), 0);
    b.animator.update(still('jog'), 0);
    expect(a.angle('pelvis')).toBeCloseTo(angleOf('idle'), 3);
    expect(b.angle('pelvis')).toBeCloseTo(angleOf('jog'), 3);
  });

  test('rule 2: kneelFix kneels once and then loops its kneeling part', () => {
    const h = human();
    const tracks = Object.entries(h.all).map(([bone, b]) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 5.2], [
      ...h.rest[bone]!.toArray(),
      ...h.rest[bone]!.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, 0.52)).toArray(),
    ]));
    h.figure.actions.set('kneelFix', h.figure.mixer.clipAction(new THREE.AnimationClip('kneelFix', 5.2, tracks)));
    const animator = createAnimator(h.figure);
    const at = () => h.angle('pelvis') / 0.1;
    animator.update(still('kneelFix'), 0);
    const hold = { base: 'kneelFix' as const, rate: 1 };
    run(animator, hold, KNEEL_LOOP.to - 0.2);
    expect(at()).toBeCloseTo(KNEEL_LOOP.to - 0.2, 2);
    run(animator, hold, 0.5);
    expect(at()).toBeCloseTo(KNEEL_LOOP.from + 0.3, 2);
  });

  test('playOnce can start part of the way into a clip', () => {
    const h = human();
    h.animator.update(still('idle'), 0);
    h.animator.playOnce('golfSwing', 1);
    run(h.animator, still('idle'), 0.5);
    expect(h.angle('pelvis')).toBeCloseTo(angleOf('golfSwing') + 0.15, 2);
  });
});
