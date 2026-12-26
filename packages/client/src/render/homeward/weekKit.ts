import { defaultAppearance, type Appearance, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { disposeScene } from '../disposeScene';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from '../humanRig';
import type { ClipName } from '../humanMotion';
import { mergeStatic } from '../mergeStatic';
import type { ModelKey } from '../modelManifest';
import { aimBone } from '../palaisFigures';
import { elbowAt } from '../riadActing';

export interface WeekDeps {
  lite: boolean;
  appearances?: Partial<Record<CharacterId, Appearance>>;
  model?: (key: ModelKey) => THREE.Object3D | null;
}

type Vec = [number, number, number];
export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

export interface SkyColours {
  horizon: number;
  mid: number;
  top: number;
}

// The cabin's six windows show the whole strip, each a sixth of it.
export const WEEK_PICTURE_ASPECT = 6;
// Tan of half the camera's vertical angle: narrow, so that the figures at the ends are not stretched.
const HALF_TAN = Math.tan((6 * Math.PI) / 180);
// The windows used by n friends, the middle ones first.
export const WINDOWS: readonly (readonly number[])[] = [[], [2], [2, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]];
const UP = new THREE.Vector3(0, 1, 0);

export interface Fig {
  holder: THREE.Group;
  human: Human | null;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly width: number;
  // m from the camera to the plane the friends stand on.
  readonly away: number;
  private readonly still = new THREE.Group();
  private readonly humans: Human[] = [];
  private readonly made: THREE.BufferGeometry[] = [];
  private readonly painted: THREE.Material[] = [];
  private readonly lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  private readonly flat: THREE.MeshBasicMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly spot: THREE.DataTexture;
  private readonly soft: THREE.MeshBasicMaterial;
  private readonly bright: THREE.MeshBasicMaterial;

  constructor(readonly deps: WeekDeps, readonly h: number, cy: number, lift = 0.4) {
    this.width = h * WEEK_PICTURE_ASPECT;
    this.away = h / 2 / HALF_TAN;
    this.camera = new THREE.PerspectiveCamera(12, WEEK_PICTURE_ASPECT, 0.2, 500);
    this.camera.position.set(0, cy + lift, this.away);
    this.camera.lookAt(0, cy, 0);
    this.scene.add(this.still);
    const size = 64;
    const pixels = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const r = Math.hypot(((i % size) + 0.5) / size - 0.5, (Math.floor(i / size) + 0.5) / size - 0.5) * 2;
      const a = Math.max(0, 1 - r);
      pixels.set([255, 255, 255, Math.round(255 * a * a * (3 - 2 * a))], i * 4);
    }
    this.spot = new THREE.DataTexture(pixels, size, size);
    this.spot.magFilter = this.spot.minFilter = THREE.LinearFilter;
    this.spot.needsUpdate = true;
    const veil = { map: this.spot, vertexColors: true, transparent: true, depthWrite: false };
    this.soft = new THREE.MeshBasicMaterial(veil);
    this.bright = new THREE.MeshBasicMaterial({ ...veil, blending: THREE.AdditiveBlending, fog: false });
  }

  // The middle of window i where the friends stand.
  slot(i: number): number {
    return (i - 2.5) * this.h;
  }

  // The x that is seen in the middle of window i at another depth.
  at(i: number, z: number): number {
    return (this.slot(i) * (this.away - z)) / this.away;
  }

  // The yaw that turns a figure most of the way to the camera.
  facing(x: number, z: number): number {
    return Math.atan2(-x, this.away - z) * 0.6;
  }

  // One friend alone is drawn larger: the picture is cropped about the crown, which stays where it was.
  closeUp(id: CharacterId, by = 0.8): void {
    const head = this.scene.getObjectByName(`friend-${id}`)?.getObjectByName('Head');
    if (!head) return;
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const at = head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.2, 0)).project(this.camera);
    const [u, v] = [(at.x + 1) / 2, (1 - at.y) / 2];
    const [w, h] = [WEEK_PICTURE_ASPECT * 100, 100];
    this.camera.setViewOffset(w, h, u * (1 - by) * w, v * (1 - by) * h, w * by, h * by);
  }

  lights(key: number, sky: number, ground: number, rim: number, strength = 1): void {
    const fill = new THREE.HemisphereLight(sky, ground, 1.75 * strength);
    const sun = new THREE.DirectionalLight(key, 2.1 * strength);
    sun.position.set(2, 3, 6);
    const back = new THREE.DirectionalLight(rim, 2.2 * strength);
    back.position.set(-4, 3, -4);
    this.scene.add(fill, sun, back);
  }

  fog(colour: number, near: number, far: number): void {
    this.scene.fog = new THREE.Fog(colour, near, far);
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, colour: number, at: Place, alpha?: number): THREE.Mesh {
    const count = geometry.getAttribute('position').count;
    const size = alpha === undefined ? 3 : 4;
    if (!geometry.getAttribute('color')) {
      const c = new THREE.Color(colour);
      const colours = new Float32Array(count * size);
      for (let i = 0; i < count; i++) colours.set(size === 4 ? [c.r, c.g, c.b, alpha!] : [c.r, c.g, c.b], i * size);
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, size));
    }
    this.made.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    mesh.rotation.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0);
    mesh.scale.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1);
    this.still.add(mesh);
    return mesh;
  }

  part(geometry: THREE.BufferGeometry, colour: number, at: Place = {}): THREE.Mesh {
    return this.mesh(geometry, this.lit, colour, at);
  }

  // Unlit: lamps, flames, screens.
  glow(geometry: THREE.BufferGeometry, colour: number, at: Place = {}): THREE.Mesh {
    return this.mesh(geometry, this.flat, colour, at);
  }

  box(w: number, h: number, d: number, colour: number, at: Place, r = 0.06): THREE.Mesh {
    return this.part(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), colour, at);
  }

  cyl(top: number, bottom: number, h: number, colour: number, at: Place, sides = 18): THREE.Mesh {
    return this.part(new THREE.CylinderGeometry(top, bottom, h, sides), colour, at);
  }

  ball(r: number, colour: number, at: Place, detail = 14): THREE.Mesh {
    return this.part(new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)), colour, at);
  }

  pill(r: number, length: number, colour: number, at: Place): THREE.Mesh {
    return this.part(new THREE.CapsuleGeometry(r, length, 4, 10), colour, at);
  }

  lathe(points: readonly (readonly [number, number])[], colour: number, at: Place, sides = 20): THREE.Mesh {
    return this.part(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides), colour, at);
  }

  tube(points: readonly Vec[], r: number, colour: number, segments = 24): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.part(new THREE.TubeGeometry(curve, segments, r, 6), colour);
  }

  private veil(material: THREE.Material, colour: number, alpha: number, w: number, h: number, at: Place): void {
    this.mesh(new THREE.PlaneGeometry(w, h), material, colour, at, alpha);
  }

  shadow(x: number, z: number, w: number, d = w * 0.6, alpha = 0.45, y = 0.012): void {
    this.veil(this.soft, 0x1a0c10, alpha, w, d, { x, y, z, rx: -Math.PI / 2 });
  }

  // Light in the air, facing the camera.
  halo(x: number, y: number, z: number, w: number, colour: number, alpha = 0.6, h = w): void {
    this.veil(this.bright, colour, alpha, w, h, { x, y, z });
  }

  // Dust, steam and cloud.
  puff(x: number, y: number, z: number, w: number, colour: number, alpha = 0.5, h = w): void {
    this.veil(this.soft, colour, alpha, w, h, { x, y, z });
  }

  // A dome of three colours, its change within the little sky a narrow strip shows.
  sky({ horizon, mid, top }: SkyColours): void {
    const geometry = new THREE.SphereGeometry(200, 24, 60, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.35);
    const at = geometry.getAttribute('position');
    const [a, b, c] = [new THREE.Color(horizon), new THREE.Color(mid), new THREE.Color(top)];
    const out = new THREE.Color();
    const colours = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const up = at.getY(i) / 200;
      if (up < 0.028) out.copy(a).lerp(b, THREE.MathUtils.smoothstep(up, 0, 0.028));
      else out.copy(b).lerp(c, THREE.MathUtils.smoothstep(up, 0.028, 0.08));
      colours.set([out.r, out.g, out.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.made.push(geometry);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.BackSide });
    this.scene.add(new THREE.Mesh(geometry, material));
  }

  // Ground, flat near the friends and rolling behind `from`.
  ground(colour: number, other: number, roll = 1.2, from = -6): void {
    const geometry = new THREE.PlaneGeometry(220, 130, 88, 60).rotateX(-Math.PI / 2).translate(0, 0, -50);
    const at = geometry.getAttribute('position');
    const [a, b] = [new THREE.Color(colour), new THREE.Color(other)];
    const out = new THREE.Color();
    const colours = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      const back = THREE.MathUtils.smoothstep(from - z, 0, 14);
      const wave = Math.sin(x * 0.17 + z * 0.09) + 0.6 * Math.sin(x * 0.07 - z * 0.21 + 2);
      at.setY(i, back * roll * (wave * 0.6 + 0.4));
      out.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.63 + Math.sin(z * 0.4) * 2) * Math.sin(z * 0.51 + x * 0.11));
      colours.set([out.r, out.g, out.b], i * 3);
    }
    geometry.computeVertexNormals();
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.part(geometry, colour);
  }

  // A smooth hill; `snow` caps it.
  hill(x: number, z: number, w: number, h: number, colour: number, snow?: number): void {
    const geometry = snow === undefined ? new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.ConeGeometry(1, 1, 56, 24, true).translate(0, 0.5, 0);
    const at = geometry.getAttribute('position');
    const [a, b] = [new THREE.Color(colour), new THREE.Color(snow ?? colour)];
    const out = new THREE.Color();
    const colours = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
      const angle = Math.atan2(pz, px);
      const ridge = 1 + 0.13 * Math.sin(angle * 5 + x) * (1 - py) + 0.07 * Math.sin(angle * 11 + z) * (1 - py);
      // Peaks have shoulders and a broken line of crests.
      const tall = snow === undefined ? py : py * (1 - 0.14 * Math.max(0, Math.sin(angle * 3 + z)) * Math.min(1, (1 - py) * 4));
      at.setXYZ(i, px * ridge, tall, pz * ridge);
      const line = 0.56 + 0.09 * Math.sin(angle * 9 + x) + 0.06 * Math.sin(angle * 17);
      out.copy(a).lerp(b, snow === undefined ? 0 : THREE.MathUtils.smoothstep(tall, line - 0.03, line + 0.03));
      colours.set([out.r, out.g, out.b], i * 3);
    }
    geometry.computeVertexNormals();
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.part(geometry, colour, { x, z, sx: w / 2, sy: h * 0.6, sz: w / 4 });
  }

  // A model of the game stood on its spot, `size` metres on its longest side (or `tall` high); false when it is missing.
  model(key: ModelKey, at: Place & { size?: number; tall?: number; repaint?: Readonly<Record<string, number>> }): boolean {
    const found = this.deps.model?.(key);
    if (!found) return false;
    if (at.repaint) this.repaint(found, at.repaint);
    const box = new THREE.Box3().setFromObject(found);
    const have = box.getSize(new THREE.Vector3());
    const scale = at.tall !== undefined ? at.tall / have.y : at.size !== undefined ? at.size / Math.max(have.x, have.y, have.z) : 1;
    const holder = new THREE.Group().add(found);
    holder.scale.setScalar(scale);
    holder.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    holder.rotation.y = at.ry ?? 0;
    this.still.add(holder);
    return true;
  }

  // Trades a material's picture for a plain colour, on a copy of it: the model's own is shared with the game.
  private repaint(root: THREE.Object3D, colours: Readonly<Record<string, number>>): void {
    root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const colour = colours[material.name];
      if (colour === undefined) return;
      const plain = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6, metalness: 0, side: material.side });
      this.painted.push(plain);
      mesh.material = plain;
    });
  }

  // A figure posed by one clip; missing files leave an empty holder.
  person(look: HumanLook, at: Place & { clip?: ClipName; phase?: number }, name?: string): Fig {
    const holder = new THREE.Group();
    if (name) holder.name = name;
    holder.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    holder.rotation.y = at.ry ?? 0;
    this.scene.add(holder);
    const human = createHuman(look, { whole: true });
    if (human) {
      this.humans.push(human);
      holder.add(human.root);
      const action = human.actions.get(at.clip ?? 'idle') ?? human.actions.get('idle');
      if (action) {
        action.play();
        action.time = (at.phase ?? 0.2) * action.getClip().duration;
      }
      human.mixer.update(0);
      holder.updateMatrixWorld(true);
    }
    return { holder, human };
  }

  look(id: CharacterId): HumanLook {
    return lookFor(this.deps.appearances?.[id] ?? defaultAppearance(id));
  }

  friend(id: CharacterId, at: Place & { clip?: ClipName; phase?: number }): Fig {
    return this.person(this.look(id), at, `friend-${id}`);
  }

  // Sat on a seat whose top is at `seat`, its middle at x, z.
  seated(look: HumanLook, x: number, seat: number, z: number, ry = 0, name?: string): Fig {
    return this.person(look, { x: x + Math.sin(ry) * 0.23, y: seat - 0.37, z: z + Math.cos(ry) * 0.23, ry, clip: 'sit' }, name);
  }

  finish(): void {
    const merged = mergeStatic(this.scene, [this.still]);
    for (const mesh of merged) mesh.receiveShadow = false;
  }

  dispose(): void {
    for (const human of this.humans) {
      human.root.removeFromParent();
      disposeHuman(human);
    }
    // What is still in the scene is freed with it; the rest was merged away or unused.
    const left = new Set<unknown>();
    this.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) left.add(mesh.geometry).add(mesh.material);
    });
    disposeScene(this.scene);
    for (const thing of [...this.made, ...this.painted, this.lit, this.flat, this.soft, this.bright]) if (!left.has(thing)) thing.dispose();
    this.spot.dispose();
  }
}

// A bone turned about one of the world's axes.
export function turn(f: Fig, bone: 'spine' | 'neck' | 'head' | 'upperArmLeft' | 'upperArmRight' | 'hips', axis: 'x' | 'y' | 'z', angle: number): void {
  const b = f.human?.bones[bone];
  if (!b) return;
  b.updateWorldMatrix(true, false);
  const about = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(about, angle));
  b.quaternion.copy(world.premultiply(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()));
  b.updateMatrixWorld(true);
}

// Puts a wrist at `offset` from its shoulder, in metres of the figure's own frame (+z front, +x its left), turned with its holder.
export function reach(f: Fig, side: 'Left' | 'Right', offset: Vec, pole: Vec = [side === 'Left' ? 1 : -1, -0.6, -0.4]): void {
  if (!f.human) return;
  const { bones } = f.human;
  const [upper, lower, hand] = [bones[`upperArm${side}`], bones[`lowerArm${side}`], bones[`hand${side}`]];
  f.holder.updateMatrixWorld(true);
  const shoulder = upper.getWorldPosition(new THREE.Vector3());
  const elbowNow = lower.getWorldPosition(new THREE.Vector3());
  const wrist = hand.getWorldPosition(new THREE.Vector3());
  const long = shoulder.distanceTo(elbowNow);
  const short = elbowNow.distanceTo(wrist);
  const yaw = f.holder.rotation.y;
  const target = new THREE.Vector3(...offset).applyAxisAngle(UP, yaw).add(shoulder);
  const elbow = elbowAt(shoulder, target, long, short, new THREE.Vector3(...pole).applyAxisAngle(UP, yaw).normalize());
  aimBone(upper, lower, elbow.clone().sub(shoulder), 1);
  aimBone(lower, hand, target.clone().sub(elbow), 1);
}

export function handAt(f: Fig, side: 'Left' | 'Right' = 'Right'): THREE.Vector3 {
  f.holder.updateMatrixWorld(true);
  return f.human?.bones[`hand${side}`].getWorldPosition(new THREE.Vector3()) ?? f.holder.position.clone().add(new THREE.Vector3(side === 'Left' ? 0.2 : -0.2, 0.9, 0.2));
}

export type Gesture = 'idle' | 'cheer' | 'wave' | 'hips' | 'point' | 'startle' | 'shout' | 'phone' | 'dab' | 'clap' | 'hold' | 'thumb' | 'lap';

export function gesture(f: Fig, kind: Gesture): void {
  switch (kind) {
    case 'cheer':
      reach(f, 'Left', [0.18, 0.34, 0.14], [1, -0.6, 0]);
      reach(f, 'Right', [-0.18, 0.34, 0.14], [-1, -0.6, 0]);
      break;
    case 'wave':
      gesture(f, 'idle');
      reach(f, 'Right', [-0.24, 0.3, 0.14], [-1, -1, 0]);
      break;
    case 'hips':
      reach(f, 'Left', [0.02, -0.42, 0.02], [1, 0, -0.5]);
      reach(f, 'Right', [-0.02, -0.42, 0.02], [-1, 0, -0.5]);
      break;
    case 'point':
      reach(f, 'Right', [-0.28, 0.1, 0.34]);
      break;
    case 'startle':
      reach(f, 'Left', [0.22, 0.05, 0.3]);
      reach(f, 'Right', [-0.22, 0.05, 0.3]);
      break;
    case 'shout':
      reach(f, 'Left', [0.01, 0.13, 0.25], [1, -0.7, 0]);
      reach(f, 'Right', [-0.01, 0.13, 0.25], [-1, -0.7, 0]);
      break;
    case 'phone':
      reach(f, 'Left', [-0.1, -0.02, 0.4]);
      reach(f, 'Right', [0.1, 0.04, 0.42]);
      break;
    case 'dab':
      reach(f, 'Right', [-0.26, 0.26, 0.14]);
      reach(f, 'Left', [-0.3, 0.06, 0.28], [0.5, -1, 0]);
      break;
    case 'clap':
      reach(f, 'Left', [-0.12, -0.18, 0.3]);
      reach(f, 'Right', [0.12, -0.18, 0.3]);
      break;
    case 'hold':
      reach(f, 'Right', [0.02, -0.18, 0.38]);
      break;
    case 'thumb':
      reach(f, 'Right', [-0.12, -0.05, 0.4]);
      break;
    case 'lap':
      reach(f, 'Left', [-0.02, -0.33, 0.28]);
      reach(f, 'Right', [0.02, -0.33, 0.28]);
      break;
    case 'idle':
      reach(f, 'Left', [0.07, -0.52, 0.03], [0.3, 0, -1]);
      reach(f, 'Right', [-0.07, -0.52, 0.03], [-0.3, 0, -1]);
      break;
  }
}
