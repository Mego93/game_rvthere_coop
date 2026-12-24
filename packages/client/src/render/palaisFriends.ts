import { CASINO_LUIZ, PALAIS_DANCES, PALAIS_LUIZ, PALAIS_SEATS, casinoFloorAt, defaultAppearance, dinnerSeat, type CharacterId, type DinnerView, type PlayerSnapshot, type TipGesture } from '@lodgy/shared';
import * as THREE from 'three';
import { HUMAN_BONES } from './humanRig';
import { aimBone, seatedAt, type ArmPose as ArmWays } from './palaisFigures';
import { POSES } from './palaisPeople';
import { painted } from './palaisProps';
import { createPlayerMesh, disposePlayerMesh, placePlayerMesh, playEmote, seatPlayerMesh } from './playerMesh';

// The friends' own figures at the dinner: in their chairs, dancing, clapping, getting out of a tip.
export interface DinnerFriends {
  // Places and poses one friend's figure (made by createPlayerMesh); false when the game should place it as usual.
  // `now` is in s on the clock placePlayerMesh is given.
  act(mesh: THREE.Group, player: PlayerSnapshot, id: CharacterId, view: DinnerView | null | undefined, seconds: number, now: number): boolean;
  // Someone on foot who talks with his hands and shakes his head.
  complain(mesh: THREE.Group, player: PlayerSnapshot, seconds: number, now: number): void;
  // The table laughs at one who paid alone.
  laugh(id: CharacterId, now: number): void;
}

// A dining chair's seat above the floor.
export const CHAIR_SEAT = 0.47;
const NEAR_PLACE = 0.7;
const LAUGH_SECONDS = 2.5;
const EMOTE_EVERY = 2.4;

interface State {
  saved: Map<THREE.Object3D, THREE.Quaternion>;
  weight: number;
  arms: ArmWays;
  tilt: number;
  props: Partial<Record<'menu' | 'phone', THREE.Mesh>>;
  danced: number;
}

// Shared by every figure and kept for the life of the page.
let shapes: { card: THREE.BufferGeometry; phone: THREE.BufferGeometry; material: THREE.Material } | null = null;
function propShapes() {
  return (shapes ??= {
    // A card in a gilt edge with a red band, which reads across a dim table.
    card: painted([
      [new THREE.BoxGeometry(0.24, 0.3, 0.012), 0xb08a3a],
      [new THREE.BoxGeometry(0.21, 0.27, 0.016), 0xd8c494],
      [new THREE.BoxGeometry(0.21, 0.05, 0.02).translate(0, 0.06, 0), 0x7a1424],
      ...[-0.02, -0.055, -0.09].map((y) => [new THREE.BoxGeometry(0.14, 0.008, 0.02).translate(0, y, 0), 0x5a3a20] as const),
    ]),
    phone: painted([[new THREE.BoxGeometry(0.02, 0.125, 0.062), 0x1c1c22], [new THREE.BoxGeometry(0.022, 0.03, 0.02).translate(0, 0.035, 0), 0x6a7088]]),
    material: new THREE.MeshBasicMaterial({ vertexColors: true }),
  });
}

const PHONE_ARMS: ArmWays = { right: [[0.55, -0.75, 0.2], [-0.5, 0.85, 0.02]] };
const MENU_ARMS: ArmWays = { left: [[0.25, -0.8, 0.55], [-0.35, 0.75, 0.5]], right: [[0.25, -0.8, 0.55], [-0.35, 0.75, 0.5]] };

const gestureArms = (gesture: TipGesture): ArmWays => (gesture === 'menu' ? MENU_ARMS : gesture === 'phone' ? PHONE_ARMS : POSES.folded());

// Hands meet on the beat and part between.
function clapArms(beat: number): ArmWays {
  const open = Math.abs(Math.sin(beat * Math.PI));
  const side = [[0.4, -0.72, 0.6], [-0.62 + open * 0.55, 0.3, 0.72]] as const;
  return { left: side, right: side };
}

export function createDinnerFriends(): DinnerFriends {
  const states = new WeakMap<THREE.Group, State>();
  let laughing: { id: CharacterId; until: number } | null = null;
  const world = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const scratch = new THREE.Quaternion();

  const stateOf = (mesh: THREE.Group): State => {
    let found = states.get(mesh);
    if (!found) states.set(mesh, (found = { saved: new Map(), weight: 0, arms: {}, tilt: 0, props: {}, danced: -EMOTE_EVERY }));
    return found;
  };
  // The mixer writes a bone only when its value changes, so what was turned by hand is put back first.
  const restore = (state: State) => {
    for (const [bone, q] of state.saved) bone.quaternion.copy(q);
    state.saved.clear();
  };
  const keep = (state: State, bone: THREE.Object3D) => {
    if (!state.saved.has(bone)) state.saved.set(bone, bone.quaternion.clone());
  };

  const prop = (mesh: THREE.Group, state: State, kind: 'menu' | 'phone'): THREE.Mesh => {
    let found = state.props[kind];
    if (!found) {
      const s = propShapes();
      found = new THREE.Mesh(kind === 'menu' ? s.card : s.phone, s.material);
      found.name = kind === 'menu' ? 'menu-card' : 'hand-phone';
      mesh.add(found);
      state.props[kind] = found;
    }
    return found;
  };

  // Aims the arms and tips the head of a posed figure, easing in and out.
  const pose = (mesh: THREE.Group, state: State, arms: ArmWays | null, tilt: number, seconds: number) => {
    const quick = Math.min(1, seconds * 8);
    if (arms) state.arms = arms;
    state.weight += ((arms ? 1 : 0) - state.weight) * quick;
    state.tilt += (tilt - state.tilt) * quick;
    mesh.updateMatrixWorld(true);
    const body = mesh.children[0]!;
    const facing = body.getWorldQuaternion(turn);
    const bone = (name: string) => body.getObjectByName(name) as THREE.Bone | undefined;
    if (state.weight > 0.01) {
      for (const side of ['left', 'right'] as const) {
        const wanted = state.arms[side];
        if (!wanted) continue;
        const [upper, lower, hand] = side === 'left'
          ? [bone(HUMAN_BONES.upperArmLeft), bone(HUMAN_BONES.lowerArmLeft), bone(HUMAN_BONES.handLeft)]
          : [bone(HUMAN_BONES.upperArmRight), bone(HUMAN_BONES.lowerArmRight), bone(HUMAN_BONES.handRight)];
        if (!upper || !lower || !hand) continue;
        const sign = side === 'left' ? 1 : -1;
        keep(state, upper);
        keep(state, lower);
        aimBone(upper, lower, world.set(wanted[0][0] * sign, wanted[0][1], wanted[0][2]).applyQuaternion(facing), state.weight);
        aimBone(lower, hand, world.set(wanted[1][0] * sign, wanted[1][1], wanted[1][2]).applyQuaternion(facing), state.weight);
      }
    }
    if (Math.abs(state.tilt) <= 0.01) return;
    // Back about the figure's own side axis, the neck and the head each taking a share.
    for (const [name, share] of [[HUMAN_BONES.neck, 0.45], [HUMAN_BONES.head, 0.55]] as const) {
      const part = bone(name);
      if (!part) continue;
      keep(state, part);
      part.updateWorldMatrix(true, false);
      const back = new THREE.Quaternion().setFromAxisAngle(world.set(1, 0, 0).applyQuaternion(facing), -state.tilt * share);
      const now = part.getWorldQuaternion(new THREE.Quaternion()).premultiply(back);
      part.quaternion.copy(now.premultiply(part.parent!.getWorldQuaternion(scratch).invert()));
      part.updateMatrixWorld(true);
    }
  };

  // The card stands before the face, the phone lies in the right hand.
  const hold = (mesh: THREE.Group, state: State, gesture: TipGesture | undefined) => {
    for (const kind of ['menu', 'phone'] as const) {
      if (gesture !== kind) {
        if (state.props[kind]) state.props[kind].visible = false;
        continue;
      }
      const thing = prop(mesh, state, kind);
      thing.visible = true;
      mesh.updateMatrixWorld(true);
      const at = mesh.getObjectByName(kind === 'menu' ? HUMAN_BONES.head : HUMAN_BONES.handRight)!.getWorldPosition(world);
      mesh.worldToLocal(at);
      // The figure faces -Z in its own frame.
      if (kind === 'menu') thing.position.set(at.x, at.y - 0.09, at.z - 0.27);
      else thing.position.set(at.x, at.y + 0.04, at.z);
    }
  };

  return {
    complain(mesh, player, seconds, now) {
      const state = stateOf(mesh);
      restore(state);
      placePlayerMesh(mesh, player, seconds, now);
      pose(mesh, state, POSES.talk(now * 1.6), 0, seconds);
      mesh.rotation.y = player.yaw + Math.sin(now * 5) * 0.12;
    },
    laugh(id, now) {
      laughing = { id, until: now + LAUGH_SECONDS };
    },
    act(mesh, player, id, view, seconds, now) {
      const state = stateOf(mesh);
      restore(state);
      const off = () => {
        state.weight = 0;
        state.tilt = 0;
        hold(mesh, state, undefined);
        return false;
      };
      if (!view || view.part === 'arrival') return off();
      const wave = view.wave;
      const finale = view.finale;
      const near = (p: { x: number; z: number }) => Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < NEAR_PLACE;
      const spot = wave?.accepted.includes(id) ? PALAIS_DANCES.find((d) => near(d.friend)) : undefined;
      const stars = id === 'luiz' && view.part === 'finale';
      if (spot || stars) {
        const level = finale?.level ?? 0;
        const yaw = spot ? spot.friend.yaw : player.yaw;
        placePlayerMesh(mesh, { ...player, yaw, gun: undefined, stance: undefined }, seconds, now);
        if (now - state.danced >= EMOTE_EVERY) {
          state.danced = now;
          playEmote(mesh, 'dance', now);
        }
        // Side to side with the music, Luiz higher and wider with every level.
        const swing = stars ? 0.25 + level * 0.14 : 0.18;
        mesh.rotation.y = yaw + Math.sin(now * (stars ? 3 + level : 2.6)) * swing;
        if (stars) mesh.position.y += Math.abs(Math.sin(now * (4 + level * 0.8))) * (0.03 + level * 0.025);
        hold(mesh, state, undefined);
        pose(mesh, state, stars ? POSES.grace(now * (1.4 + level * 0.5)) : POSES.hands(now), 0, seconds);
        return true;
      }
      const seat = PALAIS_SEATS.find((s) => s.id === dinnerSeat(id))!.seat;
      if (!near(seat)) return off();
      const sat = seatedAt(seat, CHAIR_SEAT);
      seatPlayerMesh(mesh, 'sit', seconds, now);
      mesh.position.set(sat.x, sat.y, sat.z);
      mesh.rotation.set(0, sat.yaw, 0);
      const gesture = view.friends[id]?.gesture;
      let arms: ArmWays | null = null;
      let tilt = 0;
      if (gesture) {
        arms = gestureArms(gesture);
        if (gesture === 'ceiling') tilt = 0.8;
      } else if (laughing && now < laughing.until && laughing.id !== id) {
        arms = clapArms(now * 2.5);
        tilt = 0.25 + Math.sin(now * 16) * 0.1;
      } else if (wave && wave.accepted.length > 0 && wave.beatStartIn <= 0 && -wave.beatStartIn < wave.beats * wave.period) arms = clapArms(-wave.beatStartIn / wave.period);
      else if (finale && finale.beatStartIn <= 0) arms = clapArms(-finale.beatStartIn / finale.period);
      pose(mesh, state, arms, tilt, seconds);
      hold(mesh, state, gesture);
      return true;
    },
  };
}

export interface LuizGuest {
  // At his place, acting as a friend would; null or an arrival hides him.
  dinner(view: DinnerView | null | undefined, friends: DinnerFriends, seconds: number, now: number): void;
  // Beside the roulette, complaining.
  casino(present: boolean, friends: DinnerFriends, seconds: number, now: number): void;
  dispose(): void;
}

// Luiz as a figure of the evening when nobody plays him; he is made only when first needed.
export function createLuizGuest(parent: THREE.Object3D, light: (figure: THREE.Object3D) => void): LuizGuest {
  let mesh: THREE.Group | null = null;
  const figure = () => {
    if (!mesh) {
      mesh = createPlayerMesh('Luiz', '#d9a441', defaultAppearance('luiz'));
      mesh.name = 'luiz-guest';
      parent.add(mesh);
      light(mesh);
    }
    mesh.visible = true;
    return mesh;
  };
  const snapshot = (at: { x: number; y: number; z: number; yaw: number }): PlayerSnapshot =>
    ({ playerId: 'luiz-guest', pos: { x: at.x, y: at.y, z: at.z }, yaw: at.yaw, seat: null, downed: null, respawnIn: null, hands: null }) as unknown as PlayerSnapshot;
  const hide = () => void (mesh && (mesh.visible = false));
  return {
    dinner(view, friends, seconds, now) {
      if (!view?.luizGuest || view.part === 'arrival') return hide();
      const at = view.part === 'finale' ? PALAIS_LUIZ.finale : PALAIS_SEATS.find((s) => s.id === PALAIS_LUIZ.seat)!.seat;
      friends.act(figure(), snapshot(at), 'luiz', view, seconds, now);
    },
    casino(present, friends, seconds, now) {
      if (!present) return hide();
      friends.complain(figure(), snapshot({ ...CASINO_LUIZ, y: casinoFloorAt(CASINO_LUIZ.x, CASINO_LUIZ.z) ?? 0 }), seconds, now);
    },
    dispose() {
      if (!mesh) return;
      mesh.removeFromParent();
      disposePlayerMesh(mesh);
      mesh = null;
    },
  };
}
