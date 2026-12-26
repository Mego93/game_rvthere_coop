import { CHARACTER_SCALE, defaultAppearance, EMOTE_SECONDS, isCrouchedStance, PLAYER_COLOURS, PLAYER_COLOUR_PATTERN, PLAYER_HEIGHT, PLAYER_RADIUS, type Appearance, type Emote, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { holdInRightHand } from './handItem';
import { createAnimator, type Animator, type AnimatorMotion } from './humanAnimator';
import { motionFor } from './humanMotion';
import { attachToBone, createFigureClock, createHuman, disposeHuman, lookFor, type Human, type HumanLook } from './humanRig';
import { hasModel, instantiate, shadowed } from './models';

export const HEAD_RADIUS = 0.2 * CHARACTER_SCALE;
export const NAME_TAG_OFFSET = 0.3 * CHARACTER_SCALE;
const LABEL_WIDTH = 256;
const LABEL_HEIGHT = 64;

// A name keeps its real size from this distance on; closer, it shrinks so that it never grows on the screen.
export const NAME_TAG_FULL = 8;
const NAME_TAG_LEAST = 0.15;

export function nameTagScale(distance: number): number {
  return Math.min(1, Math.max(NAME_TAG_LEAST, distance / NAME_TAG_FULL));
}

const tagPosition = new THREE.Vector3();
const eyePosition = new THREE.Vector3();

function nameSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = LABEL_WIDTH;
  canvas.height = LABEL_HEIGHT;
  const context = canvas.getContext('2d');
  if (context) {
    context.font = '600 30px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(0, 0, 0, 0.85)';
    context.shadowBlur = 6;
    context.shadowOffsetY = 1;
    // A dark rim round the letters, so that they read against a pale sky too.
    context.lineJoin = 'round';
    context.lineWidth = 6;
    context.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    context.strokeText(name, LABEL_WIDTH / 2, LABEL_HEIGHT / 2, LABEL_WIDTH - 8);
    context.fillStyle = '#fff';
    context.fillText(name, LABEL_WIDTH / 2, LABEL_HEIGHT / 2, LABEL_WIDTH - 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, fog: false, toneMapped: false }));
  sprite.scale.set(1.0, 0.25, 1);
  sprite.position.y = PLAYER_HEIGHT + NAME_TAG_OFFSET;
  sprite.name = 'label';
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    const size = nameTagScale(tagPosition.setFromMatrixPosition(sprite.matrixWorld).distanceTo(eyePosition.setFromMatrixPosition(camera.matrixWorld)));
    sprite.scale.set(size, 0.25 * size, 1);
  };
  return sprite;
}

// Other players' names show within this many metres.
export const LABEL_RANGE = 40;
const SPEED_SMOOTHING = 10;
const EMOTE_CANCEL_DISTANCE = 1;
// m/s: a player moving faster than this leaves the get-up, so nobody slides on the ground.
const GET_UP_CANCEL_SPEED = 0.5;
// The driver in a figure's hand, as a fraction of its real 1.12 m.
const GOLF_CLUB_SCALE = CHARACTER_SCALE;
// How far behind the tee the golfer stands, so that the club meets the ball; golfers stand side-on, the target to their left.
export const GOLF_STAND_BACK = 0.7;
// A stroke is heard of as the ball leaves, so the swing starts near the top of the backswing.
export const GOLF_STROKE_FROM = 0.5;

interface Figure {
  human: Human;
  animator: Animator;
  clock: (seconds: number, distance: number) => number | null;
  distance: number;
  // A running emote: its start on the caller's clock and where the player stood.
  emote: { start: number; x: number; z: number } | null;
  x: number;
  z: number;
  speed: number;
  fresh: boolean;
  golf: boolean;
  // The handgun in the right hand, shown while the player is on foot with a gun.
  gun: THREE.Object3D | null;
  // The golf driver in the right hand, shown while it is the player's turn in PrimeGolf.
  driver: THREE.Object3D | null;
  // The head bone's height in the rest pose, in the mesh's frame.
  headRest: number;
  // Drawn by posePlayerMesh last time.
  posed?: boolean;
}

const figures = new WeakMap<THREE.Object3D, Figure>();

const CROUCH_SCALE = 0.6;
const SLIDE_TILT = (25 * Math.PI) / 180;
// The drawn stance eases in about this long, like the camera eye.
const STANCE_EASE_SECONDS = 0.1;
// The capsule fallback: `height` scales the body's Y (1 standing); `tilt` leans it back (radians).
const stances = new WeakMap<THREE.Object3D, { height: number; tilt: number }>();

// The capsule has no clips: crouching squashes the body (not the name) and sliding leans it back; both ease, and snap when no time has passed.
function applyStance(mesh: THREE.Group, stance: PlayerSnapshot['stance'], seconds: number): number {
  const state = stances.get(mesh) ?? { height: 1, tilt: 0 };
  stances.set(mesh, state);
  const targetHeight = isCrouchedStance(stance) ? CROUCH_SCALE : 1;
  const targetTilt = stance === 'slide' ? SLIDE_TILT : 0;
  const k = seconds > 0 ? 1 - Math.exp(-seconds / STANCE_EASE_SECONDS) : 1;
  state.height += (targetHeight - state.height) * k;
  state.tilt += (targetTilt - state.tilt) * k;
  for (const child of mesh.children) {
    if (child.name === 'label') child.position.y = PLAYER_HEIGHT * state.height + NAME_TAG_OFFSET;
    else child.scale.y = state.height;
  }
  return state.tilt;
}

// A figure without an appearance wears a plain sweatshirt in the player's colour.
const plainLook = (colour: string): HumanLook => ({ ...lookFor({ ...defaultAppearance('sounile'), top: 'sweatshirt' }), top: colour, facial: 'none' });

const headPoint = new THREE.Vector3();
function headHeight(mesh: THREE.Group, figure: Figure): THREE.Vector3 {
  figure.human.bones.head.updateWorldMatrix(true, false);
  return mesh.worldToLocal(figure.human.bones.head.getWorldPosition(headPoint));
}

// What a friend has on instead of his own clothes, on Friday at five.
export interface MorningWear {
  look: HumanLook;
  shoes: readonly (THREE.Object3D | null)[];
}

// The human in the look of its appearance or else its top in the player's colour, turned to face -Z; null when its files did not load.
function createCharacter(colour: string, appearance?: Appearance, morning?: MorningWear): THREE.Group | null {
  const human = createHuman(morning?.look ?? (appearance ? lookFor(appearance) : plainLook(colour)));
  if (!human) return null;
  // One shoe or both, set on the feet while the figure still stands in its rest pose.
  morning?.shoes.forEach((shoe, i) => {
    if (!shoe) return;
    const bone = human.root.getObjectByName(i === 0 ? 'foot_l' : 'foot_r') as THREE.Bone | undefined;
    if (!bone) return;
    human.root.updateWorldMatrix(true, true);
    const foot = human.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    attachToBone(human, bone, shoe, new THREE.Vector3(foot.x, 0, foot.z + 0.05));
  });
  const group = new THREE.Group();
  group.add(human.root);
  // The file's front is +Z; players face -Z.
  human.root.rotation.y = Math.PI;
  let gun: THREE.Object3D | null = null;
  if (hasModel('prop.gun')) {
    gun = holdInRightHand(human.bones.handRight, shadowed(instantiate('prop.gun')!), 'gun');
    gun.visible = false;
  }
  let driver: THREE.Object3D | null = null;
  if (hasModel('golf.driver')) {
    // The file's head is at the top (+y); the hand grip wants it at +z.
    const club = new THREE.Group();
    club.add(shadowed(instantiate('golf.driver')!));
    club.rotation.x = Math.PI / 2;
    club.scale.setScalar(GOLF_CLUB_SCALE);
    driver = holdInRightHand(human.bones.handRight, club, 'driver');
    driver.visible = false;
  }
  const animator = createAnimator(human);
  animator.update({ base: 'idle' }, 0);
  const figure: Figure = { human, animator, clock: createFigureClock(), distance: 0, emote: null, x: 0, z: 0, speed: 0, fresh: true, golf: false, gun, driver, headRest: 0 };
  group.updateMatrixWorld(true);
  figure.headRest = headHeight(group, figure).y;
  figures.set(group, figure);
  return group;
}

// The human (or a capsule body and a sphere head in the player's colour, a dark visor on the front (-Z), ignoring the appearance), and the name above.
export function createPlayerMesh(name: string, colour: string, appearance?: Appearance, morning?: MorningWear): THREE.Group {
  const safe = PLAYER_COLOUR_PATTERN.test(colour) ? colour : PLAYER_COLOURS[0];
  const character = createCharacter(safe, appearance, morning);
  if (character) {
    character.add(nameSprite(name));
    return character;
  }
  const material = new THREE.MeshStandardMaterial({ color: safe, flatShading: true, roughness: 1, metalness: 0 });
  const group = new THREE.Group();

  const bodyLength = PLAYER_HEIGHT - 2 * HEAD_RADIUS - 2 * PLAYER_RADIUS;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(PLAYER_RADIUS, bodyLength, 4, 12), material);
  body.position.y = PLAYER_RADIUS + bodyLength / 2;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS, 16, 12), material);
  head.position.y = PLAYER_HEIGHT - HEAD_RADIUS;
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.28 * CHARACTER_SCALE, 0.08 * CHARACTER_SCALE, 0.1 * CHARACTER_SCALE),
    new THREE.MeshBasicMaterial({ color: 0x1f2937 }),
  );
  visor.position.set(0, PLAYER_HEIGHT - HEAD_RADIUS, -HEAD_RADIUS);
  group.add(visor);

  group.add(nameSprite(name));
  return group;
}

// The mixer moves (less often when far away on a phone) and the name follows the head.
function animate(mesh: THREE.Group, figure: Figure, motion: AnimatorMotion, seconds: number, now: number): void {
  const passed = figure.clock(seconds, figure.distance);
  if (passed === null) return;
  figure.animator.update(motion, passed, now);
  const label = mesh.getObjectByName('label');
  if (!label) return;
  const head = headHeight(mesh, figure);
  label.position.set(head.x, head.y + PLAYER_HEIGHT + NAME_TAG_OFFSET - figure.headRest, head.z);
}

function endEmote(figure: Figure, now: number): void {
  if (!figure.emote) return;
  figure.emote = null;
  figure.animator.emote(null, now);
}

// Starts an emote on a character mesh; `now` is in seconds on the clock placePlayerMesh is given. The capsule fallback ignores it.
export function playEmote(mesh: THREE.Group, emote: Emote, now: number): void {
  const figure = figures.get(mesh);
  if (!figure) return;
  figure.emote = { start: now, x: figure.x, z: figure.z };
  figure.animator.emote(emote, now);
}

// Places a figure and picks its clips. `now` (seconds, the clock playEmote was given) drives a running emote.
export function placePlayerMesh(mesh: THREE.Group, player: PlayerSnapshot, seconds = 0, now = 0): void {
  const downed = player.downed !== null;
  mesh.position.set(player.pos.x, player.pos.y, player.pos.z);
  mesh.rotation.order = 'YXZ';
  const figure = figures.get(mesh);
  if (!figure) {
    // A downed capsule lies on its back, turned 90 degrees about the yaw-right axis.
    if (downed) mesh.position.y += PLAYER_RADIUS;
    const tilt = applyStance(mesh, downed ? undefined : player.stance, seconds);
    mesh.rotation.set(downed ? Math.PI / 2 : tilt, player.yaw, 0);
    return;
  }
  mesh.rotation.set(0, player.yaw, 0);
  if (figure.posed) {
    figure.posed = false;
    figure.fresh = true;
    figure.animator.bend(null);
  }
  if (seconds > 0 && mesh.visible) {
    // Horizontal speed from the drawn movement, smoothed; a restart's jump counts as standing.
    const raw = figure.fresh ? 0 : Math.hypot(player.pos.x - figure.x, player.pos.z - figure.z) / seconds;
    figure.speed += ((raw > 20 ? 0 : raw) - figure.speed) * Math.min(1, seconds * SPEED_SMOOTHING);
  }
  figure.x = player.pos.x;
  figure.z = player.pos.z;
  figure.fresh = false;
  const emote = figure.emote;
  if (emote && (now - emote.start >= EMOTE_SECONDS || Math.hypot(player.pos.x - emote.x, player.pos.z - emote.z) > EMOTE_CANCEL_DISTANCE || player.seat != null || downed)) endEmote(figure, now);
  const free = player.hands == null || player.hands === 'hook';
  // The gun is held up while the player is on foot and free-handed; a running emote keeps the arm it is using.
  // A golfer on turn stands side-on behind the tee, the gun put away.
  const golfing = figure.golf && !downed && player.seat == null;
  const armed = player.gun === true && player.seat == null && !downed && free && !golfing;
  if (figure.gun) figure.gun.visible = armed;
  figure.human.root.rotation.y = golfing ? Math.PI / 2 : Math.PI;
  figure.human.root.position.x = golfing ? -GOLF_STAND_BACK : 0;
  if (!mesh.visible) return;
  if (!downed && figure.speed > GET_UP_CANCEL_SPEED) figure.animator.stopOnce('getUp');
  const hold = player.hold;
  const motion = motionFor({
    speed: figure.speed,
    grounded: player.grounded !== false,
    vy: player.vy ?? 0,
    stance: player.stance ?? 'stand',
    seated: 'none',
    carrying: !free,
    aiming: armed,
    downed,
    holding: !hold ? 'none' : hold.action === 'useItem' && hold.targetId === player.playerId ? 'consume' : 'fix',
    golf: golfing,
  });
  animate(mesh, figure, motion, seconds, now);
}

// Sits a figure in the buggy or on a couch; the caller places the mesh. The capsule fallback stays as it is.
export function seatPlayerMesh(mesh: THREE.Group, seat: 'sit' | 'drive', seconds = 0, now = 0): void {
  const figure = figures.get(mesh);
  if (!figure || !mesh.visible) return;
  endEmote(figure, now);
  if (figure.gun) figure.gun.visible = false;
  animate(mesh, figure, { base: seat }, seconds, now);
}

// Draws a friend at an exercise or floating instead of where he stands: `lie` puts him on his back with the head behind the feet.
export function posePlayerMesh(mesh: THREE.Group, pose: { x: number; y: number; z: number; yaw: number; base: AnimatorMotion['base']; lie: boolean; arms: number; spine: number }, seconds: number, now: number): void {
  mesh.position.set(pose.x, pose.y, pose.z);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(pose.lie ? Math.PI / 2 : 0, pose.yaw, 0);
  const figure = figures.get(mesh);
  if (!figure || !mesh.visible) return;
  if (figure.gun) figure.gun.visible = false;
  endEmote(figure, now);
  figure.posed = true;
  figure.animator.bend({ arms: pose.arms, spine: pose.spine });
  animate(mesh, figure, { base: pose.base }, seconds, now);
}

// Metres from the camera, for rule 12's slower far figures on phones.
export function setFigureDistance(mesh: THREE.Group, distance: number): void {
  const figure = figures.get(mesh);
  if (figure) figure.distance = distance;
}

export function playShot(mesh: THREE.Group): void {
  figures.get(mesh)?.animator.playOnce('shoot');
}

export function playGetUp(mesh: THREE.Group): void {
  // A hidden figure would play it whenever it shows again.
  if (mesh.visible) figures.get(mesh)?.animator.playOnce('getUp');
}

export function playGolfStroke(mesh: THREE.Group): void {
  figures.get(mesh)?.animator.playOnce('golfSwing', GOLF_STROKE_FROM);
}

// The golf driver in the figure's right hand: on during that player's turn in PrimeGolf.
export function setGolfClub(mesh: THREE.Group, shown: boolean): void {
  const figure = figures.get(mesh);
  if (!figure) return;
  figure.golf = shown;
  if (figure.driver) figure.driver.visible = shown;
}

// Names show only for other players near the camera.
export function setNameVisible(mesh: THREE.Group, visible: boolean): void {
  const label = mesh.getObjectByName('label');
  if (label) label.visible = visible;
}

// Frees the GPU resources of a mesh made by createPlayerMesh; the model's shared geometry and textures stay.
export function disposePlayerMesh(mesh: THREE.Group): void {
  const figure = figures.get(mesh);
  if (figure) disposeHuman(figure.human);
  mesh.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      if (object.geometry.userData.shared !== true) object.geometry.dispose();
      const material = object.material as THREE.Material;
      if (material.userData.shared !== true) material.dispose();
    } else if (object instanceof THREE.Sprite) {
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
}
