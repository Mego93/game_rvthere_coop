import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, type Appearance, type CharacterId, type Emote } from '@lodgy/shared';
import * as THREE from 'three';
import { instantiate } from '../models';
import { HomewardBatch, PLAIN, at, createPen, disposeTree, pour, rod, soft } from './homewardKit';
import { createFriends } from './homewardPeople';
import { CARRIAGE, createCarriage, createTunnel } from './metroCarriage';
import { ROUND, flat, lightSheet, roundedShape, softTexture } from './metroParts';
import { createPlatformSet } from './platformSet';
import { METRO_WALK_SECONDS, type MetroEffect, type MetroView } from '@lodgy/shared';

export interface MetroFigure {
  id: CharacterId;
  // Along the carriage, -5.5 to 5.5.
  x: number;
  // 0 faces the camera, PI/2 faces +x.
  yaw: number;
  moving: boolean;
}

export interface MetroFrame {
  view: MetroView;
  figures: MetroFigure[];
  // True on the screen of the friend who has been cut off.
  gone: boolean;
}

export interface MetroSceneOptions {
  lite: boolean;
  me: CharacterId;
  present: readonly CharacterId[];
  appearances?: Partial<Record<CharacterId, Appearance>>;
  reducedMotion?: boolean;
  // The game's models; `instantiate` when not given.
  model?: (key: 'airport.suitcaseRolling') => THREE.Object3D | null;
}

export interface MetroScene {
  root: THREE.Group;
  camera: THREE.PerspectiveCamera;
  // 0..1: how far the picture has gone to white, for the page's fade.
  readonly white: number;
  update(frame: MetroFrame, seconds: number, aspect: number): void;
  react(effects: readonly MetroEffect[]): void;
  emote(id: CharacterId, emote: Emote): void;
  dispose(): void;
}

const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);
const FAR = CARRIAGE.far;
const TUNNEL_SPEED = 13;
// The platform is this far off when the train is at full speed.
const PLATFORM_AWAY = 34;
const LEAVE_PULL = 1.5;
const WHITE_AT = 6;
const WHITE_SECONDS = 3;
const WHITE_SECONDS_REDUCED = 6;
const OUTSIDE = { x: -0.28, z: -2.75 } as const;
const BESIDE = { x: 0.4, z: -0.12 } as const;
const CASE_TINTS = [0xff9a85, 0x8fe0e0, 0xffdc7a, 0xb6dc93, 0xcfa5ee, 0xffbfd8];
const MAP = { y: 2.46, half: 1.08, from: 0.06, to: 0.9 } as const;
// How far apart in depth the friends' tracks are, so that two at one x never merge.
const TRACK = 0.13;
const FRONT = 0.48;
const LETTERS: Record<string, [number, number][][]> = {
  L: [[[0, 1], [0, 0], [1, 0]]],
  I: [[[0.5, 0], [0.5, 1]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.5], [0.75, 0.5]]],
  '1': [[[0.15, 0.72], [0.6, 1], [0.6, 0]]],
  '4': [[[0.75, 0], [0.75, 1], [0, 0.3], [1, 0.3]]],
};

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// The strip map's own plate with "LINE 14" in our strokes, and the light's case above the door.
function createBoard(): THREE.Group {
  const board = new THREE.Group();
  const batch = new HomewardBatch(() => [1, 1, 1]);
  const pen = createPen(batch);
  pour(pen, PLAIN, flat(roundedShape(-MAP.half, MAP.y - 0.15, MAP.half, MAP.y + 0.15, 0.14), 2), at(0, 0, FAR + 0.1), 0x2b3444);
  const plate = batch.group('map-plate');
  const words = new HomewardBatch(() => [1, 1, 1]);
  const ink = createPen(words);
  let x = -0.93;
  for (const letter of 'LINE 14') {
    if (letter === ' ') {
      x += 0.07;
      continue;
    }
    const wide = letter === 'I' ? 0.04 : 0.075;
    for (const line of LETTERS[letter]!) {
      for (let i = 0; i < line.length; i++) {
        const [a, b] = [line[Math.max(0, i - 1)]!, line[i]!];
        const to = [x + b[0] * wide, MAP.y - 0.065 + b[1] * 0.13, FAR + 0.12] as const;
        if (i > 0) rod(ink, PLAIN, [x + a[0] * wide, MAP.y - 0.065 + a[1] * 0.13, FAR + 0.12], to, 0.013, 0xf6f1e6, 6);
        soft(ink, PLAIN, ...to, 0.026, 0.026, 0.02, 0xf6f1e6, { radius: 0.012 });
      }
    }
    x += wide + 0.042;
  }
  const name = words.group('map-name');
  const rest = new HomewardBatch(() => [1, 1, 1]);
  const other = createPen(rest);
  soft(other, PLAIN, (MAP.from + MAP.to) / 2, MAP.y, FAR + 0.11, MAP.to - MAP.from, 0.016, 0.006, 0x6d7890, { radius: 0.003 });
  soft(other, PLAIN, 0, 2.21, FAR + 0.06, 0.92, 0.11, 0.05, 0x3b424d, { radius: 0.024 });
  plate.name = 'map-plate';
  name.name = 'map-name';
  board.add(plate, name, rest.group('lamp-case'));
  return board;
}

// Each mesh of the suitcase instanced once for all friends, tinted by instance; a rounded case of our own where the model is missing.
function createCases(model: THREE.Object3D | null): { group: THREE.Group; set(i: number, matrix: THREE.Matrix4): void; done(): void; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'cases';
  const parts: THREE.InstancedMesh[] = [];
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, CHARACTER_IDS.length);
    mesh.frustumCulled = false;
    CHARACTER_IDS.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(CASE_TINTS[i])));
    parts.push(mesh);
    group.add(mesh);
  };
  if (model) {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.userData = {};
      const source = [mesh.material].flat()[0] as THREE.MeshStandardMaterial;
      const material = new THREE.MeshStandardMaterial({ map: source.map, roughness: 0.6, color: source.map ? 0xffffff : source.color.clone().lerp(new THREE.Color(0xffffff), 0.6) });
      add(geometry, material);
    });
  }
  if (parts.length === 0) {
    const batch = new HomewardBatch((_p, n) => {
      const l = 0.7 + 0.3 * Math.max(0, n.y * 0.6 + n.z * 0.8);
      return [l, l, l];
    });
    const pen = createPen(batch);
    soft(pen, PLAIN, 0, 0.34, 0, 0.36, 0.52, 0.22, 0xffffff, { radius: 0.09 });
    soft(pen, PLAIN, 0, 0.67, 0, 0.18, 0.03, 0.04, 0x444a55, { radius: 0.014 });
    for (const x of [-0.08, 0.08]) rod(pen, PLAIN, [x, 0.58, 0], [x, 0.67, 0], 0.012, 0x444a55);
    for (const x of [-0.12, 0.12]) soft(pen, PLAIN, x, 0.04, 0, 0.07, 0.08, 0.08, 0x2a2e36, { radius: 0.034 });
    const mesh = batch.group().children[0] as THREE.Mesh;
    add(mesh.geometry, mesh.material as THREE.Material);
  }
  return {
    group,
    set: (i, matrix) => parts.forEach((p) => p.setMatrixAt(i, matrix)),
    done: () => parts.forEach((p) => (p.instanceMatrix.needsUpdate = true)),
    dispose() {
      for (const p of parts) p.dispose();
      disposeTree(group);
      group.clear();
    },
  };
}

export function createMetroScene(options: MetroSceneOptions): MetroScene {
  const { me, present, reducedMotion = false } = options;
  const root = new THREE.Group();
  root.name = 'metro';
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 80);

  const tunnel = createTunnel();
  const platform = createPlatformSet();
  const carriage = createCarriage();
  const train = new THREE.Group();
  train.name = 'train';
  train.add(carriage.group);
  const board = createBoard();
  train.add(board);
  root.add(tunnel.group, platform.group, train);

  const glow = softTexture(ROUND);
  const spill = softTexture((u, v) => (1 - Math.abs(u * 2 - 1)) ** 0.8 * v ** 1.4);
  const lamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.72, 4, 12).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b7482, toneMapped: false }));
  lamp.name = 'lamp';
  lamp.position.set(0, 2.21, FAR + 0.11);
  const plane = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 4;
    return mesh;
  };
  const wash = plane(3.8, 3.2, lightSheet(glow, 0xffffff, 0.5), 0, 1.75, FAR + 0.12);
  wash.name = 'wash';
  const washFloor = plane(3, 2.3, lightSheet(spill, 0xffffff, 0.5), 0, 0.012, FAR + 1.15 - wash.position.z);
  washFloor.rotation.x = -Math.PI / 2;
  washFloor.position.set(0, 0.016 - wash.position.y, 1.03);
  wash.add(washFloor);
  wash.visible = false;
  const doorGlow = plane(3.4, 3.1, lightSheet(glow, 0xfff4e0, 0), 0, 1.2, FAR + 0.03);
  doorGlow.name = 'door-glow';
  const doorSpill = plane(2.4, 2.5, lightSheet(spill, 0xfff4e0, 0), 0, 0.022, FAR + 1.25);
  doorSpill.rotation.x = -Math.PI / 2;
  train.add(lamp, wash, doorGlow, doorSpill);

  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.046, 20), new THREE.MeshBasicMaterial({ toneMapped: false }), CHARACTER_IDS.length);
  dots.name = 'map-dots';
  dots.frustumCulled = false;
  const rims = new THREE.InstancedMesh(new THREE.CircleGeometry(0.063, 20), new THREE.MeshBasicMaterial({ color: 0xaab6cc, toneMapped: false }), CHARACTER_IDS.length);
  rims.frustumCulled = false;
  train.add(rims, dots);

  const friends = createFriends(CHARACTER_IDS, { lite: options.lite, appearances: options.appearances });
  const cases = createCases((options.model ?? instantiate)('airport.suitcaseRolling'));
  root.add(friends.group, cases.group);

  const hemisphere = new THREE.HemisphereLight(0xfff3e2, 0x5a5266, 2);
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.4);
  sun.position.set(-2, 6, 5);
  const fromDoor = new THREE.PointLight(0xfff6ea, 0, 6, 1.6);
  fromDoor.position.set(0, 1.9, -1.9);
  root.add(hemisphere, sun, fromDoor);

  let disposed = false;
  let clock = 0;
  let travel = 0;
  let lastSpeed: number | null = null;
  let way = 1;
  let brake = 0;
  let angle = 0;
  let turning = 0;
  let thump = 0;
  let flare = 0;
  let goneFor = 0;
  let white = 0;
  const walkFrom = new Map<CharacterId, number>();
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const unit = new THREE.Vector3(1, 1, 1);
  const nothing = new THREE.Vector3(0, 0, 0);

  const putCase = (i: number, x: number, z: number, yaw: number, lean: number, shown: boolean) => {
    quaternion.setFromEuler(euler.set(lean, yaw, 0, 'YXZ'));
    cases.set(i, matrix.compose(position.set(x, 0.02, z), quaternion, shown ? unit : nothing));
  };

  // Where the one who leaves is: from his place to the door, then through it.
  const wayOut = (x0: number, z0: number, p: number): { x: number; z: number; yaw: number } => {
    // In front of the others first, then through the door.
    const path = [[x0, z0], [x0 * 0.7, FRONT], [0, FRONT - 0.1], [0, FAR - 0.3], [OUTSIDE.x, OUTSIDE.z]] as const;
    const lengths = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i]![0], b[1] - path[i]![1]));
    let left = p * lengths.reduce((sum, l) => sum + l, 0);
    let leg = 0;
    while (leg < lengths.length - 1 && left > lengths[leg]!) left -= lengths[leg++]!;
    const [a, b] = [path[leg]!, path[leg + 1]!];
    const t = lengths[leg]! > 0 ? clamp(left / lengths[leg]!) : 1;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: p >= 1 ? 0.15 : Math.atan2(b[0] - a[0], b[1] - a[1]) };
  };

  const update = (frame: MetroFrame, seconds: number, aspect: number) => {
    if (disposed) return;
    const { view, gone } = frame;
    clock += seconds;
    goneFor = gone ? goneFor + seconds : 0;

    // The train's movement: what goes by, and which way the platform lies.
    const change = lastSpeed === null || seconds <= 0 ? 0 : (view.speed - lastSpeed) / seconds;
    if (lastSpeed !== null && view.speed !== lastSpeed) way = view.speed < lastSpeed ? 1 : -1;
    lastSpeed = view.speed;
    travel += view.speed * TUNNEL_SPEED * seconds;
    tunnel.move(travel, view.speed);
    brake += (clamp(Math.abs(change) * 2) * Math.sign(change) - brake) * (1 - Math.exp(-seconds * 6));
    const push = reducedMotion ? 0 : -brake * 0.55 + Math.sin(clock * 2.3) * 0.09 * view.speed;
    turning += ((push - angle) * 18 - turning * 2.4) * Math.min(seconds, 0.05);
    angle += turning * Math.min(seconds, 0.05);
    carriage.swing(reducedMotion ? 0 : angle);

    const slide = gone ? -LEAVE_PULL * goneFor * goneFor : 0;
    train.position.x = slide;
    train.visible = slide > -24;
    const away = gone ? 0 : way * view.speed * view.speed * PLATFORM_AWAY;
    platform.group.position.x = away;
    platform.group.visible = Math.abs(away) < 22;
    platform.vault.visible = gone;
    tunnel.group.visible = !gone;
    carriage.blinds.visible = gone;
    platform.breathe(seconds);

    // Doors and their light.
    const open = gone ? 0 : view.doors;
    carriage.doors.forEach((leaf, i) => (leaf.position.x = (i === 0 ? -1 : 1) * (CARRIAGE.door / 2 + CARRIAGE.door * open)));
    const breath = 0.92 + 0.08 * Math.sin(clock * 2.1);
    (doorGlow.material as THREE.MeshBasicMaterial).opacity = open * 0.16 * breath;
    (doorSpill.material as THREE.MeshBasicMaterial).opacity = open * 0.45 * breath;
    doorGlow.visible = doorSpill.visible = open > 0.01;
    fromDoor.intensity = gone ? 0 : open * 5 * breath;

    const lit = gone ? null : view.current;
    platform.name(gone ? CHARACTER_NAMES[me] : view.current ? CHARACTER_NAMES[view.current] : null);
    lamp.userData.lit = lit;
    flare = Math.max(0, flare - seconds * 1.4);
    const tint = lit ? PLAYER_COLOURS[CHARACTER_IDS.indexOf(lit)]! : null;
    (lamp.material as THREE.MeshBasicMaterial).color.set(tint ?? 0x6b7482);
    wash.visible = tint !== null;
    if (tint) {
      for (const sheetOf of [wash, washFloor]) (sheetOf.material as THREE.MeshBasicMaterial).color.set(tint);
      (wash.material as THREE.MeshBasicMaterial).opacity = 0.42 + 0.4 * flare + 0.06 * Math.sin(clock * 2.6);
    }

    // The strip map tells only how many stops there are and how many are done.
    const total = Math.min(CHARACTER_IDS.length, view.stopsTotal);
    dots.count = rims.count = total;
    for (let i = 0; i < total; i++) {
      const x = total === 1 ? (MAP.from + MAP.to) / 2 : MAP.from + (i * (MAP.to - MAP.from)) / (total - 1);
      const coming = i === view.stopsDone;
      const pulse = coming ? 1 + 0.28 * Math.sin(clock * 4) : 1;
      dots.setMatrixAt(i, matrix.makeScale(pulse, pulse, 1).setPosition(x, MAP.y, FAR + 0.13));
      rims.setMatrixAt(i, matrix.makeScale(pulse, pulse, 1).setPosition(x, MAP.y, FAR + 0.122));
      if (i < view.stopsDone) colour.setRGB(1, 1, 1);
      else if (coming) colour.set(0xffc766);
      else colour.set(0x8b93a3);
      dots.setColorAt(i, colour);
    }
    dots.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;

    // Each stop takes a little warmth and light away.
    const k = view.stopsTotal > 0 ? clamp(view.stopsDone / view.stopsTotal) : 0;
    carriage.dim(k);
    hemisphere.intensity = gone ? 2.4 : 2 - 0.7 * k;
    hemisphere.color.set(0xfff3e2).lerp(colour.set(0xb9c8ff), gone ? 0.2 : k);
    sun.intensity = gone ? 1.1 : 1.4 - 0.7 * k;

    CHARACTER_IDS.forEach((id, i) => {
      const figure = frame.figures.find((f) => f.id === id);
      const leaving = !gone && view.current === id && (view.phase === 'walking' || view.phase === 'closing');
      const shown = gone ? id === me : leaving || (figure !== undefined && view.aboard.includes(id));
      friends.visible(id, shown);
      const friend = friends.get(id)!;
      if (!shown) {
        putCase(i, 0, 0, 0, 0, false);
        return;
      }
      let x = figure?.x ?? 0;
      let z = (i - 2.5) * TRACK;
      let yaw = figure?.yaw ?? 0;
      let moving = figure?.moving ?? false;
      let outside = false;
      if (gone) {
        x = OUTSIDE.x;
        z = OUTSIDE.z;
        // He turns a little after the train as it goes.
        yaw = -0.6 * ease(clamp((goneFor - 1) / 1.5)) * (1 - ease(clamp((goneFor - 4) / 2)));
        moving = false;
        outside = true;
      } else if (leaving) {
        if (!walkFrom.has(id)) walkFrom.set(id, x);
        const p = view.phase === 'walking' ? clamp(view.t / METRO_WALK_SECONDS) : 1;
        ({ x, z, yaw } = wayOut(walkFrom.get(id)!, z, p));
        moving = p < 1;
        outside = z < FAR;
      } else {
        walkFrom.delete(id);
        // Those by the door make way for the one who goes.
        const goes = !gone && view.phase === 'walking' ? clamp(view.t / (METRO_WALK_SECONDS * 0.4)) : !gone && view.phase === 'closing' ? 1 - clamp(view.t / 0.8) : 0;
        if (goes > 0 && Math.abs(x) < 1.1) {
          const to = (x < 0 ? -1 : 1) * (1.1 + Math.abs(x) * 0.25);
          x += (to - x) * ease(goes);
        }
      }
      friends.place(id, { x, y: 0, z, yaw, ground: 0 });
      friends.motion(id, moving ? 'walk' : 'idle');
      friends.label(id, !gone && !(leaving && outside));
      friend.root.rotation.z = reducedMotion || outside ? 0 : Math.sin(clock * 1.7 + i * 2.1) * 0.022 * view.speed - brake * 0.04;
      if (moving) putCase(i, x - Math.sin(yaw) * 0.46, z - Math.cos(yaw) * 0.46, yaw, 0.3, true);
      else putCase(i, x + (x > 4.8 && !gone ? -BESIDE.x : BESIDE.x), z + BESIDE.z, 0.25, 0, true);
    });
    cases.done();
    friends.update(seconds, clock);
    // Names of neighbours stand at two heights.
    CHARACTER_IDS.forEach((id, i) => {
      const name = friends.group.getObjectByName(`name-${id}`);
      if (name) name.position.y += (i % 2) * 0.24;
    });

    // The camera: 12 m wide on the carriage, looking down a little by moving the lens and never turning.
    const close = gone ? ease(clamp(goneFor / 6)) : 0;
    const wide = 12 - 5 * close;
    const tall = Math.max(5.5 - 2.4 * close, wide / aspect);
    const distance = tall / 2 / TAN;
    const lift = 1.2 - 0.6 * close;
    thump *= Math.exp(-5 * seconds);
    const jolt = reducedMotion ? 0 : thump * 0.07 + view.speed * 0.006 * (gone ? 0 : 1);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = -lift / (tall / 2);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.set(Math.sin(clock * 29) * jolt * 0.4, 1.36 + 0.02 * close + lift + Math.sin(clock * 41) * jolt, distance);
    camera.updateMatrixWorld(true);

    white = gone ? clamp((goneFor - WHITE_AT) / (reducedMotion ? WHITE_SECONDS_REDUCED : WHITE_SECONDS)) : 0;
  };

  return {
    root,
    camera,
    get white() {
      return white;
    },
    update,
    react(effects) {
      if (disposed) return;
      for (const effect of effects) {
        if (effect.kind === 'cut') thump = 1;
        else if (effect.kind === 'arrive') flare = 1;
      }
    },
    emote: (id, emote) => friends.emote(id, emote, clock),
    dispose() {
      disposed = true;
      friends.dispose();
      cases.dispose();
      tunnel.dispose();
      platform.dispose();
      carriage.dispose();
      dots.dispose();
      rims.dispose();
      disposeTree(train);
      glow.dispose();
      spill.dispose();
      root.clear();
    },
  };
}

