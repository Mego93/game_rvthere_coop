import {
  CHARACTER_IDS, RIAD_MASSEURS, RIAD_TABLES, RIAD_TABLE_SIZE, RIAD_TEA,
  type Appearance, type CharacterId, type SongMove,
} from '@lodgy/shared';
import * as THREE from 'three';
import { HUMAN_SCALE } from './humanMotion';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from './humanRig';
import { aimBone, seatedAt } from './palaisFigures';
import { LANE_COLOURS, elbowAt, handAt, strokeAt } from './riadActing';
import { glowSpot } from './riadFront';
import { painted } from './villaKit';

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

const YELL_SECONDS = 0.8;
const SPLASH_SECONDS = 1.1;
const ROBE = '#f4f0e8';
const UNIFORM = '#26232e';
// How far from the table's middle a masseur stands, nearer than his place so that his hands reach.
const STAND = 0.66;
// m toward the head from the table's middle: the middle of the upper back.
const UPPER_BACK = -0.36;
// The game's figures are short; lying, a friend is drawn a little longer so that he fills his table.
const LYING = 1.15;
const HAND_SCALE = 1.45;

const masseurLook = (i: number): HumanLook => ({
  skin: ['#a9744f', '#c68e63', '#8d5a3b', '#b9855a', '#d2a075', '#9c6b48'][i]!,
  top: UNIFORM, trousers: UNIFORM, shoes: '#141216',
  hair: { style: i % 3 === 0 ? 'short' : i % 3 === 1 ? 'swept' : 'long', colour: '#18120f' },
  facial: i % 2 ? 'none' : i % 3 ? 'moustache' : 'beard',
  outfit: 'sweatshirt', glasses: 'none', hat: 'none', face: (i + 3) % 6,
});

interface Figure {
  human: Human;
  base: Map<THREE.Bone, THREE.Quaternion>;
}

// Stood once in the middle of its idle clip; every later pose starts from there, so nothing drifts.
function figure(look: HumanLook, clip: 'idle' | 'sit' = 'idle'): Figure | null {
  const human = createHuman(look);
  if (!human) return null;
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

// The towel over a friend: from the shoulders to the feet, hanging down both sides of the table.
function towelShape(back: number): THREE.BufferGeometry {
  const rows: readonly (readonly [z: number, high: number])[] = [[-0.55, back - 0.09], [-0.42, back - 0.02], [-0.12, back], [0.25, back - 0.07], [0.55, back - 0.07], [0.82, back - 0.01], [0.97, RIAD_TABLE_SIZE.h + 0.06]];
  const half = RIAD_TABLE_SIZE.w / 2 + 0.03;
  const across: readonly (readonly [x: number, share: number])[] = [[-half - 0.02, -0.9], [-half, 0.05], [-0.31, 0.7], [-0.2, 0.97], [0, 1], [0.2, 0.97], [0.31, 0.7], [half, 0.05], [half + 0.02, -0.9]];
  const geometry = new THREE.PlaneGeometry(1, 1, across.length - 1, rows.length - 1);
  const at = geometry.getAttribute('position');
  for (let j = 0; j < rows.length; j++) {
    const [z, high] = rows[j]!;
    for (let i = 0; i < across.length; i++) {
      const [x, share] = across[i]!;
      const lift = high - RIAD_TABLE_SIZE.h - 0.02;
      at.setXYZ(j * across.length + i, x, RIAD_TABLE_SIZE.h + 0.02 + lift * share + (share < 0 ? Math.sin(z * 14 + x) * 0.03 : 0), z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createRiadPeople(): RiadPeople {
  const group = new THREE.Group();
  group.name = 'riad-people';
  const masseurs: Figure[] = [];
  const friends = new Map<CharacterId, Figure & { key: string }>();
  const yells = new Map<CharacterId, number>();
  const splashes = new Map<CharacterId, number>();
  // The height of a back on a table above the floor, found from the first friend laid down.
  let back = RIAD_TABLE_SIZE.h + 0.3;
  let towel: THREE.BufferGeometry | null = null;
  const towelMaterial = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 1, side: THREE.DoubleSide });
  const towels = RIAD_TABLES.map((table, i) => {
    const mesh = new THREE.Mesh(undefined, towelMaterial);
    mesh.name = `towel-${i}`;
    mesh.position.set(table.x, table.y, table.z);
    mesh.visible = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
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
  const waterMaterial = new THREE.PointsMaterial({ ...(drop ? { map: drop } : {}), color: 0xbfe6ff, size: 0.11, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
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
    rest(f);
    const stroke = busy ? strokeAt(song, songTime) : null;
    const root = f.human.root;
    root.position.set(RIAD_MASSEURS[i]!.x + (0.85 - STAND), table.y, table.z + UPPER_BACK);
    // The figure's front is +z in its own file, where a yaw of the game has it at -z.
    root.rotation.set(0, Math.PI / 2, 0);
    root.updateMatrixWorld(true);
    if (!busy) return;
    // The weight goes into a press, and the body sways with a knead.
    const press = stroke && stroke.lanes[0] === 2 ? THREE.MathUtils.smoothstep(stroke.u, -0.14, 0) - THREE.MathUtils.smoothstep(stroke.u, 0.16, 0.24) : 0;
    turn(f.human.bones.spine, Z, -(0.34 + 0.22 * press) + (stroke ? 0 : Math.sin(now * 1.3 + i) * 0.02));
    for (const [side, name, along] of [[-1, 'Left', 0], [1, 'Right', 1]] as const) {
      const lane = stroke?.lanes[along];
      // Between moves the palms rest and glide.
      const local = stroke ? handAt(lane!, stroke.u, side) : hand.set(0, 0.02, side * 0.16 + Math.sin(now * 1.6 + i) * 0.06);
      const target = new THREE.Vector3(table.x + local.x, table.y + back + local.y, table.z + UPPER_BACK + local.z);
      pole.set(-0.6, lane === 1 ? 0.2 : 0.5, side);
      // The wrist stays a hand's length short of the spot.
      reach(f, name, target.clone().add(a.set(-0.09, 0.05, 0)), pole);
      if (!stroke || (stroke.lanes[0] === stroke.lanes[1] && side === 1)) continue;
      const single = stroke.lanes[0] === stroke.lanes[1];
      const spot = new THREE.Vector3(table.x + 0.02, table.y + back + 0.035, table.z + UPPER_BACK + (single ? 0 : side * 0.2));
      const tint = LANE_COLOURS[lane!];
      if (stroke.u < 0) mark(rings, spot, 0.11 + -stroke.u * 0.55, tint, 1);
      else mark(bursts, spot, Math.max(0.001, 0.13 - stroke.u * 0.5), tint, 1);
    }
  };

  const figureOf = (friend: RiadFriend): (Figure & { key: string }) | null => {
    const pose = friend.place === 'tea' ? 'sit' : 'idle';
    const key = `${JSON.stringify(friend.appearance)} ${pose}`;
    let found = friends.get(friend.id);
    if (found && found.key !== key) {
      found.human.root.removeFromParent();
      disposeHuman(found.human);
      found = undefined;
    }
    if (!found) {
      // A white bathrobe over whatever he came in.
      const made = figure({ ...lookFor(friend.appearance), robe: ROBE, hat: 'none' }, pose);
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
    const root = f.human.root;
    rest(f);
    root.rotation.order = 'YXZ';
    root.rotation.set(Math.PI / 2, Math.PI, 0);
    root.scale.setScalar(HUMAN_SCALE * LYING);
    root.position.set(table.x, table.y + RIAD_TABLE_SIZE.h + 0.2, table.z + 0.73);
    root.updateMatrixWorld(true);
    if (!towel) {
      back = f.human.bones.neck.parent!.getWorldPosition(a).y - table.y + 0.13;
      towel = towelShape(back);
    }
    const yelled = now - (yells.get(friend.id) ?? -Infinity);
    const soaked = now - (splashes.get(friend.id) ?? -Infinity);
    const jerk = Math.max(yelled < YELL_SECONDS ? Math.sin((yelled / YELL_SECONDS) * Math.PI) : 0, soaked < SPLASH_SECONDS ? Math.sin((soaked / SPLASH_SECONDS) * Math.PI) : 0);
    if (friend.out && soaked >= SPLASH_SECONDS) {
      // Gone: the head rolls aside and one arm slides off the table.
      turn(f.human.bones.head, Z, 0.7);
      reach(f, 'Right', new THREE.Vector3(table.x + 0.62, table.y + 0.2, table.z - 0.45), pole.set(1, 0, 0));
    } else if (jerk > 0) {
      turn(f.human.bones.spine, X, jerk * 0.35);
      turn(f.human.bones.head, X, jerk * 0.6);
      for (const [end, way] of [['l', 1], ['r', -1]] as const) {
        const shin = root.getObjectByName(`calf_${end}`) as THREE.Bone | undefined;
        if (shin) turn(shin, X, -jerk * 0.9 * Math.abs(Math.sin(yelled * 14 + way)));
      }
      for (const side of ['Left', 'Right'] as const) reach(f, side, new THREE.Vector3(table.x + (side === 'Left' ? -0.42 : 0.42), table.y + RIAD_TABLE_SIZE.h + 0.08 + jerk * 0.25, table.z - 0.75), pole.set(side === 'Left' ? -1 : 1, 0.5, 0));
    } else {
      turn(f.human.bones.head, Z, 0.25);
    }
  };

  return {
    group,
    update({ now, friends: here, song, songTime }) {
      if (!masseurs.length) {
        for (let i = 0; i < CHARACTER_IDS.length; i++) {
          const made = figure(masseurLook(i));
          if (!made) break;
          made.human.root.name = `masseur-${i}`;
          for (const side of ['Left', 'Right'] as const) made.human.bones[`hand${side}`].scale.setScalar(HAND_SCALE);
          masseurs.push(made);
          group.add(made.human.root);
        }
      }
      for (const [id, f] of friends) if (!here.some((friend) => friend.id === id)) f.human.root.visible = false;
      for (const mesh of towels) mesh.visible = false;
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
          towels[friend.table]!.geometry = towel!;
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
      towel?.dispose();
      water.dispose();
      drop?.dispose();
      for (const thing of [towelMaterial, waterMaterial, rings.material as THREE.Material, bursts.material as THREE.Material, ringShape, burstShape, rings, bursts]) thing.dispose();
      group.removeFromParent();
    },
  };
}
