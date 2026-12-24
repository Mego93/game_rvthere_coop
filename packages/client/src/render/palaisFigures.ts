import type { RoomPlace } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createAnimator, type Animator } from './humanAnimator';
import { HUMAN_SCALE, STRIDE_SPEEDS, type ClipName } from './humanMotion';
import { createHuman, disposeHuman, type Human, type HumanLook, type HumanPart } from './humanRig';
import { createGlows, type Glow, type GlowDraw } from './palaisGlow';
import { roomModel, type RoomModelEntry } from './palaisModels';

// Costumes are cut in the file's frame: +Z is the front, +X the figure's left, 1.8 m tall.

export interface Gown {
  colour: number;
  trim: number;
  // Wide at the wrist, 1 is close to the arm.
  sleeve?: number;
}

export interface Costume {
  look: HumanLook;
  // A long dress in place of the outfit and the trousers.
  gown?: Gown;
  // A finer head, neck and shoulders.
  slight?: boolean;
  bun?: boolean;
  // A band round the head, a sash round the waist, loose trousers.
  band?: number;
  sash?: number;
  loose?: boolean;
  // A tray of lit candles and roses on the head.
  candles?: boolean;
  torch?: boolean;
  bow?: number;
}

const look = (extra: Partial<HumanLook>): HumanLook => ({ skin: '#b57b50', top: '#e8e2d4', trousers: '#25252c', shoes: '#241c18', hair: { style: 'short', colour: '#1d1512' }, facial: 'none', outfit: 'suit', glasses: 'none', hat: 'none', face: 0, ...extra });
export const costumeLook = look;

const CENTRE = 0.085;
const WAIST = 1.05;
const SKIRT_BONES = 8;

interface Cut {
  position: number[];
  normal: number[];
  colour: number[];
  bones: number[];
  weights: number[];
  index: number[];
  worn: string[];
}

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
// Straight lines between [height, value] pairs.
function along(table: readonly (readonly [number, number])[], v: number): number {
  for (let i = 1; i < table.length; i++) {
    const [[a, p], [b, q]] = [table[i - 1]!, table[i]!];
    if (v <= b) return p + (q - p) * Math.max(0, (v - a) / (b - a));
  }
  return table[table.length - 1]![1];
}
const WIDTH = [[0, 1.95], [0.2, 1.8], [0.5, 1.4], [0.8, 0.98], [0.95, 0.82], [1.08, 0.66], [1.2, 0.76], [1.32, 0.86], [1.42, 0.88], [1.6, 0.8]] as const;
const DEPTH = [[0, 2.5], [0.2, 2.2], [0.5, 1.6], [0.8, 1.02], [0.95, 0.88], [1.08, 0.72], [1.2, 0.86], [1.32, 0.94], [1.42, 0.92], [1.6, 0.9]] as const;

const ELBOW = new THREE.Vector3(0.37, 1.25, 0.09);
const SHOULDER = new THREE.Vector3(0.2, 1.44, 0.09);
const LOW = new THREE.Vector3(0, 0.95, CENTRE);
const NECK = new THREE.Vector3(0, 1.55, CENTRE);
const HAND = new THREE.Vector3(0.51, 1.12, 0.28);
const colour = new THREE.Color();
const point = new THREE.Vector3();
const axis = new THREE.Vector3();

// The skeleton's bones in the order the weights count them, and the figure's extra ones after them.
interface Rig {
  names: string[];
  rest: Map<string, THREE.Vector3>;
}

function cut(source: THREE.BufferGeometry, costume: Costume, rig: Rig, seated: boolean): THREE.BufferGeometry {
  const parts = source.userData.parts as HumanPart[];
  const out: Cut = { position: [], normal: [], colour: [], bones: [], weights: [], index: [], worn: [] };
  const at = source.getAttribute('position');
  const facing = source.getAttribute('normal');
  const rgb = source.getAttribute('color');
  const joints = source.getAttribute('skinIndex');
  const weights = source.getAttribute('skinWeight');
  const { gown, slight, loose } = costume;
  const arm = new Set(rig.names.flatMap((name, i) => (/^(upperarm|lowerarm|hand)/.test(name) ? [i] : [])));
  const bone = (name: string) => Math.max(0, rig.names.indexOf(name));
  const skirt = rig.names.length;
  const gownColour = new THREE.Color(gown?.colour ?? 0);
  const trim = new THREE.Color(gown?.trim ?? 0);
  for (const { part, start, count } of parts) {
    if (!out.worn.includes(part === 'robe' && gown ? 'gown' : part)) out.worn.push(part === 'robe' && gown ? 'gown' : part);
    for (let i = start; i < start + count; i++) {
      let [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const joint = [joints.getX(i), joints.getY(i), joints.getZ(i), joints.getW(i)];
      const weight = [weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)];
      colour.setRGB(rgb.getX(i), rgb.getY(i), rgb.getZ(i));
      const sleeve = joint.reduce((sum, j, k) => sum + (arm.has(j) ? weight[k]! : 0), 0);
      if (part === 'robe' && gown) {
        if (sleeve < 0.5) {
          const angle = Math.atan2(x, z - CENTRE);
          // Folds that open towards the hem.
          const fold = Math.cos(angle * 14) * 0.07 * smooth(0.95, 0.2, y);
          x *= along(WIDTH, y) * (1 + fold);
          z = CENTRE + (z - CENTRE) * along(DEPTH, y) * (1 + fold);
          if (y > 1.18 && y < 1.36 && z > CENTRE) z += 0.022 * Math.sin(((y - 1.18) / 0.18) * Math.PI);
          const light = 0.8 + fold * 3;
          colour.copy(gownColour).multiplyScalar(light * (0.88 + 0.12 * smooth(0, 1, y)));
          if (y < 0.16) colour.lerp(trim, 0.85);
          if (y < 0.12) y = 0.045;
          if (!seated && y < WAIST) {
            const turn = ((angle / (Math.PI * 2)) * SKIRT_BONES + SKIRT_BONES) % SKIRT_BONES;
            const [a, share] = [Math.floor(turn), turn % 1];
            const free = smooth(WAIST, 0.75, y);
            joint.splice(0, 4, bone('pelvis'), skirt + (a % SKIRT_BONES), skirt + ((a + 1) % SKIRT_BONES), 0);
            weight.splice(0, 4, 1 - free, free * (1 - share), free * share, 0);
          }
        } else {
          const side = Math.sign(x);
          axis.copy(HAND).sub(ELBOW);
          const length = axis.length();
          axis.divideScalar(length);
          point.set(Math.abs(x), y, z).sub(ELBOW);
          const t = point.dot(axis);
          const near = axis.clone().multiplyScalar(t);
          const grow = 1 + ((gown.sleeve ?? 1.2) - 1) * smooth(-0.05, length, t);
          point.sub(near).multiplyScalar(t < 0 ? 0.82 : grow * 0.9).add(near).add(ELBOW);
          point.y -= Math.max(0, grow - 1) * 0.05;
          x = side * point.x;
          y = point.y;
          z = point.z;
          colour.copy(gownColour).multiplyScalar(0.82);
          if (t > length * 0.82) colour.lerp(trim, 0.8);
        }
      } else if (slight && y > 1.42 && sleeve < 0.5) {
        const jaw = smooth(1.66, 1.56, y);
        x *= 0.95 - jaw * 0.14;
        z = 0.12 + (z - 0.12) * (0.97 - jaw * 0.05);
      } else if (slight && sleeve > 0.9 && part === 'body') {
        // Finer wrists and hands.
        point.set(Math.abs(x), y, z).sub(HAND).multiplyScalar(0.88).add(HAND);
        [x, y, z] = [Math.sign(x) * point.x, point.y, point.z];
      }
      if (gown && part === 'body' && y < 1.49 && Math.abs(x) < 0.47) {
        // The skin under the dress stays well inside it.
        const side = Math.sign(x) || 1;
        point.set(Math.abs(x), y, z);
        const [a, b] = sleeve > 0.5 ? (point.x < ELBOW.x ? [SHOULDER, ELBOW] : [ELBOW, HAND]) : [LOW, NECK];
        axis.copy(b).sub(a);
        const t = Math.min(1, Math.max(0, point.clone().sub(a).dot(axis) / axis.lengthSq()));
        point.lerp(axis.multiplyScalar(t).add(a), sleeve > 0.5 ? 0.45 : 0.3);
        [x, y, z] = [side * point.x, point.y, point.z];
      }
      if (loose && part === 'trousers') {
        const wide = 1 + 0.42 * smooth(0.12, 0.3, y) * smooth(0.95, 0.7, y);
        const leg = Math.sign(x) * 0.13;
        x = leg + (x - leg) * wide;
        z = CENTRE + (z - CENTRE) * wide;
      }
      out.position.push(x, y, z);
      out.normal.push(facing.getX(i), facing.getY(i), facing.getZ(i));
      out.colour.push(colour.r, colour.g, colour.b);
      out.bones.push(...joint);
      out.weights.push(...weight);
    }
  }
  out.index.push(...Array.from(source.index!.array));

  // What is worn on top goes with one bone.
  const pin = (name: string, geometry: THREE.BufferGeometry, tone: number, shade?: (x: number, y: number, z: number) => number) => {
    const g = geometry;
    const base = out.position.length / 3;
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    colour.setHex(tone);
    for (let i = 0; i < p.count; i++) {
      out.position.push(p.getX(i), p.getY(i), p.getZ(i));
      out.normal.push(n.getX(i), n.getY(i), n.getZ(i));
      const s = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
      out.colour.push(colour.r * s, colour.g * s, colour.b * s);
      out.bones.push(bone(name), 0, 0, 0);
      out.weights.push(1, 0, 0, 0);
    }
    for (const i of g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, k) => k)) out.index.push(base + i);
    geometry.dispose();
  };
  const hoop = (r: number, thick: number, high: number, sx: number, sz: number, x: number, y: number, z: number, tilt = 0) => new THREE.TorusGeometry(r, thick, 5, 22).rotateX(Math.PI / 2).scale(sx, high, sz).rotateX(tilt).translate(x, y, z);
  if (gown) {
    pin('spine_01', hoop(1, 0.05, 0.75, 0.158, 0.128, 0, 1.09, CENTRE), gown.trim);
    pin('spine_01', new THREE.SphereGeometry(0.022, 8, 6).translate(0, 1.09, CENTRE + 0.135), gown.trim);
    pin('neck_01', hoop(1, 0.12, 0.16, 0.074, 0.074, 0, 1.53, 0.075, 0.2), gown.trim);
    // Embroidery down the front.
    for (let i = 0; i < 6; i++) pin(i < 2 ? 'spine_01' : 'spine_03', new THREE.SphereGeometry(0.011, 6, 5).translate(0, 1.16 + i * 0.055, CENTRE + 0.128 + 0.02 * Math.sin((i / 5) * Math.PI)), gown.trim);
  }
  if (costume.sash !== undefined) pin('spine_01', hoop(1, 0.12, 0.4, 0.222, 0.19, 0, 1.0, CENTRE), costume.sash, (x, y) => 0.8 + 0.2 * Math.sin(y * 160 + x * 20));
  if (costume.bun) {
    const hair = new THREE.Color(costume.look.hair.colour).getHex();
    pin('Head', new THREE.SphereGeometry(0.052, 10, 8).scale(1, 0.86, 1).translate(0, 1.8, 0.03), hair, (x, y) => 1 + 0.35 * Math.sin((x + y) * 220));
    pin('Head', hoop(0.043, 0.008, 1, 1, 1, 0, 1.775, 0.05, 0.5), 0xe0b050);
    for (const x of [-1, 1]) pin('Head', new THREE.OctahedronGeometry(0.013).scale(0.8, 1.7, 0.8).translate(x * 0.076, 1.595, 0.105), 0xf0c060);
  }
  if (costume.band !== undefined) pin('Head', hoop(1, 0.07, 0.17, 0.09, 0.113, 0, 1.735, 0.1, -0.12), costume.band);
  if (costume.bow !== undefined) for (const x of [-1, 1]) pin('neck_01', new THREE.ConeGeometry(0.019, 0.04, 6).rotateZ((x * Math.PI) / 2).translate(x * 0.02, 1.475, 0.185), costume.bow);
  if (costume.candles) {
    pin('Head', new THREE.CylinderGeometry(0.07, 0.085, 0.04, 14).translate(0, 1.8, 0.08), 0xe8d6a0);
    pin('Head', new THREE.CylinderGeometry(0.21, 0.19, 0.022, 22).translate(0, 1.83, 0.08), 0xe0a83c);
    pin('Head', hoop(0.21, 0.01, 1, 1, 1, 0, 1.842, 0.08), 0xffd070);
    for (const [x, z] of CANDLES) pin('Head', new THREE.CylinderGeometry(0.014, 0.014, 0.11, 7).translate(x, 1.9, z), 0xfff0d0, () => 1.5);
    for (let i = 0; i < 12; i++) {
      const [a, r] = [i * 0.524 + 0.26, i % 2 ? 0.165 : 0.105];
      const [x, z] = [Math.sin(a) * r, 0.08 + Math.cos(a) * r];
      pin('Head', new THREE.SphereGeometry(0.03, 7, 5).scale(1, 0.85, 1).translate(x, 1.868, z), i % 3 ? 0xc81432 : 0xf4e4e0, (px, py, pz) => 0.75 + 0.35 * Math.sin((Math.atan2(pz - z, px - x) + (py - 1.86) * 60) * 3));
      pin('Head', new THREE.ConeGeometry(0.018, 0.05, 4).rotateX(1.3).rotateY(a).translate(x * 1.18, 1.85, 0.08 + (z - 0.08) * 1.18), 0x2f6b34);
    }
  }
  if (costume.torch) {
    pin('hand_r', new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6).rotateX(1.1).translate(-0.56, 1.13, 0.5), 0x4a2f1c);
    pin('hand_r', new THREE.SphereGeometry(0.034, 8, 6).translate(TORCH.x, TORCH.y, TORCH.z), 0x201410);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.colour, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.bones, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.weights, 4));
  geometry.setIndex(out.index);
  geometry.userData = { worn: out.worn };
  return geometry;
}

const CANDLES: readonly (readonly [number, number])[] = [[0, 0.08], ...[0, 1, 2, 3, 4].map((i): [number, number] => [Math.sin(i * 1.257) * 0.135, 0.08 + Math.cos(i * 1.257) * 0.135])];
const TORCH = new THREE.Vector3(-0.56, 1.25, 0.74);

type Way = readonly [number, number, number];
// Half the length of the violin, and how far strings and hands stand over its line.
const BOWED_HALF = 0.28;
const LIFT = new THREE.Vector3(0, 0.05, 0);
const basis = new THREE.Matrix4();

// Turns a thing's x axis along `way`, its y axis as near up as it goes.
function layAlong(to: THREE.Quaternion, way: THREE.Vector3): void {
  const across = new THREE.Vector3().crossVectors(way, new THREE.Vector3(0, 1, 0)).normalize();
  to.setFromRotationMatrix(basis.makeBasis(way, new THREE.Vector3().crossVectors(across, way), across));
}

export interface ArmPose {
  // Where the upper arm and the forearm point for the left arm; the right one mirrors `x`.
  left?: readonly [Way, Way];
  right?: readonly [Way, Way];
}

export interface Held {
  name: string;
  entry?: RoomModelEntry;
  geometry?: THREE.BufferGeometry;
  scale?: number;
  // In metres in the figure's frame, +Z its front; with `hand` it follows that hand.
  at: Way;
  turn: Way;
  hand?: 'left' | 'right';
  // Laid from `at` to the left hand along its own x axis, with a bow from the right hand across it.
  bowed?: boolean;
}

export interface FigureState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  clip: ClipName;
  rate?: number;
  arms?: ArmPose;
  // Radians the head tips back, and whether it stays level whatever the body does.
  tilt?: number;
  level?: boolean;
}

export interface Figure {
  root: THREE.Group;
  human: Human;
  set(state: FigureState, seconds: number): void;
  // The burning points it carries, in the world.
  flames(): THREE.Vector3[];
  headAt(target: THREE.Vector3): THREE.Vector3;
  held: THREE.Mesh | null;
  dispose(): void;
}

// Turns a bone so that its tip lies `way` from it, both in the world, by `weight` of the whole turn.
export function aimBone(bone: THREE.Bone, tip: THREE.Object3D, way: THREE.Vector3, weight: number): void {
  bone.updateWorldMatrix(true, false);
  tip.updateWorldMatrix(false, false);
  has.setFromMatrixPosition(tip.matrixWorld).sub(from.setFromMatrixPosition(bone.matrixWorld)).normalize();
  turnBy.setFromUnitVectors(has, aimed.copy(way).normalize());
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turnBy);
  bone.quaternion.slerp(world.premultiply(bone.parent!.getWorldQuaternion(inverse).invert()), weight);
  bone.updateMatrixWorld(true);
}
const aimed = new THREE.Vector3();

const inverse = new THREE.Quaternion();
const turnBy = new THREE.Quaternion();
const own = new THREE.Quaternion();
const has = new THREE.Vector3();
const from = new THREE.Vector3();
const want = new THREE.Vector3();

// Costumes are cut once for everybody who wears the same.
export class Wardrobe {
  private readonly cuts = new Map<string, THREE.BufferGeometry>();
  constructor(readonly material: THREE.Material) {}

  figure(id: string, costume: Costume, seated: boolean, held?: { held: Held; material: THREE.Material }): Figure | null {
    const human = createHuman({ ...costume.look, ...(costume.gown ? { robe: '#ffffff' } : {}) }, { whole: true });
    if (!human) return null;
    const mesh = human.root.children.find((node) => (node as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    const { skeleton } = mesh;
    human.root.updateMatrixWorld(true);
    const rest = new Map(skeleton.bones.map((b) => [b.name, b.getWorldPosition(new THREE.Vector3()).divideScalar(HUMAN_SCALE)]));
    const key = `${seated ? 'sits' : ''}${JSON.stringify(costume)}`;
    let geometry = this.cuts.get(key);
    if (!geometry) this.cuts.set(key, (geometry = cut(mesh.geometry, costume, { names: skeleton.bones.map((b) => b.name), rest }, seated)));
    mesh.geometry = geometry;
    mesh.material = this.material;
    mesh.receiveShadow = false;

    const animator: Animator = createAnimator(human);
    const pelvis = human.bones.hips;
    const skirt: { bone: THREE.Bone; angle: number; axis: THREE.Vector3; rest: THREE.Quaternion; now: number }[] = [];
    if (costume.gown && !seated) {
      const bones = [...skeleton.bones];
      const inverses = [...skeleton.boneInverses];
      const hips = pelvis.getWorldQuaternion(new THREE.Quaternion()).invert();
      for (let i = 0; i < SKIRT_BONES; i++) {
        const angle = (i / SKIRT_BONES) * Math.PI * 2;
        const bone = new THREE.Bone();
        bone.name = `skirt_${i}`;
        const foot = new THREE.Vector3(Math.sin(angle) * 0.13, WAIST - 0.05, CENTRE + Math.cos(angle) * 0.1);
        pelvis.add(bone);
        bone.position.copy(pelvis.worldToLocal(human.root.localToWorld(foot.clone())));
        bone.quaternion.copy(hips);
        bones.push(bone);
        inverses.push(new THREE.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z));
        skirt.push({ bone, angle, axis: new THREE.Vector3(-Math.cos(angle), 0, Math.sin(angle)), rest: hips.clone(), now: 0 });
      }
      mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
    }
    const byName = new Map(skeleton.bones.map((b) => [b.name, b]));
    const feet = ['foot_l', 'foot_r', 'calf_l', 'calf_r'].map((name) => byName.get(name)!);

    const root = new THREE.Group();
    root.name = `person-${id}`;
    // The file's front is +Z; people face -Z.
    human.root.rotation.y = Math.PI;
    root.add(human.root);
    let thing: THREE.Mesh | null = null;
    let bow: THREE.Mesh | null = null;
    const hold = held?.held;
    if (hold && held) {
      const model = hold.entry ? roomModel(hold.entry) : null;
      const shape = hold.geometry ?? model?.geometry;
      if (shape) {
        thing = new THREE.Mesh(shape, held.material);
        thing.name = `held-${hold.name}`;
        thing.scale.setScalar(hold.scale ?? 1);
        thing.rotation.set(...hold.turn);
        thing.position.set(...hold.at);
        const frame = new THREE.Group();
        frame.rotation.y = Math.PI;
        frame.add(thing);
        root.add(frame);
        if (hold.bowed) {
          bow = new THREE.Mesh(this.bowShape(), this.material);
          bow.name = 'held-bow';
          frame.add(bow);
        }
      }
    }

    const saved = new Map<THREE.Bone, THREE.Quaternion>();
    const pose = { left: { weight: 0, upper: new THREE.Vector3(), fore: new THREE.Vector3() }, right: { weight: 0, upper: new THREE.Vector3(), fore: new THREE.Vector3() } };
    let lastYaw: number | null = null;
    let spin = 0;
    const lastAt = new THREE.Vector3();
    const drift = new THREE.Vector3();

    const aim = (bone: THREE.Bone, tip: THREE.Object3D, way: THREE.Vector3, weight: number) => {
      saved.set(bone, bone.quaternion.clone());
      aimBone(bone, tip, want.copy(way).applyQuaternion(human.root.getWorldQuaternion(own)), weight);
    };

    const figure: Figure = {
      root,
      human,
      held: thing,
      set(state, seconds) {
        for (const [bone, q] of saved) bone.quaternion.copy(q);
        saved.clear();
        animator.update({ base: state.clip, rate: state.rate ?? 1 }, seconds);
        root.position.set(state.x, state.y, state.z);
        root.rotation.y = state.yaw;
        root.updateMatrixWorld(true);
        const quick = Math.min(1, seconds * 5);
        for (const side of ['left', 'right'] as const) {
          const wanted = state.arms?.[side];
          const now = pose[side];
          const sign = side === 'left' ? 1 : -1;
          if (wanted) {
            const [u, f] = wanted;
            const first = now.weight < 0.01;
            now.upper.lerp(want.set(u[0] * sign, u[1], u[2]), first ? 1 : quick * 1.6);
            now.fore.lerp(want.set(f[0] * sign, f[1], f[2]), first ? 1 : quick * 1.6);
          }
          now.weight += ((wanted ? 1 : 0) - now.weight) * quick;
          if (now.weight < 0.01) continue;
          const [upper, lower, hand] = side === 'left' ? [human.bones.upperArmLeft, human.bones.lowerArmLeft, human.bones.handLeft] : [human.bones.upperArmRight, human.bones.lowerArmRight, human.bones.handRight];
          aim(upper, lower, now.upper, now.weight);
          aim(lower, hand, now.fore, now.weight);
        }
        const { head } = human.bones;
        if (state.level || state.tilt) {
          saved.set(head, head.quaternion.clone());
          const base = human.root.getWorldQuaternion(new THREE.Quaternion());
          if (state.tilt) base.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -state.tilt));
          // The head's rest turn in the file's frame is undone by its inverse bind.
          const index = skeleton.bones.indexOf(head);
          base.multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().copy(skeleton.boneInverses[index]!).invert()));
          head.quaternion.copy(base.premultiply(head.parent!.getWorldQuaternion(inverse).invert()));
          head.updateMatrixWorld(true);
        }
        if (skirt.length > 0) {
          const turned = lastYaw === null || seconds <= 0 ? 0 : Math.atan2(Math.sin(state.yaw - lastYaw), Math.cos(state.yaw - lastYaw)) / seconds;
          spin += (Math.min(7, Math.abs(turned)) - spin) * Math.min(1, seconds * 3);
          if (lastYaw !== null && seconds > 0) drift.lerp(want.set(state.x - lastAt.x, 0, state.z - lastAt.z).divideScalar(seconds).applyQuaternion(human.root.getWorldQuaternion(inverse).invert()), Math.min(1, seconds * 4));
          const legs = feet.map((foot) => human.root.worldToLocal(foot.getWorldPosition(new THREE.Vector3())));
          for (const s of skirt) {
            const [dx, dz] = [Math.sin(s.angle), Math.cos(s.angle)];
            // Out of the way of the legs, wider as the figure turns, trailing as it walks.
            let out = spin * 0.085 - (drift.x * dx + drift.z * dz) * 0.16;
            for (const leg of legs) {
              const reach = leg.x * dx + (leg.z - CENTRE) * dz + 0.1;
              out = Math.max(out, Math.atan2(reach - 0.115 - (WAIST - leg.y) * 0.24, WAIST - leg.y));
            }
            s.now += (Math.max(-0.12, Math.min(0.9, out)) - s.now) * Math.min(1, seconds * 9);
            s.bone.quaternion.copy(s.rest).multiply(turnBy.setFromAxisAngle(s.axis, s.now));
          }
        }
        lastYaw = state.yaw;
        lastAt.set(state.x, state.y, state.z);
        if (thing && hold?.hand) {
          const hand = hold.hand === 'left' ? human.bones.handLeft : human.bones.handRight;
          hand.updateWorldMatrix(true, false);
          thing.position.copy(thing.parent!.worldToLocal(from.setFromMatrixPosition(hand.matrixWorld))).add(want.set(...hold.at));
        }
        if (thing && bow && hold) {
          const at = (bone: THREE.Bone, to: THREE.Vector3) => {
            bone.updateWorldMatrix(true, false);
            return thing!.parent!.worldToLocal(to.setFromMatrixPosition(bone.matrixWorld));
          };
          want.set(...hold.at);
          const way = at(human.bones.handLeft, from).add(LIFT).sub(want).normalize();
          // The model's body is at its +x end, and that goes under the chin.
          layAlong(thing.quaternion, way.negate());
          way.negate();
          thing.position.copy(want).addScaledVector(way, BOWED_HALF * thing.scale.x);
          // The strings, a little above the belly between the bridge and the neck.
          const strings = want.addScaledVector(way, BOWED_HALF * thing.scale.x * 0.85).add(LIFT);
          const right = at(human.bones.handRight, bow.position).addScaledVector(LIFT, 0.6);
          layAlong(bow.quaternion, strings.sub(right).normalize());
        }
      },
      flames() {
        const spots: THREE.Vector3[] = [];
        const put = (bone: THREE.Bone, x: number, y: number, z: number) => {
          const index = skeleton.bones.indexOf(bone);
          bone.updateWorldMatrix(true, false);
          spots.push(new THREE.Vector3(x, y, z).applyMatrix4(skeleton.boneInverses[index]!).applyMatrix4(bone.matrixWorld));
        };
        if (costume.candles) for (const [x, z] of CANDLES) put(human.bones.head, x, 1.955, z);
        if (costume.torch) put(human.bones.handRight, TORCH.x, TORCH.y, TORCH.z);
        return spots;
      },
      headAt: (target) => human.bones.head.getWorldPosition(target),
      dispose() {
        if (skirt.length > 0) mesh.skeleton.dispose();
        disposeHuman(human);
        root.removeFromParent();
      },
    };
    return figure;
  }

  // A violin bow along x from the hand that holds it.
  private bowShape(): THREE.BufferGeometry {
    let shape = this.cuts.get('bow');
    if (!shape) {
      const parts: [THREE.BufferGeometry, number][] = [
        [new THREE.CylinderGeometry(0.004, 0.006, 0.6, 5).rotateZ(Math.PI / 2).translate(0.25, 0.012, 0), 0x5a2a16],
        [new THREE.BoxGeometry(0.56, 0.002, 0.008).translate(0.26, -0.008, 0), 0xe8e0cc],
        [new THREE.BoxGeometry(0.04, 0.02, 0.012).translate(0, 0.002, 0), 0x1a1210],
        [new THREE.BoxGeometry(0.014, 0.022, 0.01).translate(0.54, 0.002, 0), 0x5a2a16],
      ];
      shape = mergeGeometries(parts.map(([part, tone]) => {
        const c = new THREE.Color(tone);
        part.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: part.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
        return part;
      }));
      parts.forEach(([part]) => part.dispose());
      this.cuts.set('bow', shape);
    }
    return shape;
  }

  dispose(): void {
    for (const geometry of this.cuts.values()) geometry.dispose();
    this.cuts.clear();
  }
}

// How high one sits: the sit clip's own seat, and the seats of the furniture.
const CLIP_SEAT = 0.375;
const CLIP_BACK = 0.2;
export function seatedAt(place: RoomPlace, seat: number): Pick<FigureState, 'x' | 'y' | 'z' | 'yaw'> {
  return { x: place.x - Math.sin(place.yaw) * CLIP_BACK, z: place.z - Math.cos(place.yaw) * CLIP_BACK, y: place.y + seat - CLIP_SEAT, yaw: place.yaw };
}

export const walkRate = (speed: number): number => Math.min(2.2, Math.max(0.5, speed / (STRIDE_SPEEDS.walk * HUMAN_SCALE)));

// Someone on the move: from place to place at a walk, turning on the way.
export class Walker {
  x: number;
  z: number;
  yaw: number;
  moving = false;
  private way: (readonly [number, number])[] = [];
  constructor(place: RoomPlace, readonly speed = 0.95) {
    this.x = place.x;
    this.z = place.z;
    this.yaw = place.yaw;
  }

  go(way: readonly (readonly [number, number])[]): void {
    this.way = [...way];
  }

  turn(yaw: number, amount: number): void {
    const off = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += Math.sign(off) * Math.min(Math.abs(off), amount);
  }

  get arrived(): boolean {
    return this.way.length === 0;
  }

  update(seconds: number): void {
    let left = this.speed * seconds;
    this.moving = this.way.length > 0;
    while (left > 0 && this.way.length > 0) {
      const [x, z] = this.way[0]!;
      const [dx, dz] = [x - this.x, z - this.z];
      const far = Math.hypot(dx, dz);
      if (far > 0.05) this.turn(Math.atan2(-dx, -dz), seconds * 4);
      const step = Math.min(left, far);
      if (far > 0) {
        this.x += (dx / far) * step;
        this.z += (dz / far) * step;
      }
      left -= step;
      if (far - step < 0.02) this.way.shift();
      else break;
    }
  }
}

// Soft shadows under everybody in one draw, and the flames they carry in another.
export class CrowdExtras {
  private readonly shadowGeometry = new THREE.CircleGeometry(0.34, 14).rotateX(-Math.PI / 2);
  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  private readonly shadows: THREE.InstancedMesh;
  private readonly glows: GlowDraw;
  private readonly matrix = new THREE.Matrix4();
  constructor(group: THREE.Group, people: number, private readonly most: number) {
    // Darkest in the middle: the rim's alpha is 0.
    const count = this.shadowGeometry.getAttribute('position').count;
    this.shadowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, i) => [0, 0, 0, i === 0 ? 0.75 : 0]).flat(), 4));
    this.shadowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
    this.shadows = new THREE.InstancedMesh(this.shadowGeometry, this.shadowMaterial, people);
    this.shadows.name = 'people-shadows';
    this.shadows.userData.soft = true;
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 2.5;
    this.glows = createGlows(most);
    this.glows.mesh.renderOrder = 4;
    group.add(this.shadows, this.glows.mesh);
  }

  update(feet: readonly { x: number; y: number; z: number }[], glows: readonly Glow[], seconds: number): void {
    feet.forEach((p, i) => this.shadows.setMatrixAt(i, this.matrix.makeTranslation(p.x, p.y + 0.02, p.z)));
    this.shadows.count = feet.length;
    this.shadows.instanceMatrix.needsUpdate = true;
    const shown = glows.slice(0, this.most);
    shown.forEach((glow, i) => this.glows.set(i, glow));
    this.glows.show(shown.length);
    this.glows.update(seconds);
  }

  dispose(): void {
    this.shadows.removeFromParent();
    this.glows.mesh.removeFromParent();
    this.shadows.dispose();
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.glows.dispose();
  }
}

