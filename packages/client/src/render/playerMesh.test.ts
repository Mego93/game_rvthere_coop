import { CHARACTER_IDS, CHARACTER_SCALE, PLAYER_HEIGHT, PLAYER_RADIUS, defaultAppearance, type Appearance, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { CHARACTER_LOOKS } from './characterLooks';
import type { HumanPart } from './humanRig';
import { loadHumanSources } from './modelTestHelper';
import type { HumanSources } from './models';
import { GOLF_STAND_BACK, HEAD_RADIUS, NAME_TAG_FULL, NAME_TAG_OFFSET, createPlayerMesh, disposePlayerMesh, nameTagScale, placePlayerMesh, playEmote, playGetUp, playGolfStroke, playShot, seatPlayerMesh, setGolfClub, setNameVisible } from './playerMesh';

const shared = { geometry: new THREE.BoxGeometry(0.1, 0.1, 0.4), material: new THREE.MeshStandardMaterial() };
shared.geometry.userData.shared = true;
shared.material.userData.shared = true;

const loaded = vi.hoisted(() => ({ sources: null as unknown, human: null as unknown }));

// The handgun and the driver are one plain box each.
vi.mock('./models', () => ({
  humanSources: () => loaded.sources as HumanSources | null,
  hasModel: () => true,
  instantiate: () => new THREE.Group().add(new THREE.Mesh(shared.geometry, shared.material)),
  shadowed: (root: THREE.Object3D) => {
    root.traverse((node) => {
      node.castShadow = true;
    });
    return root;
  },
}));

beforeAll(async () => {
  const context = new Proxy({}, { get: () => vi.fn() });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  loaded.human = loaded.sources = await loadHumanSources();
});

afterEach(() => {
  loaded.sources = loaded.human;
});

// The capsule that stands in when the human's files did not load.
const fallback = () => {
  loaded.sources = null;
  return createPlayerMesh('Amal', '#e0a030');
};

const snapshot = (over: Record<string, unknown> = {}) => ({ playerId: 'p1', pos: { x: 0, y: 0, z: 0 }, yaw: 0, downed: null, seat: null, hands: null, hold: null, vy: 0, grounded: true, ...over }) as unknown as PlayerSnapshot;
const at = (x: number, z: number, over: Record<string, unknown> = {}) => snapshot({ pos: { x, y: 0, z }, ...over });

const bone = (mesh: THREE.Group, name: string) => mesh.getObjectByName(name) as THREE.Bone;
const where = (mesh: THREE.Group, name: string) => {
  mesh.updateMatrixWorld(true);
  return bone(mesh, name).getWorldPosition(new THREE.Vector3());
};
// The direction from one bone to the next, in the world.
const along = (mesh: THREE.Group, from: string, to: string) => where(mesh, to).sub(where(mesh, from)).normalize();
const skinned = (mesh: THREE.Group) => {
  const found: THREE.SkinnedMesh[] = [];
  mesh.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node as THREE.SkinnedMesh);
  });
  return found;
};
const parts = (mesh: THREE.Group) => skinned(mesh).flatMap((child) => child.geometry.userData.parts as HumanPart[]);
// Places the figure over `seconds` at 20 frames a second, starting at clock `from`.
const hold = (mesh: THREE.Group, player: PlayerSnapshot, seconds: number, from = 0) => {
  for (let t = 0.05; t <= seconds + 1e-9; t += 0.05) placePlayerMesh(mesh, player, 0.05, from + t);
};

test('the figure stands at its position with its feet on it, PLAYER_HEIGHT tall, facing -Z', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
  hold(mesh, at(2, 3), 0.5);
  expect(mesh.position.toArray()).toEqual([2, 0, 3]);
  expect(where(mesh, 'Head').y).toBeGreaterThan(PLAYER_HEIGHT * 0.8);
  expect(where(mesh, 'foot_r').y).toBeLessThan(0.15);
  // Front -Z: the nose side of the right foot, and the right hand on +X.
  expect(where(mesh, 'ball_r').z).toBeLessThan(where(mesh, 'foot_r').z);
  expect(where(mesh, 'upperarm_r').x).toBeGreaterThan(where(mesh, 'upperarm_l').x);
  const tall = new THREE.Box3();
  for (const child of skinned(mesh)) {
    child.computeBoundingBox();
    tall.union(new THREE.Box3().setFromObject(child));
  }
  expect(tall.max.y).toBeCloseTo(PLAYER_HEIGHT, 1);
  expect(tall.min.y).toBeCloseTo(0, 1);
});

test('M4: a player standing stays idle and one that moves steps', () => {
  const still = createPlayerMesh('A', '#e0a030');
  const mover = createPlayerMesh('B', '#e0a030');
  const spread = (mesh: THREE.Group) => Math.abs(where(mesh, 'foot_r').z - where(mesh, 'foot_l').z);
  let widest = 0;
  for (let i = 0; i < 40; i++) {
    placePlayerMesh(still, at(0, 0), 0.05);
    placePlayerMesh(mover, at(0, -i * 0.2), 0.05);
    widest = Math.max(widest, spread(mover));
  }
  expect(spread(still)).toBeLessThan(0.2);
  expect(widest).toBeGreaterThan(0.4);
});

test('U2: the name label can be hidden', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  expect(mesh.getObjectByName('label')!.visible).toBe(true);
  setNameVisible(mesh, false);
  expect(mesh.getObjectByName('label')!.visible).toBe(false);
});

test('A3: disposing a player frees its own skeleton and leaves the shared geometry and material alone', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  const skeleton = vi.spyOn(skinned(mesh)[0]!.skeleton, 'dispose');
  const spies = [vi.spyOn(shared.geometry, 'dispose'), vi.spyOn(shared.material, 'dispose')];
  for (const child of skinned(mesh)) spies.push(vi.spyOn(child.geometry, 'dispose'), vi.spyOn(child.material as THREE.Material, 'dispose'));
  disposePlayerMesh(mesh);
  expect(skeleton).toHaveBeenCalled();
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

test('rule 5: a crouch and a slide are clips, not a squashed or tipped mesh, and the name follows the head', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  const label = mesh.getObjectByName('label')!;
  hold(mesh, snapshot(), 0.5);
  const standing = { head: where(mesh, 'Head').y, label: label.position.y };
  for (const stance of ['crouch', 'slide']) {
    hold(mesh, snapshot({ stance }), 0.5);
    expect(mesh.rotation.x, stance).toBe(0);
    for (const child of mesh.children) expect(child.scale.y, stance).toBe(child.name === 'label' ? 0.25 : CHARACTER_SCALE);
    expect(where(mesh, 'Head').y, stance).toBeLessThan(standing.head - 0.2);
    expect(label.position.y, stance).toBeLessThan(standing.label - 0.2);
  }
  hold(mesh, snapshot(), 0.5);
  expect(label.position.y).toBeCloseTo(standing.label, 1);
});

test('rule 2: a downed player lies on the ground without the mesh being turned', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  hold(mesh, snapshot(), 0.3);
  hold(mesh, snapshot({ downed: 5 }), 3);
  expect(mesh.rotation.x).toBe(0);
  expect(mesh.position.y).toBe(0);
  expect(where(mesh, 'Head').y).toBeLessThan(0.35);
});

test('the capsule fallback: M9 a crouched player is drawn 0.6 as tall and a slider is tilted back 25 degrees', () => {
  const mesh = fallback();
  const body = mesh.children.find((child) => child.name !== 'label')!;
  placePlayerMesh(mesh, snapshot(), 0);
  expect(body.scale.y).toBe(1);
  placePlayerMesh(mesh, snapshot({ stance: 'crouch' }), 0);
  expect(body.scale.y).toBeCloseTo(0.6, 9);
  expect(mesh.rotation.x).toBe(0);
  placePlayerMesh(mesh, snapshot({ stance: 'slide' }), 0);
  expect(body.scale.y).toBeCloseTo(0.6, 9);
  expect(mesh.rotation.x).toBeCloseTo((25 * Math.PI) / 180, 9);
});

test('the capsule fallback: M9 the stance change eases over about 0.1 s and the name label keeps its size', () => {
  const mesh = fallback();
  const label = mesh.getObjectByName('label')!;
  const labelScale = label.scale.y;
  const body = mesh.children.find((child) => child.name !== 'label')!;
  placePlayerMesh(mesh, snapshot(), 0);
  placePlayerMesh(mesh, snapshot({ stance: 'crouch' }), 0.016);
  expect(body.scale.y).toBeLessThan(1);
  expect(body.scale.y).toBeGreaterThan(0.6);
  for (let i = 0; i < 30; i++) placePlayerMesh(mesh, snapshot({ stance: 'crouch' }), 0.016);
  expect(body.scale.y).toBeCloseTo(0.6, 2);
  expect(label.scale.y).toBe(labelScale);
  expect(label.position.y).toBeLessThan(PLAYER_HEIGHT + NAME_TAG_OFFSET);
  for (let i = 0; i < 80; i++) placePlayerMesh(mesh, snapshot(), 0.016);
  expect(body.scale.y).toBeCloseTo(1, 2);
  expect(label.position.y).toBeCloseTo(PLAYER_HEIGHT + NAME_TAG_OFFSET, 2);
});

test('the capsule fallback: M9 a downed player lies on its back and is not also crouch-scaled, and the figure calls do nothing', () => {
  const mesh = fallback();
  placePlayerMesh(mesh, snapshot({ stance: 'crouch', downed: 5 }), 0);
  expect(mesh.rotation.x).toBeCloseTo(Math.PI / 2, 9);
  expect(mesh.position.y).toBeCloseTo(PLAYER_RADIUS, 9);
  expect(() => {
    playEmote(mesh, 'wave', 1);
    seatPlayerMesh(mesh, 'sit');
    playShot(mesh);
    playGetUp(mesh);
    playGolfStroke(mesh);
    setGolfClub(mesh, true);
  }).not.toThrow();
});

test('T9: the name tag sits above the head at the scaled offset and the label keeps its size', () => {
  expect(NAME_TAG_OFFSET).toBeCloseTo(0.3 * CHARACTER_SCALE, 9);
  const mesh = createPlayerMesh('Amal', '#e0a030');
  const label = mesh.getObjectByName('label')!;
  expect(label.position.y).toBeGreaterThan(PLAYER_HEIGHT);
  expect(label.position.y).toBeCloseTo(PLAYER_HEIGHT + NAME_TAG_OFFSET, 9);
  expect(label.scale.x).toBe(1);
  expect(label.scale.y).toBe(0.25);
  hold(mesh, snapshot(), 0.5);
  expect(label.position.y).toBeCloseTo(PLAYER_HEIGHT + NAME_TAG_OFFSET, 1);
});

test('the fallback body scales with the character and stays positive', () => {
  expect(HEAD_RADIUS).toBeCloseTo(0.2 * CHARACTER_SCALE, 9);
  expect(PLAYER_HEIGHT - 2 * HEAD_RADIUS - 2 * PLAYER_RADIUS).toBeGreaterThan(0);
});

const colourOf = (mesh: THREE.Group, part: string, material: string) => parts(mesh).find((entry) => entry.part === part && entry.material === material)?.colour;

test('S31: with an appearance the figure wears the character look and the player colour no longer tints the top', () => {
  const look = CHARACTER_LOOKS.luiz;
  const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('luiz'));
  expect(colourOf(mesh, 'outfit-hoodie', 'top')).toBe(look.top);
  expect(colourOf(mesh, 'trousers', 'trousers')).toBe(look.trousers);
  expect(colourOf(mesh, 'hair-swept', 'hair')).toBe(look.hair.colour);
  expect(mesh.getObjectByName('label')).toBeDefined();
});

test('S31: without an appearance the figure wears a plain top in the player colour', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  expect(colourOf(mesh, 'outfit-sweatshirt', 'top')).toBe('#e0a030');
  expect(parts(mesh).map((entry) => entry.part)).not.toContain('moustache');
});

test('S31: disposing one figure leaves the look geometry and material of another live', () => {
  const look: Appearance = { ...defaultAppearance('rafael'), top: 'suit', hat: 'fez' };
  const a = createPlayerMesh('A', '#e0a030', look);
  const b = createPlayerMesh('B', '#30a0e0', look);
  const spies = skinned(b).flatMap((node) => [vi.spyOn(node.geometry, 'dispose'), vi.spyOn(node.material as THREE.Material, 'dispose')]);
  expect(spies.length).toBeGreaterThan(2);
  disposePlayerMesh(a);
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  expect(skinned(a)[0]!.geometry).toBe(skinned(b)[0]!.geometry);
});

test('S31: every character with every add-on is two skinned meshes', () => {
  for (const id of CHARACTER_IDS) {
    expect(skinned(createPlayerMesh('A', '#e0a030', defaultAppearance(id)))).toHaveLength(2);
    expect(skinned(createPlayerMesh('A', '#e0a030', { ...defaultAppearance(id), glasses: 'round', top: 'suit', hat: 'cap' }))).toHaveLength(2);
  }
});

test('two figures animate independently', () => {
  const a = createPlayerMesh('A', '#e0a030');
  const b = createPlayerMesh('B', '#e0a030');
  hold(a, snapshot({ stance: 'crouch' }), 0.5);
  hold(b, snapshot(), 0.5);
  expect(where(a, 'Head').y).toBeLessThan(where(b, 'Head').y - 0.2);
});

test('rule 4: a carrying runner keeps the arms forward while the legs run', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  for (let i = 0; i < 40; i++) placePlayerMesh(mesh, at(0, -i * 0.22, { hands: 'crate-1' }), 0.05);
  expect(along(mesh, 'lowerarm_r', 'hand_r').z).toBeLessThan(-0.5);
  expect(along(mesh, 'lowerarm_l', 'hand_l').z).toBeLessThan(-0.5);
});

const RIGHT_ARM = ['upperarm_r', 'lowerarm_r'] as const;
const armUp = (mesh: THREE.Group) => along(mesh, ...RIGHT_ARM).y;

test('E1: an emote raises the arm, ramping in over 0.2 s, and the arm comes down afterwards', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  placePlayerMesh(mesh, snapshot(), 0.016, 10);
  const resting = armUp(mesh);
  expect(resting).toBeLessThan(-0.5);
  playEmote(mesh, 'wave', 10);
  placePlayerMesh(mesh, snapshot(), 0.016, 10.1);
  expect(armUp(mesh)).toBeGreaterThan(resting + 0.3);
  expect(armUp(mesh)).toBeLessThan(0.5);
  placePlayerMesh(mesh, snapshot(), 0.016, 11);
  expect(armUp(mesh)).toBeGreaterThan(0.5);
  expect(along(mesh, 'upperarm_l', 'lowerarm_l').y).toBeLessThan(-0.5);
  placePlayerMesh(mesh, snapshot(), 0.016, 12.6);
  expect(armUp(mesh)).toBeLessThan(-0.5);
});

test('E2: moving more than 1 m cancels the emote at once, and a smaller step does not', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  placePlayerMesh(mesh, snapshot(), 0.016, 10);
  playEmote(mesh, 'wave', 10);
  placePlayerMesh(mesh, at(0.5, 0), 0, 11);
  expect(armUp(mesh)).toBeGreaterThan(0.5);
  placePlayerMesh(mesh, at(1.2, 0), 0, 11.1);
  expect(armUp(mesh)).toBeLessThan(-0.5);
  placePlayerMesh(mesh, at(1.2, 0), 0, 11.2);
  expect(armUp(mesh)).toBeLessThan(-0.5);
});

test('E3: boarding or going down cancels the emote', () => {
  for (const extra of [{ seat: 'driver' }, { downed: 5 }]) {
    const mesh = createPlayerMesh('Amal', '#e0a030');
    const same = createPlayerMesh('Same', '#e0a030');
    for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(), 0.016, 10);
    playEmote(mesh, 'dab', 10);
    for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(), 0, 11);
    expect(along(mesh, ...RIGHT_ARM).distanceTo(along(same, ...RIGHT_ARM))).toBeGreaterThan(0.5);
    for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(extra), 0, 11.1);
    expect(along(mesh, ...RIGHT_ARM).distanceTo(along(same, ...RIGHT_ARM))).toBeLessThan(1e-4);
  }
});

test('E4: a second emote replaces the first and only its own bones move', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  const same = createPlayerMesh('Same', '#e0a030');
  for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(), 0.016, 10);
  playEmote(mesh, 'dab', 10);
  for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(), 0, 11);
  expect(bone(mesh, 'Head').quaternion.angleTo(bone(same, 'Head').quaternion)).toBeGreaterThan(0.3);
  playEmote(mesh, 'wave', 11);
  for (const figure of [mesh, same]) placePlayerMesh(figure, snapshot(), 0, 12);
  for (const name of ['Head', 'upperarm_l']) expect(bone(mesh, name).quaternion.angleTo(bone(same, name).quaternion)).toBeLessThan(1e-4);
});

test('E5: the arm returns to the value the clip has by then after the emote expires or is cancelled, with the mixer running or still', () => {
  for (const seconds of [0.05, 0]) {
    for (const how of ['expire', 'move'] as const) {
      const mesh = createPlayerMesh('Amal', '#e0a030');
      const same = createPlayerMesh('Same', '#e0a030');
      const step = (now: number, x = 0) => {
        placePlayerMesh(mesh, at(x, 0), seconds, now);
        placePlayerMesh(same, at(x, 0), seconds, now);
      };
      step(10);
      playEmote(mesh, 'wave', 10);
      step(11);
      expect(armUp(mesh)).toBeGreaterThan(0.5);
      step(11.5);
      step(how === 'expire' ? 12.6 : 12, how === 'expire' ? 0 : 2);
      step(13, how === 'expire' ? 0 : 2);
      for (const name of RIGHT_ARM) expect(bone(mesh, name).quaternion.angleTo(bone(same, name).quaternion), `${name} ${how} ${seconds}`).toBeLessThan(1e-3);
    }
  }
});

const armed = (over: Record<string, unknown> = {}) => snapshot({ gun: true, ammo: 12, ...over });
const heldGun = (mesh: THREE.Group) => mesh.getObjectByName('held-gun')!;

test('step 39: the handgun is in the right hand and shows only on foot with a gun, free-handed and not downed', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  expect(heldGun(mesh).parent).toBe(bone(mesh, 'hand_r'));
  expect(heldGun(mesh).visible).toBe(false);
  placePlayerMesh(mesh, armed(), 0.05);
  expect(heldGun(mesh).visible).toBe(true);
  for (const over of [{ gun: undefined }, { seat: 'driver' }, { downed: 5 }, { hands: 'crate-1' }]) {
    placePlayerMesh(mesh, armed(), 0.05);
    placePlayerMesh(mesh, armed(over), 0.05);
    expect(heldGun(mesh).visible, JSON.stringify(over)).toBe(false);
  }
  placePlayerMesh(mesh, armed({ hands: 'hook' }), 0.05);
  expect(heldGun(mesh).visible).toBe(true);
});

test('rule 9: while armed the arm is raised forward and the muzzle points where the figure faces; put away, the arm comes down', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  hold(mesh, armed(), 0.5);
  expect(along(mesh, 'upperarm_r', 'hand_r').z).toBeLessThan(-0.7);
  const muzzle = new THREE.Vector3(0, 0, 1).applyQuaternion(heldGun(mesh).getWorldQuaternion(new THREE.Quaternion()));
  expect(muzzle.z).toBeLessThan(-0.95);
  // The grip is in the hand.
  expect(heldGun(mesh).getWorldPosition(new THREE.Vector3()).distanceTo(where(mesh, 'hand_r'))).toBeLessThan(0.12);
  hold(mesh, armed({ gun: undefined }), 0.5);
  expect(along(mesh, 'upperarm_r', 'hand_r').y).toBeLessThan(-0.7);
});

test('rule 9: a golfer on turn holds the driver and not the handgun', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  setGolfClub(mesh, true);
  placePlayerMesh(mesh, armed(), 0.05);
  expect(heldGun(mesh).visible).toBe(false);
});

test('rule 9: a golfer on turn stands side-on behind the tee with the driver down to the ground, and back to normal afterwards', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  setGolfClub(mesh, true);
  hold(mesh, snapshot(), 0.5);
  const club = mesh.getObjectByName('held-driver')!;
  expect(club.visible).toBe(true);
  expect(mesh.position.toArray()).toEqual([0, 0, 0]);
  // Facing +X, so the target (-Z) is on the golfer's left, GOLF_STAND_BACK short of the tee.
  expect(where(mesh, 'ball_r').x).toBeGreaterThan(where(mesh, 'foot_r').x);
  expect(where(mesh, 'pelvis').x).toBeCloseTo(-GOLF_STAND_BACK, 1);
  const shaft = new THREE.Vector3(0, 0, 1).applyQuaternion(club.getWorldQuaternion(new THREE.Quaternion()));
  expect(shaft.y).toBeLessThan(-0.85);
  expect(shaft.x).toBeGreaterThan(0.3);
  // The head of the club is at the tee, on the ground.
  const head = club.getWorldPosition(new THREE.Vector3()).addScaledVector(shaft, 0.89 * 1.12 * CHARACTER_SCALE);
  expect(Math.hypot(head.x, head.z)).toBeLessThan(0.2);
  expect(Math.abs(head.y)).toBeLessThan(0.15);
  const address = where(mesh, 'hand_r').y;
  playGolfStroke(mesh);
  hold(mesh, snapshot(), 0.5);
  expect(where(mesh, 'hand_r').y).toBeGreaterThan(address + 0.3);
  setGolfClub(mesh, false);
  hold(mesh, snapshot(), 0.5);
  expect(club.visible).toBe(false);
  expect(where(mesh, 'pelvis').x).toBeCloseTo(0, 1);
});

test('rule 6: a shot moves the arms only, a get-up starts on the ground and ends standing', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  const same = createPlayerMesh('Same', '#e0a030');
  for (const figure of [mesh, same]) hold(figure, snapshot(), 0.5);
  playShot(mesh);
  for (const figure of [mesh, same]) hold(figure, snapshot(), 0.2);
  expect(bone(mesh, 'upperarm_r').quaternion.angleTo(bone(same, 'upperarm_r').quaternion)).toBeGreaterThan(0.3);
  expect(bone(mesh, 'thigh_r').quaternion.angleTo(bone(same, 'thigh_r').quaternion)).toBeLessThan(1e-3);
  playGetUp(mesh);
  hold(mesh, snapshot(), 0.3);
  expect(where(mesh, 'Head').y).toBeLessThan(0.7);
  hold(mesh, snapshot(), 2);
  expect(where(mesh, 'Head').y).toBeGreaterThan(1.1);
});

test('a seated figure sits, or drives with the hands up, hides its gun and drops its emote', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030');
  hold(mesh, armed(), 0.3);
  playEmote(mesh, 'wave', 1);
  for (let i = 0; i < 10; i++) seatPlayerMesh(mesh, 'sit', 0.05, 2 + i * 0.05);
  expect(heldGun(mesh).visible).toBe(false);
  expect(armUp(mesh)).toBeLessThan(0);
  expect(where(mesh, 'pelvis').y).toBeCloseTo(0.46, 1);
  expect(where(mesh, 'calf_r').z).toBeLessThan(where(mesh, 'pelvis').z - 0.25);
  const lap = where(mesh, 'hand_r').y;
  for (let i = 0; i < 10; i++) seatPlayerMesh(mesh, 'drive', 0.05, 3 + i * 0.05);
  expect(where(mesh, 'hand_r').y).toBeGreaterThan(lap + 0.1);
});

// Degrees the face looks up (+) or down (-), from the head bone's turn away from the file's rest pose.
const gaze = (mesh: THREE.Group) => {
  mesh.updateMatrixWorld(true);
  const rest = (loaded.human as HumanSources).body;
  rest.updateMatrixWorld(true);
  const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).multiply(rest.getObjectByName('Head')!.getWorldQuaternion(new THREE.Quaternion()));
  const turn = bone(mesh, 'Head').getWorldQuaternion(new THREE.Quaternion()).multiply(turned.invert());
  return (Math.asin(new THREE.Vector3(0, 0, -1).applyQuaternion(turn).y) * 180) / Math.PI;
};
// Degrees the chest leans forward (-Z), from the upper spine to the neck.
const chestLean = (mesh: THREE.Group) => {
  const up = along(mesh, 'spine_03', 'neck_01');
  return (Math.atan2(-up.z, up.y) * 180) / Math.PI;
};

test('a standing friend looks level ahead with a straighter upper spine, armed or not', () => {
  for (const over of [{}, { gun: true }]) {
    const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
    for (let t = 0; t < 40; t++) {
      placePlayerMesh(mesh, at(0, 0, over), 0.1);
      expect(Math.abs(gaze(mesh)), JSON.stringify(over)).toBeLessThan(5);
    }
    // The clips alone lean the chest about 22 degrees.
    if (!('gun' in over)) expect(chestLean(mesh)).toBeLessThan(18);
  }
});

test('the standing posture leaves the other clips alone and comes back without adding up', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
  hold(mesh, at(0, 0), 0.5);
  const standing = bone(mesh, 'Head').quaternion.clone();
  for (let i = 0; i < 20; i++) placePlayerMesh(mesh, at(0, -i * 0.22), 0.05);
  // The jog looks down as the clip does.
  expect(gaze(mesh)).toBeLessThan(-15);
  hold(mesh, at(0, -19 * 0.22), 1);
  for (let i = 0; i < 100; i++) placePlayerMesh(mesh, at(0, -19 * 0.22), 0);
  expect(Math.abs(gaze(mesh))).toBeLessThan(5);
  expect(bone(mesh, 'Head').quaternion.angleTo(standing)).toBeLessThan(0.15);
});

test('rule 6: a get-up fades out once the player moves, so nobody slides on the ground', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
  hold(mesh, at(0, 0), 0.3);
  playGetUp(mesh);
  hold(mesh, at(0, 0), 0.2);
  expect(where(mesh, 'Head').y).toBeLessThan(0.9);
  for (let i = 1; i <= 8; i++) placePlayerMesh(mesh, at(0, -i * 0.1), 0.05);
  expect(where(mesh, 'Head').y).toBeGreaterThan(1);
});

test('rule 6: a get-up asked of a hidden figure is not kept for later', () => {
  const mesh = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
  hold(mesh, at(0, 0), 0.3);
  mesh.visible = false;
  playGetUp(mesh);
  mesh.visible = true;
  hold(mesh, at(0, 0), 0.3);
  expect(where(mesh, 'Head').y).toBeGreaterThan(1.2);
});

test('rule 3: a crouching carrier keeps the legs crouched and holds the arms as a carrier does', () => {
  const carrying = createPlayerMesh('Amal', '#e0a030', defaultAppearance('rafael'));
  const empty = createPlayerMesh('Bea', '#e0a030', defaultAppearance('rafael'));
  hold(carrying, at(0, 0, { stance: 'crouch', hands: 'crate-1' }), 0.5);
  hold(empty, at(0, 0, { stance: 'crouch' }), 0.5);
  expect(bone(carrying, 'thigh_r').quaternion.angleTo(bone(empty, 'thigh_r').quaternion)).toBeLessThan(1e-3);
  for (const side of ['l', 'r']) expect(bone(carrying, `lowerarm_${side}`).quaternion.angleTo(bone(empty, `lowerarm_${side}`).quaternion), side).toBeGreaterThan(0.2);
});

test('a name close to the camera never looks bigger than it does at the full-size distance', () => {
  const onScreen = (distance: number): number => nameTagScale(distance) / distance;
  for (const distance of [1.5, 2, 4, 6, 7.9]) expect(onScreen(distance)).toBeCloseTo(onScreen(NAME_TAG_FULL), 6);
  expect(nameTagScale(NAME_TAG_FULL)).toBe(1);
  expect(nameTagScale(30)).toBe(1);
  expect(nameTagScale(0)).toBeGreaterThan(0);
});

test('the drawn name follows the camera distance', () => {
  const mesh = createPlayerMesh('Amal', '#ff0000');
  const label = mesh.getObjectByName('label') as THREE.Sprite;
  mesh.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera();
  camera.position.setFromMatrixPosition(label.matrixWorld).add(new THREE.Vector3(0, 0, NAME_TAG_FULL / 2));
  camera.updateMatrixWorld(true);
  label.onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
  expect(label.scale.x).toBeCloseTo(0.5, 5);
  expect(label.scale.y).toBeCloseTo(0.125, 5);
});
