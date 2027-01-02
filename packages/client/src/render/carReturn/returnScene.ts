import { VEHICLES, type Appearance, type CharacterId, type Emote, INSPECTION_POINTS, type InspectionStop, type InspectionView, type InspectorPose } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { conditionsLook, type Look } from '../conditions';
import { mergeStatic } from '../mergeStatic';
import { loadModels } from '../models';
import { createVehicleMesh } from '../vehicleMesh';
import { createFriends, createInspector, type Friends, type Inspector, type ReturnFigure } from './returnPeople';
import { Marks, RETURN_MODELS, createReturnSet, type ReturnSet } from './returnSet';

// The car return: give it the inspection's view and the friends each frame, and draw `root` with `camera` under the game's midday sky and sun.

export type { ReturnFigure };

export interface ReturnFrame {
  view: InspectionView;
  present: readonly CharacterId[];
  figures: readonly ReturnFigure[];
}

export interface ReturnSceneOptions {
  // Phones and software GL: no sun's shadows, only the soft patches under things.
  lite: boolean;
  me: CharacterId;
  appearances?: Partial<Record<CharacterId, Appearance>>;
  reducedMotion?: boolean;
}

export interface ReturnScene {
  root: THREE.Group;
  // Moved by update(); a game that uses its own camera leaves this one aside.
  camera: THREE.PerspectiveCamera;
  // Draws everything again with the models loaded by now.
  build(): void;
  load(): Promise<void>;
  update(frame: ReturnFrame, seconds: number, aspect: number): void;
  emote(id: CharacterId, emote: Emote): void;
  // Words over a friend's head.
  say(id: CharacterId, text: string): void;
  // The next update shows everything where it is, without easing.
  snap(): void;
  dispose(): void;
}

export const CAMERA_FOV = 34;
export interface Shot {
  // Round the car (radians from +z toward +x), how far from its middle, and how high.
  angle: number;
  far: number;
  high: number;
  // How far he steps along the car's side from where the rules put him, so that what he shows is not behind his back.
  aside?: readonly [number, number];
}
export const SHOTS: Record<InspectionStop, Shot> = {
  greet: { angle: -2.15, far: 6, high: 1.75 },
  'tyre-front-left': { angle: -1.15, far: 5.2, high: 1.7 },
  bonnet: { angle: -2.7, far: 6.1, high: 1.95 },
  'tyre-front-right': { angle: 1.3, far: 5.2, high: 1.7 },
  fuel: { angle: 0.8, far: 5.6, high: 1.8, aside: [0, -0.5] },
  boot: { angle: 0.5, far: 6, high: 1.8 },
  scratch: { angle: -2, far: 5.1, high: 1.75, aside: [0, 0.6] },
  verdict: { angle: -1.2, far: 5.5, high: 1.65 },
};
const CAMERA_EASE = 0.9;
const TURN_RATE = 7;

// The midday the car is returned in, for the game's applyConditions: a warm high sun from the office's side.
export const RETURN_LOOK: Look = {
  ...conditionsLook('midday', 'clear'),
  sunDirection: { x: -0.55, y: 0.78, z: -0.3 },
  sunColour: 0xfff0cf,
  sunIntensity: 3,
  ambient: 1.1,
  environmentIntensity: 0.65,
  exposure: 1.08,
  sky: 0x7db8ee,
  fog: { colour: 0xd9e6ee, near: 180, far: 1100 },
};

const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export interface Surface {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

const NOTE_SIZE = 0.21;
// Which way each stop's point is reached from outside the car.
const INTO: Record<InspectionStop, readonly [number, number, number]> = {
  greet: [0, -1, 0], 'tyre-front-left': [1, 0, 0], bonnet: [0, -1, 0], 'tyre-front-right': [-1, 0, 0], fuel: [-1, 0, 0], boot: [0, 0, -1], scratch: [1, 0, 0], verdict: [1, 0, 0],
};
// The note beside the scratch, not over it.
const NOTE_SHIFT: Partial<Record<InspectionStop, readonly [number, number, number]>> = { scratch: [0, 0.14, -0.42], boot: [-0.3, 0, 0], fuel: [0, -0.05, 0] };

// Where a stop's point really is on the body: found by looking at it from outside.
export function onBody(car: THREE.Object3D, stop: InspectionStop, shift: readonly [number, number, number] = [0, 0, 0]): Surface | null {
  const p = INSPECTION_POINTS[stop];
  const way = new THREE.Vector3(...INTO[stop]);
  const from = new THREE.Vector3(p.x + shift[0], p.y + shift[1], p.z + shift[2]).addScaledVector(way, -3);
  car.updateWorldMatrix(true, true);
  const hit = new THREE.Raycaster(from, way).intersectObject(car, true)[0];
  if (!hit?.face) return null;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (normal.dot(way) > 0) normal.negate();
  return { point: hit.point, normal };
}

// 0 when the view from `eye` to him is clear, up to 1 with somebody squarely in it.
function blocked(figures: readonly ReturnFigure[], eye: THREE.Vector3, him: { x: number; z: number }): number {
  const [dx, dz] = [him.x - eye.x, him.z - eye.z];
  const long = dx * dx + dz * dz || 1;
  return figures.reduce((most, f) => {
    const t = THREE.MathUtils.clamp(((f.x - eye.x) * dx + (f.z - eye.z) * dz) / long, 0, 0.8);
    const off = Math.hypot(f.x - eye.x - dx * t, f.z - eye.z - dz * t);
    return Math.max(most, THREE.MathUtils.clamp((1.4 - off) / 0.7, 0, 1));
  }, 0);
}

function stuck(object: THREE.Object3D, at: Surface, lift: number, roll: number): void {
  object.position.copy(at.point).addScaledVector(at.normal, lift);
  // Upright on a side or the back; on the bonnet its top is toward the windscreen.
  const up = Math.abs(at.normal.y) > 0.7 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const z = at.normal.clone();
  const x = up.clone().cross(z).normalize();
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
  object.rotateZ(roll);
}

export function createReturnScene(options: ReturnSceneOptions): ReturnScene {
  const root = new THREE.Group();
  root.name = 'car-return';
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.3, 1000);
  let set: ReturnSet | null = null;
  let inspector: Inspector | null = null;
  let friends: Friends | null = null;
  let car: THREE.Group | null = null;
  const notes = new Map<InspectionStop, THREE.Mesh>();
  const owned: { dispose(): void }[] = [];
  let now = 0;
  let angle = 0;
  let far = SHOTS.greet.far;
  let high = SHOTS.greet.high;
  let yaw = 0;
  const aside = new THREE.Vector2();
  let lift = 0;
  let fresh = true;
  let gone = false;
  const look = new THREE.Vector3();
  const want = new THREE.Vector3();
  const target = new THREE.Vector3();

  // One blob under him and one under each friend, moved each frame.
  let shades: THREE.InstancedMesh | null = null;
  const matrix = new THREE.Matrix4();

  const clear = () => {
    set?.dispose();
    inspector?.dispose();
    friends?.dispose();
    for (const item of owned.splice(0)) item.dispose();
    notes.clear();
    root.clear();
    shades = null;
  };

  const build = () => {
    if (gone) return;
    clear();
    fresh = true;
    set = createReturnSet({ lite: options.lite });
    root.add(set.group);

    car = new THREE.Group();
    car.name = 'lodgy';
    const body = createVehicleMesh(VEHICLES.lodgy, options.lite, options.lite);
    // The vehicle's origin is its chassis; the ground is under its tyres.
    const box = new THREE.Box3().setFromObject(body);
    body.position.y = -box.min.y;
    car.add(body);
    car.traverse((o) => (o.castShadow = o.receiveShadow = !options.lite));
    root.add(car);
    for (const m of mergeStatic(car, [car])) owned.push(m.geometry);

    const yellow = new THREE.MeshStandardMaterial({ color: 0xffdf3d, roughness: 0.8, metalness: 0, emissive: 0x4a3c00, side: THREE.DoubleSide });
    // A slip with its lower corner lifting, and three lines of small writing.
    const paper = new THREE.PlaneGeometry(NOTE_SIZE, NOTE_SIZE, 4, 4);
    const at = paper.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (at.getY(i) < 0) at.setZ(i, 0.022 * (-at.getY(i) / NOTE_SIZE) * 2 * Math.max(0, at.getX(i) / NOTE_SIZE + 0.2));
    paper.computeVertexNormals();
    const inkShape = new THREE.BufferGeometry();
    const lines: number[] = [];
    for (const [y, w] of [[0.035, 0.1], [0.008, 0.085], [-0.019, 0.055]] as const) {
      const [x0, x1] = [-0.052, -0.052 + w];
      lines.push(x0, y, 0, x1, y, 0, x1, y + 0.008, 0, x0, y, 0, x1, y + 0.008, 0, x0, y + 0.008, 0);
    }
    inkShape.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    inkShape.computeVertexNormals();
    const ink = new THREE.MeshStandardMaterial({ color: 0x3a3320, roughness: 1, metalness: 0 });
    owned.push(yellow, paper, inkShape, ink);
    for (const [i, stop] of (['bonnet', 'fuel', 'boot', 'scratch'] as const).entries()) {
      const spot = onBody(car, stop, NOTE_SHIFT[stop]);
      if (!spot) continue;
      const note = new THREE.Mesh(paper, yellow);
      note.name = `note-${stop}`;
      const writing = new THREE.Mesh(inkShape, ink);
      writing.position.z = 0.0035;
      note.add(writing);
      stuck(note, spot, 0.012, [0.12, -0.1, 0.06, -0.14][i]!);
      note.visible = false;
      notes.set(stop, note);
      root.add(note);
    }

    // The scratch: three long strokes, dark to the bare metal with a pale edge, each corner laid on the body by its own look at it.
    const strokes: number[] = [];
    const edges: number[] = [];
    for (const [z, y, long, rise] of [[-0.24, 0.03, 0.46, 0.1], [-0.13, -0.05, 0.34, 0.07], [-0.02, 0.09, 0.26, 0.04]] as const) {
      const corner = (k: number, high: number, lift: number) => {
        const spot = onBody(car!, 'scratch', [0, y + rise * k + high, z + long * k]);
        return spot ? spot.point.addScaledVector(spot.normal, lift) : null;
      };
      const band = (to: number[], low: number, high: number, lift: number) => {
        for (let i = 0; i < 8; i++) {
          const [a, b] = [i / 8, (i + 1) / 8];
          const taper = (k: number) => 0.35 + 0.65 * Math.sin(Math.PI * k);
          const quad = [corner(a, low * taper(a), lift), corner(b, low * taper(b), lift), corner(b, high * taper(b), lift), corner(a, high * taper(a), lift)];
          if (quad.some((q) => !q)) continue;
          for (const n of [0, 1, 2, 0, 2, 3]) to.push(quad[n]!.x, quad[n]!.y, quad[n]!.z);
        }
      };
      band(strokes, 0, 0.016, 0.006);
      band(edges, -0.01, 0, 0.005);
    }
    for (const [name, points, colour] of [['scratch', strokes, 0x4a4a52], ['scratch-edge', edges, 0xb9a58c]] as const) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geometry.computeVertexNormals();
      const material = new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide });
      owned.push(geometry, material);
      const mark = new THREE.Mesh(geometry, material);
      mark.name = name;
      root.add(mark);
    }

    // The sun's shadow map leaves a gap where a thing meets the ground: soft dark patches close it on every device.
    const under = new Marks();
    under.blob(0, 0, 2.7, 5.4, options.lite ? 0.62 : 0.4);
    if (!options.lite) {
      for (const x of [-VEHICLES.lodgy.wheelX, VEHICLES.lodgy.wheelX]) for (const z of [-VEHICLES.lodgy.wheelZ, VEHICLES.lodgy.wheelZ]) under.blob(x, z, 0.55, 0.95, 0.6, 0x000000, 0.014);
    }
    const soft = under.build('car-shadow');
    root.add(soft);
    owned.push(soft.geometry, soft.material as THREE.Material);
    const one = new Marks();
    one.blob(0, 0, 0.85, 0.85, 0.7, 0x000000, 0);
    const patch = one.build('one');
    shades = new THREE.InstancedMesh(patch.geometry, patch.material, 7);
    shades.name = 'people-shadows';
    shades.frustumCulled = false;
    shades.renderOrder = 2;
    root.add(shades);
    owned.push(patch.geometry, patch.material as THREE.Material, shades);

    inspector = createInspector();
    if (inspector) root.add(inspector.root);
    friends = createFriends(options.me, options.appearances ?? {});
    root.add(friends.group);
  };

  const aim = (frame: ReturnFrame, him: InspectorPose, seconds: number, aspect: number) => {
    const shot = SHOTS[him.stop];
    const k = fresh ? 1 : Math.min(1, seconds / (options.reducedMotion === true ? CAMERA_EASE * 2.5 : CAMERA_EASE));
    angle += turned(angle, shot.angle) * (fresh ? 1 : k);
    if (fresh) angle = shot.angle;
    far += (shot.far - far) * k;
    high += (shot.high - high) * k;
    // A narrow screen stands further off, and so does a phone on its side, whose words take the bottom of the picture.
    const pull = aspect > 1.95 ? 1.22 : THREE.MathUtils.clamp(1.95 / aspect, 1, 1.12);
    camera.position.set(Math.sin(angle) * far * pull, high * pull, Math.cos(angle) * far * pull);
    // Somebody standing in the way, or at the camera itself, is looked over.
    const over = blocked(frame.figures, camera.position, him);
    lift += (over - lift) * (fresh ? 1 : Math.min(1, seconds * 2.5));
    camera.position.y += lift * 1.4;
    want.set(him.x * 0.68, 1, him.z * 0.68);
    if (fresh) look.copy(want);
    else look.lerp(want, Math.min(1, seconds / 0.6));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    // The sheet takes the right of the picture: what is looked at sits left of the middle.
    camera.setViewOffset(1000 * aspect, 1000, 1000 * aspect * (aspect > 1.95 ? 0.17 : 0.06), 95, 1000 * aspect, 1000);
  };

  // Where he is drawn: the rules' place, a step aside where that shows more, and turned to who he is talking to.
  const acted = (pose: InspectorPose, seconds: number): InspectorPose => {
    const step = SHOTS[pose.stop].aside ?? [0, 0];
    const k = fresh ? 1 : Math.min(1, seconds * 3);
    if (pose.act !== 'walk') {
      aside.x += (step[0] - aside.x) * k;
      aside.y += (step[1] - aside.y) * k;
    } else aside.multiplyScalar(1 - k);
    const x = pose.x + aside.x;
    const z = pose.z + aside.y;
    let wanted = pose.yaw;
    const speaking = pose.act === 'talk' || pose.act === 'sigh' || pose.act === 'point' || (pose.stop === 'verdict' && pose.act === 'write');
    if (speaking) {
      const toCamera = Math.atan2(x - camera.position.x, z - camera.position.z);
      const point = INSPECTION_POINTS[pose.stop];
      // Pointing, he stands half way between it and his audience.
      wanted = pose.act === 'point' ? toCamera + turned(toCamera, Math.atan2(x - point.x, z - point.z)) * 0.55 : toCamera + 0.3;
    }
    yaw += turned(yaw, wanted) * (fresh ? 1 : Math.min(1, seconds * TURN_RATE));
    return { ...pose, x, z, yaw };
  };

  build();
  return {
    root,
    camera,
    build,
    async load() {
      await loadModels(RETURN_MODELS);
      build();
    },
    update(frame, seconds, aspect) {
      if (gone) return;
      now += seconds;
      // The camera first: where he turns depends on where it stands.
      aim(frame, frame.view.inspector, seconds, aspect);
      const him = acted(frame.view.inspector, seconds);
      const point = INSPECTION_POINTS[him.stop];
      inspector?.set(him, target.set(point.x, point.y, point.z), seconds, now);
      friends?.update(frame.present, frame.figures, seconds, now);
      for (const [stop, note] of notes) note.visible = frame.view.notes.includes(stop);
      if (shades) {
        let n = 0;
        shades.setMatrixAt(n++, matrix.makeTranslation(him.x, 0.014, him.z));
        for (const f of frame.figures) if (frame.present.includes(f.id) && n < 7) shades.setMatrixAt(n++, matrix.makeTranslation(f.x, (f.y ?? 0) + 0.014, f.z));
        shades.count = n;
        shades.instanceMatrix.needsUpdate = true;
      }
      fresh = false;
    },
    emote(id, emote) {
      friends?.emote(id, emote, now);
    },
    say(id, text) {
      friends?.say(id, text, now);
    },
    snap() {
      fresh = true;
    },
    dispose() {
      gone = true;
      clear();
    },
  };
}
