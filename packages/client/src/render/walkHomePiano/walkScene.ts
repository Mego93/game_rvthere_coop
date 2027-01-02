import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, defaultAppearance, type Appearance, type CharacterId, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { CASE_TINTS, caseBase } from '../homeward/caseColours';
import { HUMAN_BONES } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import { createPlayerMesh, disposePlayerMesh, placePlayerMesh, seatPlayerMesh, setNameVisible } from '../playerMesh';
import { canvasTexture } from '../signTexture';
import { LANE_VIEW, createLaneCamera, type LaneCamera } from '../trolley/laneCamera';
import type { WalkView } from '@lodgy/shared';
import type { WalkAssets } from './walkAssets';
import { STRETCH, createWalkSet, type CreditPanel, type WalkSetPictures } from './walkSet';

// One friend's walk home: give it his view of the street each frame, and draw `root` with `camera`.

// The game's models the street takes, for whoever loads them first.
export const WALK_MODELS = ['airport.bench', 'airport.bin', 'airport.planterUrn', 'airport.suitcaseRolling', 'prop.scooter'] as const;

export interface WalkSceneOptions {
  // Phones and software GL.
  lite: boolean;
  me: CharacterId;
  appearance?: Appearance;
  assets: WalkAssets | null;
  pictures: WalkSetPictures;
  creditAt: (slot: number) => CreditPanel;
  // Where the models that come with the page are taken from.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface WalkScene {
  root: THREE.Group;
  camera: LaneCamera;
  update(view: WalkView, seconds: number, aspect: number): void;
  // The next update shows everything where it is, without easing.
  snap(): void;
  dispose(): void;
}

// The trolley's camera cannot pass its lane's ends: what is drawn stays between these, in whole stretches.
const START = -8 * STRETCH;
const LEAP = 10 * STRETCH;
const LOW = 7 * STRETCH;
const HIGH = 19 * STRETCH;

// Where the street is drawn from, so that x stays well inside the camera's lane.
export function originFor(x: number, origin: number): number {
  let next = origin;
  while (x - next > HIGH) next += LEAP;
  while (x - next < LOW && next > START) next -= LEAP;
  return next;
}

// Turned this far out of the street's line, toward the camera, so that the face shows.
const OPEN = 0.42;
const TURN_SPEED = 9;
const CASE_BACK = 0.72;
const CASE_SCALE = 1.32;
const CASE_LEAN = 0.62;
// While he plays the camera looks lower, which lifts him and the piano above the keys laid over the bottom of the picture.
const PLAY_FLOOR = -2.6;
const DUSK_LIMIT = 0.5;
const DUSK_SECONDS = 90;

const ramp = (from: number, to: number, value: number) => THREE.MathUtils.smoothstep(value, from, to);

// What the door, the friend and the window do in the seconds after he is home.
export function homecoming(view: Pick<WalkView, 'stage' | 'into'>): { door: number; inside: number; window: number } {
  const { stage, into } = view;
  if (stage === 'inside') return { door: ramp(0, 0.8, into) * (1 - ramp(2.2, 3, into)), inside: ramp(0.7, 2.2, into), window: 0 };
  if (stage === 'light') return { door: 0, inside: 1, window: ramp(0.7, 1.2, into) };
  if (stage === 'dark' || stage === 'words' || stage === 'done') return { door: 0, inside: 1, window: 1 };
  return { door: 0, inside: 0, window: 0 };
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const wanted = new THREE.Vector3();
const turn = new THREE.Quaternion();
const parent = new THREE.Quaternion();

// Turns a bone so that its child lies in the direction of `target`, in the world.
function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3, weight: number): void {
  bone.updateWorldMatrix(true, true);
  from.setFromMatrixPosition(bone.matrixWorld);
  to.setFromMatrixPosition(child.matrixWorld).sub(from).normalize();
  wanted.copy(target).sub(from).normalize();
  turn.setFromUnitVectors(to, wanted);
  bone.parent!.getWorldQuaternion(parent);
  const local = parent.clone().invert().multiply(turn).multiply(parent).multiply(bone.quaternion);
  bone.quaternion.slerp(local, weight);
  bone.updateWorldMatrix(false, true);
}

function drawShadow(context: CanvasRenderingContext2D, w: number): void {
  const round = context.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  round.addColorStop(0, 'rgba(18,16,34,0.62)');
  round.addColorStop(0.5, 'rgba(18,16,34,0.3)');
  round.addColorStop(1, 'rgba(18,16,34,0)');
  context.fillStyle = round;
  context.fillRect(0, 0, w, w);
}

const snapshot = (id: CharacterId, x: number, z: number, yaw: number): PlayerSnapshot => ({
  playerId: id, pos: { x, y: 0, z }, yaw, seat: null, hands: null, ground: null, walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true,
  inventory: [null, null, null], slot: 0, hold: null, health: 100, downed: null,
});

export function createWalkScene(options: WalkSceneOptions): WalkScene {
  const root = new THREE.Group();
  root.name = 'walk-home';
  const camera = createLaneCamera();
  const game = options.game ?? instantiate;
  const set = createWalkSet({ lite: options.lite, piano: options.me === 'huu', assets: options.assets, game, pictures: options.pictures, creditAt: options.creditAt });

  const front = new THREE.DirectionalLight(0xffdcb8, 2);
  front.position.set(9, 7, 9);
  const sky = new THREE.HemisphereLight(0xc9d6f2, 0x7d6a66, 1.7);
  root.add(set.root, sky, front, front.target);

  // In the street's own metres, so that moving the origin is no step for the figure.
  const street = new THREE.Group();
  street.name = 'walker';
  root.add(street);
  const order = CHARACTER_IDS.indexOf(options.me);
  const friend = createPlayerMesh(CHARACTER_NAMES[options.me], PLAYER_COLOURS[order % PLAYER_COLOURS.length]!, options.appearance ?? defaultAppearance(options.me));
  friend.name = 'friend';
  setNameVisible(friend, false);
  street.add(friend);
  const bones = (['upperArmRight', 'lowerArmRight', 'handRight'] as const).map((name) => friend.getObjectByName(HUMAN_BONES[name]));

  const owned: THREE.Material[] = [];
  // Turned about its wheels: `lean` on z, the model's broad side to the camera.
  const luggage = new THREE.Group();
  luggage.name = 'suitcase';
  const model = game('airport.suitcaseRolling');
  if (model) {
    model.scale.multiplyScalar(CASE_SCALE);
    model.rotation.y = Math.PI / 2;
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const dyed = (mesh.material as THREE.MeshStandardMaterial).clone();
      dyed.color.copy(caseBase(dyed)).multiply(new THREE.Color(CASE_TINTS[order]));
      owned.push(dyed);
      mesh.material = dyed;
    });
    luggage.add(model);
  }
  street.add(luggage);

  const shade = canvasTexture(64, 64, drawShadow);
  const ground = new THREE.MeshBasicMaterial({ map: shade, color: shade ? 0xffffff : 0x000000, opacity: shade ? 1 : 0.2, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = () => {
    const mesh = new THREE.Mesh(flat, ground);
    mesh.renderOrder = 2;
    street.add(mesh);
    return mesh;
  };
  const shadows = [shadow(), shadow()] as const;

  let origin = START;
  let yaw = -Math.PI / 2 - OPEN;
  let dawn = 0;
  let lamp = 0;
  let still = 0;
  let caseX = 0;
  let caseLean = 0;
  let side = 1;
  let now = 0;
  let fresh = true;
  const handle = new THREE.Vector3();

  return {
    root,
    camera,
    update(view, seconds, aspect) {
      now += seconds;
      const wasAt = origin;
      origin = originFor(view.x, fresh ? START : origin);
      if (view.left === null) dawn += (DUSK_LIMIT - dawn) * (1 - Math.exp(-seconds / DUSK_SECONDS));
      else dawn += (1 - dawn) * Math.min(1, seconds / Math.max(view.left, seconds, 1e-6));
      if (view.stage !== 'street') dawn = 1;
      lamp += ((view.doorX === null ? 0 : 1) - lamp) * (fresh ? 1 : 1 - Math.exp(-2.5 * seconds));

      const floor = view.canPlay ? PLAY_FLOOR : 0;
      const target = { x: view.x - origin, floor, facing: view.facing };
      if (fresh) camera.snap(target, aspect);
      else {
        if (origin !== wasAt) camera.snap({ x: camera.x - (origin - wasAt) - Math.sign(view.facing) * LANE_VIEW.lead, floor, facing: view.facing }, aspect);
        camera.update(target, seconds, aspect);
      }
      const home = homecoming(view);
      set.update({ x: camera.x + origin, origin, doorX: view.doorX, lamp, door: home.door, window: home.window, dawn }, seconds);
      street.position.x = -origin;

      const seat = set.pianoSeat;
      const goingIn = home.inside > 0;
      const z = goingIn ? THREE.MathUtils.lerp(0, set.homeDoor.z - 0.9, home.inside) : 0;
      const pointed = goingIn ? 0 : view.stage !== 'street' ? Math.PI - 0.5 : view.facing > 0 ? -Math.PI / 2 - OPEN : Math.PI / 2 + OPEN;
      // Round by the camera's side, never with his back to it, but for the door.
      const around = goingIn || yaw > -0.2 && yaw < 0.2 ? pointed : pointed < 0 ? pointed + Math.PI * 2 : pointed;
      const current = !goingIn && yaw < 0 ? yaw + Math.PI * 2 : yaw;
      yaw = fresh ? around : current + (around - current) * Math.min(1, TURN_SPEED * seconds);

      friend.visible = home.inside < 1;
      still = view.speed > 0.05 && !view.seated ? 0 : still + seconds;
      if (view.seated) {
        friend.position.set(seat.x, seat.y, seat.z);
        friend.rotation.set(0, seat.yaw, 0);
        seatPlayerMesh(friend, 'drive', seconds, now);
      } else placePlayerMesh(friend, snapshot(options.me, view.x, z, yaw), seconds, now);

      // The suitcase follows his back, leaning toward his hand, and stands up when he stops.
      side += (view.facing - side) * (fresh ? 1 : 1 - Math.exp(-7 * seconds));
      caseX = (view.seated ? seat.x - 0.75 : view.x) - side * (view.seated ? 0 : CASE_BACK);
      const lean = view.seated || still > 0.6 ? 0 : -side * CASE_LEAN;
      caseLean += (lean - caseLean) * (fresh ? 1 : 1 - Math.exp(-8 * seconds));
      luggage.visible = friend.visible;
      luggage.position.set(caseX, 0, (view.seated ? 0.05 : 0.16) + z);
      luggage.rotation.z = caseLean;

      const [upper, lower, hand] = bones;
      if (upper && lower && hand && friend.visible && !view.seated) {
        const weight = goingIn ? 0 : Math.min(1, Math.abs(caseLean) / CASE_LEAN);
        if (weight > 0.02) {
          street.updateWorldMatrix(true, false);
          luggage.updateWorldMatrix(false, false);
          handle.set(0, 0.75 * CASE_SCALE, 0).applyMatrix4(luggage.matrixWorld);
          aim(upper, lower, handle, weight);
          aim(lower, hand, handle, weight);
        }
      }

      const [mine, its] = shadows;
      mine.visible = friend.visible && !view.seated;
      its.visible = luggage.visible;
      mine.position.set(view.x, 0.015, z);
      mine.scale.set(0.95, 1, 0.62);
      its.position.set(caseX - Math.sin(caseLean) * 0.25, 0.015, luggage.position.z);
      its.scale.set(0.75, 1, 0.5);
      fresh = false;
    },
    snap() {
      fresh = true;
    },
    dispose() {
      set.dispose();
      disposePlayerMesh(friend);
      for (const material of owned) material.dispose();
      flat.dispose();
      ground.dispose();
      shade?.dispose();
      root.clear();
    },
  };
}
