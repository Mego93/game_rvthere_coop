import { CHARACTER_IDS, PLAYER_COLOURS, PLAYER_RADIUS, defaultAppearance, type Appearance, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from '../humanAnimator';
import { HUMAN_SCALE, STRIDE_SPEEDS } from '../humanMotion';
import { createHuman, disposeHuman, lookFor, type Human } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import { ENTER_SECONDS, bayX, type WalkView } from '@lodgy/shared';

// The friend and his suitcase. All of it follows from the view, so that a reconnect shows the right thing.

export interface Walker {
  group: THREE.Group;
  update(view: WalkView, seconds: number, now: number, snap: boolean): void;
  dispose(): void;
}

// Turned this far out of the street's line, toward the camera, so that his face shows.
const OPEN = 0.5;
const STOPPED = 1;
const CASE_TINT = [0xc8473e, 0x2f6f8f, 0xd99a2b, 0x4f7d55, 0x7a4f8d, 0x2a9d8f];
const CASE_HEIGHT = 0.72;
const LEAN = 0.6;
// Through the door: how far in he goes, and the seconds it opens, he walks and it closes.
export const INSIDE = -3.6;
const OPENS = [0, 0.7] as const;
const WALKS = [0.35, 2.35] as const;
const CLOSES = [2.4, ENTER_SECONDS - 0.05] as const;

const smooth = (from: number, to: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

// The door and the window above it, 0 to 1.
export function doorState(view: Pick<WalkView, 'phase' | 'phaseSeconds'>): { open: number; light: number } {
  const t = view.phaseSeconds;
  if (view.phase === 'enter') return { open: smooth(...OPENS, t) * (1 - smooth(...CLOSES, t)), light: 0 };
  if (view.phase === 'light') return { open: 0, light: smooth(0.9, 1.25, t) };
  return { open: 0, light: view.phase === 'dark' || view.phase === 'words' || view.phase === 'done' ? 1 : 0 };
}

export function createWalker(me: CharacterId, appearance: Appearance | undefined, game: (key: ModelKey) => THREE.Object3D | null): Walker {
  const group = new THREE.Group();
  group.name = 'walk-people';
  const owned: { dispose(): void }[] = [];
  const order = Math.max(0, CHARACTER_IDS.indexOf(me));

  const body = new THREE.Group();
  body.name = 'walker';
  const human: Human | null = createHuman(lookFor(appearance ?? defaultAppearance(me)));
  const animator: Animator | null = human ? createAnimator(human) : null;
  if (human) body.add(human.root);
  else {
    const plain = new THREE.Mesh(new THREE.CapsuleGeometry(PLAYER_RADIUS * 0.8, 0.75, 4, 12), new THREE.MeshStandardMaterial({ color: PLAYER_COLOURS[order % PLAYER_COLOURS.length] }));
    plain.position.y = 0.72;
    body.add(plain);
    owned.push(plain.geometry, plain.material);
  }

  // The suitcase: its wheels at the origin, its height along +y.
  const bag = new THREE.Group();
  bag.name = 'suitcase';
  const model = game('airport.suitcaseRolling');
  if (model) {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const own = (mesh.material as THREE.MeshStandardMaterial).clone();
      own.userData = {};
      own.color.multiply(new THREE.Color(CASE_TINT[order % CASE_TINT.length]!));
      // A little of its own light, so that the colour reads against the pavement.
      own.emissive?.copy(own.color).multiplyScalar(0.12);
      mesh.material = own;
      owned.push(own);
    });
    const height = new THREE.Box3().setFromObject(model).max.y;
    const fit = new THREE.Group();
    fit.add(model);
    fit.scale.setScalar(CASE_HEIGHT / (height || CASE_HEIGHT));
    bag.add(fit);
  } else {
    const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.3, 4, 10).scale(1, 1, 0.65).translate(0, 0.34, 0), new THREE.MeshStandardMaterial({ color: CASE_TINT[order % CASE_TINT.length] }));
    bag.add(shell);
    owned.push(shell.geometry, shell.material);
  }

  // The pull handle, from the case up to his hand.
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 });
  const bar = new THREE.CylinderGeometry(0.011, 0.011, 1, 6).translate(0, 0.5, 0);
  const grip = new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8).rotateX(Math.PI / 2);
  owned.push(metal, bar, grip);
  const bars = [-0.055, 0.055].map((z) => {
    const mesh = new THREE.Mesh(bar, metal);
    mesh.position.z = z;
    group.add(mesh);
    return mesh;
  });
  const held = new THREE.Mesh(grip, metal);
  held.name = 'grip';
  group.add(held);

  const phone = new THREE.Group();
  phone.name = 'phone';
  const caseGeometry = new THREE.BoxGeometry(0.085, 0.16, 0.014);
  const screenMaterial = new THREE.MeshBasicMaterial({ color: 0xdfeaff, toneMapped: false, fog: false });
  const glowGeometry = new THREE.CircleGeometry(0.22, 20);
  const glowColours: number[] = [];
  for (let i = 0; i < glowGeometry.getAttribute('position').count; i++) glowColours.push(0.62, 0.74, 1, i === 0 ? 0.55 : 0);
  glowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(glowColours, 4));
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const screen = new THREE.Mesh(caseGeometry, screenMaterial);
  const halo = new THREE.Mesh(glowGeometry, glowMaterial);
  halo.position.z = 0.03;
  halo.renderOrder = 5;
  phone.add(screen, halo);
  owned.push(caseGeometry, screenMaterial, glowGeometry, glowMaterial);

  const shadowGeometry = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
  const shadowColours: number[] = [];
  for (let i = 0; i < shadowGeometry.getAttribute('position').count; i++) shadowColours.push(0.08, 0.07, 0.14, i === 0 ? 0.65 : 0);
  shadowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shadowColours, 4));
  const shadowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const shadows = [0, 1].map(() => {
    const mesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
    mesh.renderOrder = 1;
    group.add(mesh);
    return mesh;
  });
  owned.push(shadowGeometry, shadowMaterial);
  group.add(body, bag, phone);

  let yaw = Math.PI / 2 - OPEN;
  let side = 1;
  let trail = 1;
  let still = 0;

  // The mixer only writes what changes, so what is turned by hand is put back before it runs.
  const turned: { bone: THREE.Object3D; was: THREE.Quaternion }[] = [];
  const restore = () => {
    for (const { bone, was } of turned.splice(0).reverse()) bone.quaternion.copy(was);
  };
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const swing = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const parent = new THREE.Quaternion();
  const aim = (bone: THREE.Object3D, child: THREE.Object3D, way: THREE.Vector3, weight: number) => {
    if (weight <= 0) return;
    turned.push({ bone, was: bone.quaternion.clone() });
    bone.updateWorldMatrix(true, true);
    bone.getWorldPosition(from);
    child.getWorldPosition(to).sub(from).normalize();
    swing.setFromUnitVectors(to, way.clone().normalize());
    swing.slerp(new THREE.Quaternion(), 1 - weight);
    bone.getWorldQuaternion(world);
    bone.parent!.getWorldQuaternion(parent).invert();
    bone.quaternion.copy(parent.multiply(swing).multiply(world));
    bone.updateWorldMatrix(false, true);
  };
  const arm = (right: boolean, upper: THREE.Vector3, lower: THREE.Vector3, weight: number) => {
    if (!human) return null;
    const { bones } = human;
    const [a, b, c] = right ? [bones.upperArmRight, bones.lowerArmRight, bones.handRight] : [bones.upperArmLeft, bones.lowerArmLeft, bones.handLeft];
    aim(a, b, upper, weight);
    aim(b, c, lower, weight);
    return c;
  };

  const hand = new THREE.Vector3();
  const wheel = new THREE.Vector3();
  const top = new THREE.Vector3();
  const upright = new THREE.Vector3(0, 1, 0);
  const lean = new THREE.Vector3();

  return {
    group,
    update(view, seconds, now, snap) {
      const { phase, phaseSeconds: t } = view;
      const gone = phase === 'light' || phase === 'dark' || phase === 'words' || phase === 'done';
      group.visible = !gone;
      if (gone) return;
      const entering = phase === 'enter';
      const telling = phase === 'buzz' || phase === 'group';
      const facing = view.facing;
      const moving = phase === 'street' && Math.abs(view.speed) > 0.08;
      const walked = entering ? Math.min(1, Math.max(0, (t - WALKS[0]) / (WALKS[1] - WALKS[0]))) : 0;
      const x = entering && view.door !== null ? bayX(view.door) : view.x;
      const z = entering ? INSIDE * walked : 0;

      still = moving || entering ? 0 : snap || telling ? STOPPED + 1 : still + seconds;
      const k = snap ? 1 : 1 - Math.exp(-9 * seconds);
      const wantedYaw = entering ? Math.PI : telling ? facing * 0.55 : facing * (Math.PI / 2 - OPEN);
      // The short way round, which from left to right is past the camera.
      let turn = wantedYaw - yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      yaw = snap ? (entering ? facing * (Math.PI / 2 - OPEN) + (wantedYaw - facing * (Math.PI / 2 - OPEN)) * smooth(0, 0.45, t) : wantedYaw) : yaw + turn * k;
      if (snap && entering && t > 0.45) yaw = Math.PI;
      side += (facing - side) * (snap ? 1 : 1 - Math.exp(-5 * seconds));
      const pulled = still > STOPPED ? 0 : 1;
      trail += (pulled - trail) * (snap ? 1 : 1 - Math.exp(-6 * seconds));

      body.position.set(x, 0, z);
      body.rotation.y = yaw;
      body.visible = !(entering && t >= CLOSES[1]);
      restore();
      if (animator) {
        const pace = entering ? (walked > 0 && walked < 1 ? -INSIDE / (WALKS[1] - WALKS[0]) : 0) : moving ? Math.abs(view.speed) : 0;
        animator.bend({ arms: 0, spine: moving ? 0.02 : Math.sin(now * 1.6) * 0.012 });
        animator.update(pace > 0 ? { base: 'walk', rate: pace / (STRIDE_SPEEDS.walk * HUMAN_SCALE) } : { base: 'idle' }, seconds, now);
      }
      body.updateMatrixWorld(true);

      // The hand on the camera's side holds the case, out behind him; going in, it is straight behind.
      let rightHolds = facing > 0;
      if (human) rightHolds = human.bones.upperArmRight.getWorldPosition(hand).z > human.bones.upperArmLeft.getWorldPosition(top).z;
      if (entering && walked > 0) rightHolds = true;
      const behind = entering ? smooth(0, 0.45, t) : 0;
      const out = rightHolds ? 1 : -1;
      const back = new THREE.Vector3(-side * (1 - behind), 0, behind);
      const wide = new THREE.Vector3(0, 0, 0.14 * (1 - behind)).add(new THREE.Vector3(0.14 * out * behind, 0, 0));
      const reach = Math.max(trail, entering ? 1 : 0);
      const holding = arm(rightHolds, back.clone().multiplyScalar(0.42).add(wide).setY(-0.9), back.clone().multiplyScalar(0.62).add(wide.clone().multiplyScalar(0.6)).setY(-0.76), reach);
      if (holding) holding.getWorldPosition(hand);
      else hand.set(x, 0.72, z + 0.2).addScaledVector(back, 0.32);

      // Upright it stands by his heel; pulled, its wheels trail behind the hand.
      wheel.set(hand.x, 0, hand.z).addScaledVector(back, hand.y * Math.tan(LEAN));
      const standing = new THREE.Vector3(x - side * 0.42, 0, z + 0.2);
      wheel.lerp(standing, 1 - reach);
      lean.copy(hand).sub(wheel).normalize().lerp(upright, 1 - reach).normalize();
      bag.position.copy(wheel);
      bag.quaternion.setFromUnitVectors(upright, lean);
      top.copy(wheel).addScaledVector(lean, CASE_HEIGHT * 0.94);
      const end = reach > 0.5 ? hand.clone() : top.clone().addScaledVector(lean, 0.14);
      const way = end.clone().sub(top);
      const long = way.length();
      for (const [i, mesh] of bars.entries()) {
        mesh.position.copy(top).z += i ? 0.05 : -0.05;
        mesh.scale.set(1, Math.max(0.001, long), 1);
        mesh.quaternion.setFromUnitVectors(upright, way.lengthSq() > 1e-8 ? way.clone().normalize() : upright);
      }
      held.position.copy(end);

      // The phone comes up in his other hand.
      const lift = phase === 'buzz' ? smooth(0.5, 1.2, t) : phase === 'group' ? 1 : 0;
      phone.visible = lift > 0.05;
      if (lift > 0) {
        const front = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        const across = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(rightHolds ? 1 : -1);
        const other = arm(!rightHolds, front.clone().multiplyScalar(0.34).addScaledVector(across, 0.18).setY(-0.9), front.clone().multiplyScalar(0.8).addScaledVector(across, -0.3).setY(0.46), lift);
        if (other) other.getWorldPosition(phone.position);
        else phone.position.set(x, 0.95, z + 0.3);
        phone.position.addScaledVector(front, 0.04).y += 0.07;
        phone.rotation.set(-0.25, yaw * 0.5, 0.08);
        halo.scale.setScalar(lift * (1 + 0.06 * Math.sin(now * 5)));
      }
      if (human && phase === 'group') {
        const { neck } = human.bones;
        turned.push({ bone: neck, was: neck.quaternion.clone() });
        neck.rotateX(0.22);
      }

      const inHall = z < -2.7;
      shadows[0]!.position.set(x, 0.012, z);
      shadows[0]!.scale.set(0.85, 1, 0.6);
      shadows[1]!.position.set(wheel.x, 0.014, wheel.z);
      shadows[1]!.scale.set(0.6, 1, 0.4);
      bag.visible = body.visible;
      for (const mesh of [...bars, held]) mesh.visible = body.visible;
      for (const mesh of shadows) mesh.visible = body.visible && !inHall;
    },
    dispose() {
      if (human) disposeHuman(human);
      for (const item of owned) item.dispose();
      group.clear();
    },
  };
}
