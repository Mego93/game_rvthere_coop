import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, defaultAppearance, type Appearance, type CharacterId, type Emote, type PlayerSnapshot, INSPECTOR_SPEED, type InspectorPose } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createAnimator, type Animator } from '../humanAnimator';
import { createHuman, disposeHuman, type Human, type HumanPart } from '../humanRig';
import { aimBone, costumeLook, walkRate } from '../palaisFigures';
import { createPlayerMesh, disposePlayerMesh, placePlayerMesh, playEmote } from '../playerMesh';
import { showBubble, tickBubble } from '../speechBubble';

// The man from the rental company, and the friends who wait for him to finish.

export interface ReturnFigure {
  id: CharacterId;
  x: number;
  y?: number;
  z: number;
  yaw: number;
}

const VEST = 0xd8f224;
const REFLECT = 0xdfe4e6;
const SHIRT = '#7fa6c9';
const TIE = '#8c1f26';

type Vertex = number[];
// Position, normal, colour, bone indices and weights of one vertex, in that order.
const AT = { position: 0, normal: 3, colour: 6, joint: 9, weight: 13, size: 17 } as const;

// Keeps the part of a triangle where `side` is not negative.
function clip(polygon: Vertex[], side: (v: Vertex) => number): Vertex[] {
  const out: Vertex[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    const [p, q] = [side(a), side(b)];
    if (p >= 0) out.push(a);
    if (p >= 0 !== q >= 0) {
      const t = p / (p - q);
      // Bones cannot be blended: the nearer end's are taken whole.
      const near = t < 0.5 ? a : b;
      out.push(a.map((v, k) => (k >= AT.joint ? near[k]! : v + (b[k]! - v) * t)));
    }
  });
  return out;
}

// A high-visibility vest cut from the shirt itself, so that it bends with it: open at the front from the collar down, two bands that shine.
export function withVest(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const parts = source.userData.parts as HumanPart[];
  const top = parts.filter((p) => p.part.startsWith('outfit'));
  const read = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'].map((name) => source.getAttribute(name) as THREE.BufferAttribute);
  const vertex = (i: number): Vertex => read.flatMap((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  const index = source.index!;
  const extra: Vertex[] = [];
  const layer = (polygon: Vertex[], colour: number, lift: number) => {
    const c = new THREE.Color(colour);
    const raised = polygon.map((v) => {
      const out = [...v];
      for (let k = 0; k < 3; k++) out[AT.position + k] = v[AT.position + k]! + v[AT.normal + k]! * lift;
      [out[AT.colour], out[AT.colour + 1], out[AT.colour + 2]] = [c.r, c.g, c.b];
      return out;
    });
    for (let i = 1; i + 1 < raised.length; i++) extra.push(raised[0]!, raised[i]!, raised[i + 1]!);
  };
  for (let t = 0; t < index.count; t += 3) {
    const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (!top.some((p) => ids[0]! >= p.start && ids[0]! < p.start + p.count)) continue;
    let body = ids.map(vertex);
    const x = (v: Vertex) => v[0]!;
    const y = (v: Vertex) => v[1]!;
    for (const side of [(v: Vertex) => y(v) - 0.98, (v: Vertex) => 1.47 - y(v), (v: Vertex) => 0.2 - x(v), (v: Vertex) => x(v) + 0.2]) body = clip(body, side);
    if (body.length < 3) continue;
    // Two fronts either side of the opening; the back whole.
    const open = (v: Vertex) => 0.03 + Math.max(0, y(v) - 1.22) * 0.32;
    const front = body.reduce((s, v) => s + v[5]!, 0) / body.length > 0.25;
    const pieces = front ? [clip(body, (v) => x(v) - open(v)), clip(body, (v) => -x(v) - open(v))] : [body];
    for (const piece of pieces) {
      if (piece.length < 3) continue;
      layer(piece, VEST, 0.012);
      for (const [from, to] of [[1.04, 1.085], [1.14, 1.185]] as const) {
        const band = clip(clip(piece, (v) => y(v) - from), (v) => to - y(v));
        if (band.length >= 3) layer(band, REFLECT, 0.016);
      }
    }
  }
  const count = read[0]!.count;
  const total = count + extra.length;
  const out = new THREE.BufferGeometry();
  let offset = 0;
  const names = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];
  names.forEach((name, n) => {
    const a = read[n]!;
    const data = name === 'skinIndex' ? new Uint16Array(total * 4) : new Float32Array(total * a.itemSize);
    for (let i = 0; i < count; i++) for (let k = 0; k < a.itemSize; k++) data[i * a.itemSize + k] = a.getComponent(i, k);
    extra.forEach((v, i) => {
      for (let k = 0; k < a.itemSize; k++) data[(count + i) * a.itemSize + k] = v[offset + k]!;
    });
    offset += a.itemSize;
    out.setAttribute(name, new THREE.BufferAttribute(data, a.itemSize));
  });
  out.setIndex([...Array.from(index.array), ...extra.map((_, i) => count + i)]);
  return out;
}

function tinted(geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const c = new THREE.Color(colour);
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3));
  return flat;
}

// The board faces +y, its top toward -z.
function clipboardGeometry(): THREE.BufferGeometry {
  const rounded = (w: number, h: number, d: number, x: number, y: number, z: number) => new RoundedBoxGeometry(w, h, d, 2, h / 2.2).translate(x, y, z);
  const parts = [
    tinted(rounded(0.21, 0.016, 0.28, 0, 0, 0), 0x7a4a24),
    tinted(rounded(0.18, 0.006, 0.235, 0, 0.011, 0.012), 0xf7f4ea),
    tinted(rounded(0.09, 0.022, 0.035, 0, 0.018, -0.125), 0xb9bec4),
    ...[0, 1, 2, 3, 4].map((i) => tinted(rounded(i === 4 ? 0.07 : 0.13, 0.003, 0.008, i === 4 ? -0.03 : 0, 0.0145, -0.05 + i * 0.033), 0x56606e)),
  ];
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
}

function penGeometry(): THREE.BufferGeometry {
  const parts = [tinted(new THREE.CapsuleGeometry(0.008, 0.11, 3, 8), 0x1c3f8f), tinted(new THREE.ConeGeometry(0.008, 0.025, 8).rotateX(Math.PI).translate(0, -0.075, 0), 0xd9c27a)];
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
}

type Way = readonly [number, number, number];
// Upper arm and forearm in the figure's frame for the left arm: +x outward, +z forward. The right one mirrors x.
type Arm = readonly [Way, Way];

export interface Inspector {
  root: THREE.Group;
  // `target` is what he looks at, in the world.
  set(pose: InspectorPose, target: THREE.Vector3, seconds: number, now: number): void;
  headAt(target: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}

export function createInspector(): Inspector | null {
  const human = createHuman({ ...costumeLook({ skin: '#b57b50', top: SHIRT, under: '#f4f2ec', trim: TIE, trousers: '#2b3040', hair: { style: 'short', colour: '#17100c' }, facial: 'moustache', outfit: 'suit', hat: 'cap', face: 2 }) }, { whole: true });
  if (!human) return null;
  const mesh = human.root.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
  const geometry = withVest(mesh.geometry);
  mesh.geometry = geometry;
  mesh.castShadow = true;
  const root = new THREE.Group();
  root.name = 'inspector';
  // The file's front is +z; he faces -z at yaw 0.
  human.root.rotation.y = Math.PI;
  root.add(human.root);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  const board = new THREE.Mesh(clipboardGeometry(), material);
  board.name = 'clipboard';
  const pen = new THREE.Mesh(penGeometry(), material);
  pen.name = 'pen';
  board.castShadow = pen.castShadow = true;
  root.add(board, pen);
  const animator: Animator = createAnimator(human);
  const { bones } = human;
  const saved = new Map<THREE.Bone, THREE.Quaternion>();
  const now = {
    left: { upper: new THREE.Vector3(0.1, -1, 0), fore: new THREE.Vector3(0, -0.3, 1) },
    right: { upper: new THREE.Vector3(0.1, -1, 0), fore: new THREE.Vector3(0, -1, 0.2) },
  };
  let droop = 0;
  let sighing = 0;
  const clavicles = ['clavicle_l', 'clavicle_r'].map((name) => human.root.getObjectByName(name) as THREE.Bone | undefined);
  let fresh = true;
  const frame = new THREE.Quaternion();
  const way = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const side = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const parent = new THREE.Quaternion();

  const keep = (bone: THREE.Bone) => saved.set(bone, bone.quaternion.clone());
  // Tips a bone forward about the figure's side axis, in radians.
  const lean = (bone: THREE.Bone, angle: number) => {
    keep(bone);
    bone.updateWorldMatrix(true, false);
    side.set(1, 0, 0).applyQuaternion(frame);
    const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn.setFromAxisAngle(side, angle));
    bone.quaternion.copy(world.premultiply(bone.parent!.getWorldQuaternion(parent).invert()));
    bone.updateMatrixWorld(true);
  };
  const local = (bone: THREE.Bone, to: THREE.Vector3) => root.worldToLocal(to.setFromMatrixPosition(bone.matrixWorld));

  return {
    root,
    set(pose, target, seconds, clock) {
      for (const [bone, q] of saved) bone.quaternion.copy(q);
      saved.clear();
      const low = pose.act === 'crouch' || pose.act === 'tap';
      // Quick, short steps: the clip runs a little ahead of the ground.
      animator.update(pose.act === 'walk' ? { base: 'walk', rate: walkRate(INSPECTOR_SPEED) * 1.15 } : { base: low ? 'crouchIdle' : 'idle' }, fresh ? 0.5 : seconds);
      root.position.set(pose.x, 0, pose.z);
      root.rotation.y = pose.yaw;
      root.updateMatrixWorld(true);
      human.root.getWorldQuaternion(frame);
      sighing = pose.act === 'sigh' ? sighing + seconds : 0;
      // A great breath in, shoulders to his ears, then everything falls.
      const breath = sighing > 0 && sighing < 0.45 ? 1 : 0;
      droop += ((pose.act === 'sigh' && !breath ? 1 : breath ? -0.45 : 0) - droop) * (fresh ? 1 : Math.min(1, seconds * 8));
      if (Math.abs(droop) > 0.01) {
        lean(bones.spine, 0.5 * droop);
        lean(bones.head, 0.75 * droop);
        clavicles.forEach((bone, i) => {
          const tip = i === 0 ? bones.upperArmLeft : bones.upperArmRight;
          if (!bone) return;
          keep(bone);
          tip.updateWorldMatrix(true, false);
          bone.updateWorldMatrix(true, false);
          way.setFromMatrixPosition(tip.matrixWorld).sub(shoulder.setFromMatrixPosition(bone.matrixWorld)).normalize();
          way.y -= 0.75 * droop;
          aimBone(bone, tip, way, 1);
        });
      }
      if (pose.act === 'point') lean(bones.head, -0.16);
      if (pose.act === 'write') lean(bones.head, 0.2);

      const holding: Arm = [[0.16, -0.95, 0.12], [-0.3, -0.05, 0.95]];
      const hanging: Arm = [[0.16, -1, 0], [0.05, -1, 0.12]];
      const beat = Math.sin(clock * 7);
      let left: Arm = pose.act === 'sigh' ? [[0.1, -1, 0.04], [0.02, -1, 0.12]] : pose.act === 'point' ? [[0.28, -1, -0.05], [0.12, -0.85, 0.3]] : holding;
      let right: Arm = hanging;
      if (pose.act === 'write') {
        left = [[0.14, -0.9, 0.3], [-0.45, 0.12, 0.85]];
        right = [[0.14, -0.86, 0.36], [-0.62 + 0.05 * Math.sin(clock * 16), 0.2 + 0.04 * Math.sin(clock * 11), 0.75]];
      } else if (pose.act === 'talk') right = [[0.35, -0.85, 0.3], [0.12 + 0.12 * beat, 0.25 + 0.3 * Math.sin(clock * 3.1), 0.9]];
      else if (pose.act === 'tap') right = [[0.05, -0.55, 0.85], [-0.1, -0.5 - 0.22 * Math.sin(clock * 14), 0.85]];
      else if (pose.act === 'point') {
        bones.upperArmRight.updateWorldMatrix(true, false);
        way.copy(target).sub(shoulder.setFromMatrixPosition(bones.upperArmRight.matrixWorld)).normalize().applyQuaternion(turn.copy(frame).invert());
        // The right arm's x is mirrored back below.
        right = [[-way.x, way.y, way.z], [-way.x, way.y, way.z]];
      }
      const quick = fresh ? 1 : Math.min(1, seconds * 9);
      for (const [name, arm, sign, upper, lower, tip] of [
        ['left', left, 1, bones.upperArmLeft, bones.lowerArmLeft, bones.handLeft],
        ['right', right, -1, bones.upperArmRight, bones.lowerArmRight, bones.handRight],
      ] as const) {
        const state = now[name];
        state.upper.lerp(way.set(arm[0][0] * sign, arm[0][1], arm[0][2]), quick);
        state.fore.lerp(way.set(arm[1][0] * sign, arm[1][1], arm[1][2]), quick);
        // Walking, the free arm swings with the clip.
        if (name === 'right' && pose.act === 'walk') continue;
        keep(upper);
        aimBone(upper, lower, way.copy(state.upper).applyQuaternion(frame), 1);
        keep(lower);
        aimBone(lower, tip, way.copy(state.fore).applyQuaternion(frame), 1);
      }
      bones.handLeft.updateWorldMatrix(true, false);
      bones.handRight.updateWorldMatrix(true, false);
      board.position.copy(local(bones.handLeft, hand)).add(way.set(0.06, 0.03, -0.06));
      const lifted = pose.act === 'write' ? 0.65 : pose.act === 'sigh' || pose.act === 'walk' ? 1.05 : 0.8;
      board.rotation.set(lifted, 0, -0.1);
      pen.position.copy(local(bones.handRight, hand)).add(way.set(0, 0.02, -0.04));
      pen.rotation.set(pose.act === 'point' ? -1.45 : -0.75, 0, -0.3);
      fresh = false;
    },
    headAt: (target) => bones.head.getWorldPosition(target),
    dispose() {
      root.removeFromParent();
      disposeHuman(human);
      geometry.dispose();
      board.geometry.dispose();
      pen.geometry.dispose();
      material.dispose();
    },
  };
}

// A loose group off the car's front right, clear of his way round it and of the camera.
export const WAITING: readonly (readonly [number, number])[] = [[3.3, -7.1], [5.7, -5.6], [1.9, -7.9], [6.5, -4.1], [4.6, -7.4], [7.1, -2.5]];

export interface Friends {
  group: THREE.Group;
  update(present: readonly CharacterId[], figures: readonly ReturnFigure[], seconds: number, now: number): void;
  emote(id: CharacterId, emote: Emote, now: number): void;
  say(id: CharacterId, text: string, now: number): void;
  dispose(): void;
}

export function createFriends(me: CharacterId, appearances: Partial<Record<CharacterId, Appearance>>): Friends {
  const group = new THREE.Group();
  group.name = 'friends';
  const meshes = new Map<CharacterId, THREE.Group>();
  const drop = (mesh: THREE.Group) => {
    mesh.removeFromParent();
    disposePlayerMesh(mesh);
  };
  return {
    group,
    update(present, figures, seconds, now) {
      for (const [id, mesh] of meshes) {
        if (present.includes(id)) continue;
        drop(mesh);
        meshes.delete(id);
      }
      for (const f of figures) {
        if (!present.includes(f.id)) continue;
        let mesh = meshes.get(f.id);
        if (!mesh) {
          mesh = createPlayerMesh(CHARACTER_NAMES[f.id]!, PLAYER_COLOURS[CHARACTER_IDS.indexOf(f.id) % PLAYER_COLOURS.length]!, appearances[f.id] ?? defaultAppearance(f.id));
          mesh.name = `friend-${f.id}`;
          const label = mesh.getObjectByName('label');
          if (label && f.id === me) label.visible = false;
          meshes.set(f.id, mesh);
          group.add(mesh);
        }
        placePlayerMesh(mesh, { pos: { x: f.x, y: f.y ?? 0, z: f.z }, yaw: f.yaw, seat: null, downed: null } as unknown as PlayerSnapshot, seconds, now);
        tickBubble(mesh, now);
      }
    },
    emote(id, emote, now) {
      const mesh = meshes.get(id);
      if (mesh) playEmote(mesh, emote, now);
    },
    say(id, text, now) {
      const mesh = meshes.get(id);
      if (!mesh) return;
      showBubble(mesh, text, now);
      // Larger and hung from the chest: they stand far off, and above their heads are the faces of the HUD.
      const bubble = mesh.getObjectByName('bubble') as THREE.Sprite | undefined;
      bubble?.center.set(0.5, 1);
      bubble?.position.setY(1.05);
      bubble?.scale.multiplyScalar(1.7);
    },
    dispose() {
      for (const mesh of meshes.values()) drop(mesh);
      meshes.clear();
    },
  };
}
