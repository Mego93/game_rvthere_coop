import {
  CHARACTER_IDS, RIAD_TABLES, RIAD_TABLE_SIZE, RIAD_TEA,
  type Appearance, type CharacterId, type SongMove,
} from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HUMAN_SCALE } from './humanMotion';
import { attachToBone, createHuman, disposeHuman, lookFor, type Human, type HumanLook } from './humanRig';
import { aimBone, seatedAt } from './palaisFigures';
import { LANE_COLOURS, elbowAt, handAt, masseurSide, strokeAt } from './riadActing';
import { glowSpot } from './riadFront';
import { painted, type Paint } from './villaKit';

// The six masseurs, and the friends as they are at the riad: in bathrobes, on the tables under a towel, at their tea.

export interface RiadFriend {
  id: CharacterId;
  appearance: Appearance;
  table: number;
  // 'free' stands or walks where the game has him; 'table' lies face down; 'tea' sits in his chair.
  place: 'free' | 'table' | 'tea';
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  out?: boolean;
}

export interface RiadPeople {
  group: THREE.Group;
  update(view: { seconds: number; now: number; friends: readonly RiadFriend[]; song: readonly SongMove[]; songTime: number | null }): void;
  yell(id: CharacterId, now: number): void;
  coldWater(id: CharacterId, now: number): void;
  dispose(): void;
}

const YELL_SECONDS = 1;
const SPLASH_SECONDS = 1.1;
const ROBE = '#f4f0e8';
const SLIPPERS = '#d49a3a';
const UNIFORM = '#35313f';
// How far from the table's middle a masseur stands, so that his hands reach.
const STAND = 0.66;
// m toward the head from the table's middle: the middle of the upper back.
const UPPER_BACK = -0.36;
// The game's figures are short; lying, a friend is drawn a little longer so that he fills his table.
const LYING = 1.15;
const HAND_SCALE = 1.4;

// Six people: their age shows in the hair, their build in the two scales.
interface Masseur {
  look: HumanLook;
  wide: number;
  tall: number;
  sash: number;
  apron: boolean;
}

function masseur(skin: string, style: HumanLook['hair']['style'], colour: string, facial: HumanLook['facial'], face: number, wide: number, tall: number, sash: number, apron = false, glasses: HumanLook['glasses'] = 'none'): Masseur {
  return { look: { skin, top: UNIFORM, trousers: UNIFORM, shoes: '#3a2a1e', hair: { style, colour }, facial, outfit: 'sweatshirt', glasses, hat: 'none', face }, wide, tall, sash, apron };
}

export const MASSEURS: readonly Masseur[] = [
  // The eldest, broad and grey-bearded.
  masseur('#b07a52', 'short', '#b9b5ae', 'beard', 3, 1.12, 1, 0x8c2a22),
  masseur('#c99470', 'long', '#1b1210', 'none', 4, 0.92, 0.96, 0x1f6f6a, true),
  // The strongest.
  masseur('#6e4530', 'bald', '#14100e', 'moustache', 5, 1.22, 1.08, 0xc58a2a),
  masseur('#d8ab84', 'wavy', '#241a14', 'none', 0, 0.9, 1.12, 0x2c3f8c, false, 'round'),
  masseur('#9c6a46', 'long', '#8d8984', 'none', 1, 1.02, 0.91, 0x6a2a5c, true),
  masseur('#a87550', 'swept', '#3a2416', 'beard', 2, 1.14, 0.93, 0x3c6b34),
];

// A sash round the waist and, on some, an apron, hung on the hips.
function dress(human: Human, own: Masseur, cloth: Map<number, THREE.MeshStandardMaterial>, shapes: THREE.BufferGeometry[]): void {
  human.root.updateMatrixWorld(true);
  const hips = human.root.worldToLocal(human.bones.hips.getWorldPosition(new THREE.Vector3()));
  let material = cloth.get(own.sash);
  if (!material) cloth.set(own.sash, (material = new THREE.MeshStandardMaterial({ color: own.sash, roughness: 0.9, side: THREE.DoubleSide })));
  const band = new THREE.CylinderGeometry(0.21, 0.215, 0.12, 24, 1, true).scale(1, 1, 0.72);
  const tail = new THREE.BoxGeometry(0.08, 0.28, 0.015).translate(0.11, -0.17, 0.145);
  const pieces: THREE.BufferGeometry[] = [band, tail];
  if (own.apron) pieces.push(new THREE.CylinderGeometry(0.22, 0.25, 0.48, 14, 1, true, -0.85, 1.7).scale(1, 1, 0.75).translate(0, -0.27, 0));
  // One mesh of them all, one draw.
  const cloths = mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  shapes.push(cloths);
  const sash = new THREE.Mesh(cloths, material);
  // The torso's middle stands in front of the bones of the hips.
  const neck = human.root.worldToLocal(human.bones.neck.getWorldPosition(new THREE.Vector3()));
  attachToBone(human, human.bones.hips, sash, new THREE.Vector3(0, hips.y + 0.1, neck.z + 0.015));
}

interface Figure {
  human: Human;
  base: Map<THREE.Bone, THREE.Quaternion>;
}

// Stood once in the middle of its idle clip; every later pose starts from there, so nothing drifts.
function figure(look: HumanLook, clip: 'idle' | 'sit' = 'idle', before?: (human: Human) => void): Figure | null {
  const human = createHuman(look);
  if (!human) return null;
  before?.(human);
  const action = human.actions.get(clip) ?? human.actions.get('idle');
  action?.play();
  human.mixer.update(0);
  const base = new Map<THREE.Bone, THREE.Quaternion>();
  human.root.traverse((node) => {
    if ((node as THREE.Bone).isBone) base.set(node as THREE.Bone, node.quaternion.clone());
  });
  return { human, base };
}

const rest = (f: Figure) => {
  for (const [bone, q] of f.base) bone.quaternion.copy(q);
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

// Puts an arm's wrist at `target`, the elbow bent toward `pole`.
function reach(f: Figure, side: 'Left' | 'Right', target: THREE.Vector3, pole: THREE.Vector3): void {
  const { bones } = f.human;
  const [upper, lower, hand] = [bones[`upperArm${side}`], bones[`lowerArm${side}`], bones[`hand${side}`]];
  f.human.root.updateMatrixWorld(true);
  const shoulder = upper.getWorldPosition(a);
  const long = shoulder.distanceTo(lower.getWorldPosition(b));
  const short = b.distanceTo(hand.getWorldPosition(c));
  const elbow = elbowAt(shoulder, target, long, short, pole);
  aimBone(upper, lower, elbow.clone().sub(shoulder), 1);
  aimBone(lower, hand, target.clone().sub(elbow), 1);
}

// Turns a bone about a world axis.
function turn(bone: THREE.Bone, axis: THREE.Vector3, angle: number): void {
  bone.updateWorldMatrix(true, false);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  bone.quaternion.copy(world.premultiply(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()));
  bone.updateMatrixWorld(true);
}

const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

const TOWEL_ROWS = 14;
const TOWEL_ACROSS: readonly (readonly [x: number, share: number])[] = [[-0.5, -0.75], [-0.45, -0.3], [-0.4, 0.12], [-0.3, 0.72], [-0.17, 0.98], [0, 0.9], [0.17, 0.98], [0.3, 0.72], [0.4, 0.12], [0.45, -0.3], [0.5, -0.75]];
// From the small of the back to the calves, leaving the shoulders and the feet bare.
const TOWEL_ENDS = [-0.3, 0.47] as const;

// The towel over a friend, following his body and falling in folds down both sides of the table.
function towelShape(back: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, TOWEL_ACROSS.length - 1, TOWEL_ROWS - 1);
  const at = geometry.getAttribute('position');
  const top = RIAD_TABLE_SIZE.h + 0.015;
  for (let j = 0; j < TOWEL_ROWS; j++) {
    const t = j / (TOWEL_ROWS - 1);
    const z = TOWEL_ENDS[0] + (TOWEL_ENDS[1] - TOWEL_ENDS[0]) * t;
    // The seat stands proud, then the thighs fall away to the calves.
    const high = back - 0.02 + 0.055 * Math.exp(-(((z + 0.13) / 0.13) ** 2)) - 0.13 * THREE.MathUtils.smoothstep(z, -0.03, 0.45);
    for (let i = 0; i < TOWEL_ACROSS.length; i++) {
      const [x, share] = TOWEL_ACROSS[i]!;
      const hang = share < 0 ? -share : 0;
      const fold = Math.sin(z * 26 + x * 9) * (0.012 + 0.05 * hang) + Math.sin(z * 61 + i * 2) * 0.006;
      const y = share < 0 ? top + share * 0.36 + fold : top + (high - top) * share + fold * 0.5;
      at.setXYZ(j * TOWEL_ACROSS.length + i, x + (share < 0.2 ? Math.sin(z * 26) * 0.02 : 0), y, z + hang * Math.sin(i + t * 9) * 0.02);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Woven cotton: bands of colour toward both ends, a border down both sides and a knotted fringe.
const weave = (band: string, thin: string): Paint => (c, s, r) => {
  c.fillStyle = '#efe3c8';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < s; i += 3) {
    c.fillStyle = r() < 0.5 ? 'rgba(120,90,50,0.10)' : 'rgba(255,255,255,0.16)';
    c.fillRect(0, i, s, 1);
    c.fillRect(i, 0, 1, s);
  }
  for (const y of [0.05, 0.87]) {
    c.fillStyle = band;
    c.fillRect(0, y * s, s, s * 0.08);
    c.fillStyle = thin;
    for (const off of [-0.03, 0.095]) c.fillRect(0, (y + off) * s, s, s * 0.012);
    c.fillStyle = '#efe3c8';
    for (let x = 0; x < s; x += s / 16) {
      c.beginPath();
      c.moveTo(x, (y + 0.04) * s);
      c.lineTo(x + s / 32, (y + 0.012) * s);
      c.lineTo(x + s / 16, (y + 0.04) * s);
      c.lineTo(x + s / 32, (y + 0.068) * s);
      c.fill();
    }
  }
  for (const x of [0.13, 0.83]) {
    c.fillStyle = band;
    c.fillRect(x * s, 0, s * 0.04, s);
    c.fillStyle = thin;
    c.fillRect((x + 0.05) * s, 0, s * 0.012, s);
  }
};

const shout: Paint = (c, s) => {
  c.clearRect(0, 0, s, s);
  c.fillStyle = '#fff6df';
  c.strokeStyle = '#3a1a10';
  c.lineWidth = s * 0.02;
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const reach = i % 2 ? s * 0.36 : s * 0.48;
    c.lineTo(s / 2 + Math.cos(a) * reach, s / 2 + Math.sin(a) * reach * 0.62);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#c2271c';
  c.font = `900 ${s * 0.23}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('AÏE !', s / 2, s / 2);
};

// A leather slipper with its back trodden down: a flat sole, a closed vamp and a pointed toe.
function slipperShape(): THREE.BufferGeometry {
  const sole = new THREE.CylinderGeometry(0.052, 0.052, 0.014, 14).scale(1, 1, 2.3).translate(0, 0.007, 0);
  const vamp = new THREE.SphereGeometry(0.055, 14, 6, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.85, 1.5).translate(0, 0.012, 0.035);
  const toe = new THREE.ConeGeometry(0.022, 0.06, 8).rotateX(Math.PI / 2 - 0.25).translate(0, 0.02, 0.135);
  const shape = mergeGeometries([sole, vamp, toe])!;
  for (const part of [sole, vamp, toe]) part.dispose();
  return shape;
}

export function createRiadPeople(): RiadPeople {
  const group = new THREE.Group();
  group.name = 'riad-people';
  const masseurs: Figure[] = [];
  const friends = new Map<CharacterId, Figure & { key: string }>();
  const sashes = new Map<number, THREE.MeshStandardMaterial>();
  const sashShapes: THREE.BufferGeometry[] = [];
  const yells = new Map<CharacterId, number>();
  const splashes = new Map<CharacterId, number>();
  // The height of a back on a table above the floor, found from the first friend laid down.
  let back = RIAD_TABLE_SIZE.h + 0.3;
  const textures: THREE.Texture[] = [];
  const picture = (paint: Paint, seed: number) => {
    const texture = painted(256, seed, paint, false);
    if (texture) textures.push(texture);
    return texture;
  };
  const towelLooks = [['#27498c', '#b9482e'], ['#a8432c', '#2d6a5a'], ['#2d6a5a', '#c08a2c']].map(([band, thin], i) => {
    const map = picture(weave(band!, thin!), 31 + i);
    return new THREE.MeshStandardMaterial({ color: map ? 0xffffff : 0xe9e2d2, map, roughness: 1, side: THREE.DoubleSide });
  });
  const slipper = slipperShape();
  const leather = new THREE.MeshStandardMaterial({ color: 0x9c2f24, roughness: 0.55, side: THREE.DoubleSide });
  const towels = RIAD_TABLES.map((table, i) => {
    const mesh = new THREE.Mesh(undefined, towelLooks[i % towelLooks.length]);
    mesh.name = `towel-${i}`;
    mesh.position.set(table.x, table.y, table.z);
    mesh.visible = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });
  // Each friend's slippers wait on the floor, on the side his camera looks from: one draw for all of them.
  const slippers = new THREE.InstancedMesh(slipper, leather, RIAD_TABLES.length * 2);
  slippers.name = 'slippers';
  slippers.frustumCulled = false;
  group.add(slippers);
  const rest0 = new THREE.Object3D();
  const putSlippers = (i: number, shown: boolean) => {
    const table = RIAD_TABLES[i]!;
    for (const [k, along] of [0.28, 0.44].entries()) {
      rest0.position.set(table.x - masseurSide(table.x) * 0.66, table.y + 0.012, table.z + along);
      rest0.rotation.y = 0.3 * masseurSide(table.x) + (along - 0.36);
      rest0.scale.setScalar(shown ? 1 : 0);
      rest0.updateMatrix();
      slippers.setMatrixAt(i * 2 + k, rest0.matrix);
    }
    slippers.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < RIAD_TABLES.length; i++) putSlippers(i, false);
  // What the towel is before anybody kicks under it.
  let flat: Float32Array | null = null;
  const kick = (mesh: THREE.Mesh, amount: number) => {
    const at = mesh.geometry.getAttribute('position');
    for (let v = 0; v < at.count; v++) {
      const [x, z] = [flat![v * 3]!, flat![v * 3 + 2]!];
      at.setY(v, flat![v * 3 + 1]! + amount * 0.2 * Math.exp(-(((x - 0.1) / 0.14) ** 2) - (((z - 0.36) / 0.14) ** 2)));
    }
    at.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };
  const mouth = new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.15, 0.5);
  const dark = new THREE.MeshBasicMaterial({ color: 0x23080a });
  const cry = picture(shout, 40);
  const cries = RIAD_TABLES.map((table, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: cry, depthTest: false, transparent: true, opacity: cry ? 1 : 0 }));
    sprite.name = `cry-${i}`;
    sprite.position.set(table.x, table.y + 1.3, table.z - 0.95);
    sprite.visible = false;
    sprite.renderOrder = 8;
    group.add(sprite);
    return sprite;
  });

  // On the back where a move lands: a ring that closes on the spot, and a burst as the hand arrives.
  const markMaterial = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  const ringShape = new THREE.RingGeometry(0.72, 1, 24).rotateX(-Math.PI / 2);
  const burstShape = new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringShape, markMaterial(), RIAD_TABLES.length * 2);
  const bursts = new THREE.InstancedMesh(burstShape, markMaterial(), RIAD_TABLES.length * 2);
  for (const mesh of [rings, bursts]) {
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
  }
  rings.name = 'massage-rings';
  bursts.name = 'massage-bursts';

  const water = new THREE.BufferGeometry();
  const DROPS = 90;
  water.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
  const drop = painted(32, 3, glowSpot, false);
  const waterMaterial = new THREE.PointsMaterial({ ...(drop ? { map: drop } : {}), color: 0xbfe6ff, size: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const splash = new THREE.Points(water, waterMaterial);
  splash.name = 'cold-water';
  splash.visible = false;
  splash.frustumCulled = false;
  group.add(splash);

  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const pole = new THREE.Vector3();
  const hand = new THREE.Vector3();

  const mark = (mesh: THREE.InstancedMesh, at: THREE.Vector3, size: number, tint: number, strength: number) => {
    matrix.makeScale(size, 1, size).setPosition(at);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count, colour.set(tint).multiplyScalar(strength));
    mesh.count++;
  };

  const massage = (i: number, f: Figure, song: readonly SongMove[], songTime: number | null, busy: boolean, now: number) => {
    const table = RIAD_TABLES[i]!;
    const side = masseurSide(table.x);
    rest(f);
    const stroke = busy ? strokeAt(song, songTime) : null;
    const root = f.human.root;
    root.position.set(table.x + side * STAND, table.y, table.z + UPPER_BACK);
    // The figure's front is +z in its own file.
    root.rotation.set(0, (-side * Math.PI) / 2, 0);
    root.updateMatrixWorld(true);
    if (!busy) return;
    // The weight goes into a press, and the body sways with a knead.
    const press = stroke && stroke.lanes[0] === 2 ? THREE.MathUtils.smoothstep(stroke.u, -0.14, 0) - THREE.MathUtils.smoothstep(stroke.u, 0.16, 0.24) : 0;
    turn(f.human.bones.spine, Z, side * (0.34 + 0.22 * press) + (stroke ? 0 : Math.sin(now * 1.3 + i) * 0.02));
    for (const [toward, along] of [[-1, 0], [1, 1]] as const) {
      // Facing east his left hand is toward the head; facing west, his right.
      const name = (toward < 0) === (side < 0) ? 'Left' : 'Right';
      const lane = stroke?.lanes[along];
      // Between moves the palms rest and glide.
      const local = stroke ? handAt(lane!, stroke.u, toward) : hand.set(0, 0.02, toward * 0.16 + Math.sin(now * 1.6 + i) * 0.06);
      const target = new THREE.Vector3(table.x - side * local.x, table.y + back + local.y, table.z + UPPER_BACK + local.z);
      pole.set(side * 0.6, lane === 1 ? 0.2 : 0.5, toward);
      // The wrist stays a hand's length short of the spot.
      reach(f, name, target.clone().add(a.set(side * 0.09, 0.05, 0)), pole);
      if (!stroke || (stroke.lanes[0] === stroke.lanes[1] && toward === 1)) continue;
      const single = stroke.lanes[0] === stroke.lanes[1];
      const spot = new THREE.Vector3(table.x - side * 0.02, table.y + back + 0.035, table.z + UPPER_BACK + (single ? 0 : toward * 0.2));
      const tint = LANE_COLOURS[lane!];
      if (stroke.u < 0) mark(rings, spot, 0.11 + -stroke.u * 0.55, tint, 1);
      else mark(bursts, spot, Math.max(0.001, 0.13 - stroke.u * 0.5), tint, 1);
    }
  };

  const figureOf = (friend: RiadFriend): (Figure & { key: string }) | null => {
    const pose = friend.place === 'tea' ? 'sit' : 'idle';
    const key = `${JSON.stringify(friend.appearance)} ${friend.place}`;
    let found = friends.get(friend.id);
    if (found && found.key !== key) {
      found.human.root.removeFromParent();
      disposeHuman(found.human);
      found = undefined;
    }
    if (!found) {
      const own = lookFor(friend.appearance);
      // On the table he is bare to the towel; elsewhere in a white bathrobe and slippers.
      const look: HumanLook = friend.place === 'table' ? { ...own, robe: own.skin, shoes: own.skin, hat: 'none', glasses: 'none' } : { ...own, robe: ROBE, shoes: SLIPPERS, hat: 'none' };
      const made = figure(look, pose, (human) => {
        const open = new THREE.Mesh(mouth, dark);
        open.name = 'open-mouth';
        open.visible = false;
        human.root.updateMatrixWorld(true);
        const head = human.root.worldToLocal(human.bones.head.getWorldPosition(new THREE.Vector3()));
        attachToBone(human, human.bones.head, open, new THREE.Vector3(0, head.y + 0.035, head.z + 0.125));
      });
      if (!made) return null;
      found = { ...made, key };
      found.human.root.name = `friend-${friend.id}`;
      friends.set(friend.id, found);
      group.add(found.human.root);
    }
    return found;
  };

  const lay = (friend: RiadFriend, f: Figure, now: number) => {
    const table = RIAD_TABLES[friend.table]!;
    // Toward his camera.
    const open = -masseurSide(table.x);
    const root = f.human.root;
    rest(f);
    root.rotation.order = 'YXZ';
    root.rotation.set(Math.PI / 2, Math.PI, 0);
    root.scale.setScalar(HUMAN_SCALE * LYING);
    root.position.set(table.x, table.y + RIAD_TABLE_SIZE.h + 0.2, table.z + 0.73);
    root.updateMatrixWorld(true);
    const towel = towels[friend.table]!;
    if (!flat) back = f.human.bones.neck.parent!.getWorldPosition(a).y - table.y + 0.13;
    if (!towel.geometry.getAttribute('position')) {
      towel.geometry = towelShape(back);
      flat ??= Float32Array.from(towel.geometry.getAttribute('position').array);
    }
    const yelled = now - (yells.get(friend.id) ?? -Infinity);
    const soaked = now - (splashes.get(friend.id) ?? -Infinity);
    const jerk = Math.max(yelled < YELL_SECONDS ? Math.sin((yelled / YELL_SECONDS) * Math.PI) : 0, soaked < SPLASH_SECONDS ? Math.sin((soaked / SPLASH_SECONDS) * Math.PI) : 0);
    const gone = friend.out === true && soaked >= SPLASH_SECONDS;
    const throb = jerk > 0 ? jerk * Math.abs(Math.sin(Math.min(yelled, soaked) * 13)) : 0;
    if (gone) {
      // The head rolls aside and one arm slides off the table.
      turn(f.human.bones.head, Z, open * 0.9);
      reach(f, open > 0 ? 'Left' : 'Right', new THREE.Vector3(table.x + open * 0.6, table.y + 0.22, table.z - 0.45), pole.set(open, 0, 0));
    } else if (jerk > 0) {
      // Head up and mouth open, and one leg going under the towel.
      turn(f.human.bones.spine, X, jerk * 0.1);
      turn(f.human.bones.neck, X, jerk * 0.5);
      turn(f.human.bones.head, X, jerk * 0.6);
      turn(f.human.bones.head, Z, open * (0.55 + jerk * 0.85));
      const shin = root.getObjectByName('calf_l') as THREE.Bone | undefined;
      if (shin) turn(shin, X, -throb * 0.6);
    } else {
      turn(f.human.bones.head, Z, open * 0.55);
    }
    kick(towel, gone ? 0 : throb);
    root.getObjectByName('open-mouth')!.visible = jerk > 0.2 && !gone;
    const bubble = cries[friend.table]!;
    bubble.visible = yelled < YELL_SECONDS;
    bubble.scale.setScalar(0.2 + 0.2 * Math.min(1, yelled * 7));
  };

  return {
    group,
    update({ now, friends: here, song, songTime }) {
      if (!masseurs.length) {
        for (let i = 0; i < CHARACTER_IDS.length; i++) {
          const own = MASSEURS[i]!;
          const made = figure(own.look, 'idle', (human) => dress(human, own, sashes, sashShapes));
          if (!made) break;
          made.human.root.scale.set(HUMAN_SCALE * own.wide, HUMAN_SCALE * own.tall, HUMAN_SCALE * own.wide);
          made.human.root.name = `masseur-${i}`;
          for (const side of ['Left', 'Right'] as const) made.human.bones[`hand${side}`].scale.setScalar(HAND_SCALE);
          masseurs.push(made);
          group.add(made.human.root);
        }
      }
      for (const [id, f] of friends) if (!here.some((friend) => friend.id === id)) f.human.root.visible = false;
      for (const mesh of [...towels, ...cries]) mesh.visible = false;
      for (let i = 0; i < RIAD_TABLES.length; i++) putSlippers(i, here.some((f) => f.place === 'table' && f.table === i));
      rings.count = bursts.count = 0;
      splash.visible = false;
      const busy = new Set<number>();
      for (const friend of here) {
        const f = figureOf(friend);
        if (!f) continue;
        const root = f.human.root;
        root.visible = true;
        root.scale.setScalar(HUMAN_SCALE);
        if (friend.place === 'table') {
          lay(friend, f, now);
          towels[friend.table]!.visible = true;
          if (!friend.out) busy.add(friend.table);
          const soaked = now - (splashes.get(friend.id) ?? -Infinity);
          if (soaked < SPLASH_SECONDS) {
            const table = RIAD_TABLES[friend.table]!;
            const at = water.getAttribute('position');
            for (let i = 0; i < DROPS; i++) {
              const t = soaked - (i % 9) * 0.025;
              const angle = i * 2.4;
              const out = t < 0.4 ? 0.08 + (i % 5) * 0.03 : 0.1 + (t - 0.4) * (0.5 + (i % 7) * 0.12);
              const y = t < 0.4 ? table.y + back + 1.4 - t * t * 9 : table.y + back + (t - 0.4) * (1.6 - (i % 4) * 0.3) - (t - 0.4) ** 2 * 5;
              at.setXYZ(i, table.x + Math.cos(angle) * out, t < 0 ? -10 : y, table.z - 0.55 + Math.sin(angle) * out);
            }
            at.needsUpdate = true;
            splash.visible = true;
          }
        } else if (friend.place === 'tea') {
          rest(f);
          const seat = seatedAt(RIAD_TEA[friend.table]!, 0.47);
          root.position.set(seat.x, seat.y, seat.z);
          root.rotation.set(0, seat.yaw + Math.PI, 0);
        } else {
          rest(f);
          root.position.set(friend.x ?? 0, friend.y ?? 0, friend.z ?? 0);
          root.rotation.set(0, (friend.yaw ?? 0) + Math.PI, 0);
        }
      }
      masseurs.forEach((m, i) => massage(i, m, song, songTime, busy.has(i), now));
      for (const mesh of [rings, bursts]) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    yell: (id, now) => void yells.set(id, now),
    coldWater: (id, now) => void splashes.set(id, now),
    dispose() {
      for (const f of [...masseurs, ...friends.values()]) disposeHuman(f.human);
      for (const mesh of towels) mesh.geometry.dispose();
      for (const sprite of cries) sprite.material.dispose();
      for (const thing of [...towelLooks, ...textures, ...sashes.values(), ...sashShapes, slipper, leather, mouth, dark]) thing.dispose();
      water.dispose();
      drop?.dispose();
      for (const thing of [waterMaterial, rings.material as THREE.Material, bursts.material as THREE.Material, ringShape, burstShape, rings, bursts]) thing.dispose();
      group.removeFromParent();
    },
  };
}
