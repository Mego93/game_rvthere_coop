import { QUARTER_BAY, QUARTER_KERB, QUARTER_PAVEMENTS, QUARTER_ROADS, QUARTER_SOLIDS, quarterHeight, quarterInside, type AttendantSignal } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from './humanAnimator';
import { HUMAN_SCALE, STRIDE_SPEEDS } from './humanMotion';
import { hasModel, instantiate } from './models';
import { createFigureClock, createHuman, disposeHuman, type Human, type HumanLook } from './humanRig';
import { SOUK_PEOPLE_LOOKS } from './soukPeople';

// Walkers on the pavements, who step out of the way, and the parking attendant in a yellow vest.

export const STROLLERS = { full: { count: 16, range: 55 }, lite: { count: 7, range: 36 } } as const;
// Fewer go out in the rain, and each holds an umbrella.
const IN_THE_RAIN = { full: { count: 9, range: 40 }, lite: { count: 3, range: 30 } } as const;
// Where the attendant stands: behind the parked car's place, on the pavement.
export const ATTENDANT = { x: QUARTER_BAY.x + 5.6, z: -38.5 };
const STEP_ASIDE = 2.6;
const WALK = 1.15;

export interface Beat {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  // Toward the buildings, which is where a walker steps.
  ox: number;
  oz: number;
}

const paved = (x: number, z: number): boolean => QUARTER_PAVEMENTS.some((r) => quarterInside(r, x, z));

const inTheWay = (x: number, z: number): boolean => QUARTER_SOLIDS.some((s) => Math.abs(x - s.x) < s.w / 2 + 0.25 && Math.abs(z - s.z) < s.d / 2 + 0.25);

// The stretches of pavement along the roads that are wholly paved and free of posts.
export function beats(): Beat[] {
  const out: Beat[] = [];
  for (const e of QUARTER_ROADS.edges) {
    if (e.closed) continue;
    const [ax, az] = QUARTER_ROADS.nodes[e.from]!;
    const [bx, bz] = QUARTER_ROADS.nodes[e.to]!;
    const length = Math.hypot(bx - ax, bz - az);
    const [tx, tz] = [(bx - ax) / length, (bz - az) / length];
    for (const side of [-1, 1]) {
      const [ox, oz] = [-tz * side, tx * side];
      // Whichever line along this side has the most of it to walk.
      let best: Beat[] = [];
      let covered = 0;
      for (const inset of [0.7, 1.3, 1.9, 2.5, 3.1]) {
        const off = e.width / 2 + inset;
        const found: Beat[] = [];
        let total = 0;
        let from: number | null = null;
        for (let s = 0; s <= length + 0.5; s += 0.5) {
          const [x, z] = [ax + tx * s + ox * off, az + tz * s + oz * off];
          if (s <= length && paved(x, z) && !inTheWay(x, z)) from ??= s;
          else if (from !== null) {
            const to = s - 0.5;
            if (to - from >= 10) {
              found.push({ ax: ax + tx * from + ox * off, az: az + tz * from + oz * off, bx: ax + tx * to + ox * off, bz: az + tz * to + oz * off, ox, oz });
              total += to - from;
            }
            from = null;
          }
        }
        if (total > covered) [best, covered] = [found, total];
      }
      out.push(...best);
    }
  }
  return out;
}

export const person = (look: Partial<HumanLook> & Pick<HumanLook, 'outfit' | 'top'>): HumanLook => ({ ...SOUK_PEOPLE_LOOKS[0]!, robe: undefined, hat: 'none', ...look });
const WALKERS: readonly HumanLook[] = [
  ...SOUK_PEOPLE_LOOKS.slice(0, 8),
  person({ outfit: 'suit', top: '#1d2233', under: '#f2efe8', trousers: '#1d2233', facial: 'none' }),
  person({ outfit: 'jacket', top: '#e8dcc2', trousers: '#e8dcc2', hat: 'fez' }),
  person({ outfit: 'tee', top: '#d9207f', trousers: '#1f1f28', hair: { style: 'long', colour: '#1d1512' }, facial: 'none', robe: '#1f6f8a' }),
  person({ outfit: 'sweater', top: '#f0c030', trousers: '#2b2f3a', hair: { style: 'long', colour: '#2a1c12' }, facial: 'none' }),
];
const VEST: HumanLook = person({ outfit: 'halfzip', top: '#ffe11a', under: '#ffe11a', trim: '#f2f4f6', trousers: '#2b2f3a', hat: 'cap', facial: 'moustache' });

export interface Figure {
  root: THREE.Group;
  human: Human | null;
  animator: Animator | null;
  clock: (seconds: number, distance: number) => number | null;
}

export function figure(look: HumanLook): Figure {
  const root = new THREE.Group();
  const human = createHuman(look, { whole: true });
  if (human) {
    // The file's front is +Z; people face -Z.
    human.root.rotation.y = Math.PI;
    root.add(human.root);
  }
  return { root, human, animator: human ? createAnimator(human) : null, clock: createFigureClock() };
}

export const drop = (f: Figure) => {
  f.root.removeFromParent();
  if (f.human) disposeHuman(f.human);
};

// Which way each arm points for a wave, in the world: the car faces west with the kerb to its right, to the north.
export const ARMS: Record<AttendantSignal, { right: [number, number, number]; left: [number, number, number]; beat: [number, number, number] }> = {
  left: { right: [0, 0.15, 1], left: [0, 0.15, 1], beat: [0, 0.35, 0] },
  right: { right: [0, 0.15, -1], left: [0, 0.15, -1], beat: [0, 0.35, 0] },
  back: { right: [-0.7, 0.3, 0.5], left: [-0.7, 0.3, -0.5], beat: [0.9, 0.6, 0] },
  forward: { right: [-1, -0.1, 0.25], left: [-1, -0.1, -0.25], beat: [0.45, 0.5, 0] },
  stop: { right: [-0.15, 1, -0.45], left: [-0.15, 1, 0.45], beat: [0, 0, 0] },
};

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const turn = new THREE.Quaternion();
const parent = new THREE.Quaternion();

// Swings a bone so that its child lies in the given direction of the world.
export function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3): void {
  bone.updateWorldMatrix(true, true);
  from.setFromMatrixPosition(child.matrixWorld).sub(to.setFromMatrixPosition(bone.matrixWorld)).normalize();
  turn.setFromUnitVectors(from, direction);
  bone.parent!.getWorldQuaternion(parent);
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}

export function wave(human: Human, signal: AttendantSignal, seconds: number): void {
  const pose = ARMS[signal];
  const swing = 0.5 + 0.5 * Math.sin(seconds * 6);
  for (const [upper, lower, hand, way] of [
    [human.bones.upperArmRight, human.bones.lowerArmRight, human.bones.handRight, pose.right],
    [human.bones.upperArmLeft, human.bones.lowerArmLeft, human.bones.handLeft, pose.left],
  ] as const) {
    const direction = new THREE.Vector3(...way).normalize();
    aim(upper, lower, direction);
    aim(lower, hand, direction.clone().add(new THREE.Vector3(...pose.beat).multiplyScalar(swing)).normalize());
  }
}

// The players' car: where it is and how fast it goes, in m/s.
export interface PlayerCar {
  x: number;
  z: number;
  speed: number;
}

// Whether a walker at (x, z) should be out of the way: of the eye close by, and of the car from further off the faster it comes.
export function givesWay(x: number, z: number, eye: { x: number; z: number }, car: PlayerCar | null): boolean {
  return Math.hypot(eye.x - x, eye.z - z) < STEP_ASIDE || (car !== null && Math.hypot(car.x - x, car.z - z) < STEP_ASIDE + 1.4 + Math.abs(car.speed) * 0.6);
}

export interface Strollers {
  group: THREE.Group;
  update(args: { camera: THREE.Camera; now: number; parked: boolean; signal: AttendantSignal | null; car?: PlayerCar | null }): void;
  dispose(): void;
}

// The canopy's foot, where a hand holds it, in a figure's frame (front -Z).
const UMBRELLA_HELD = { x: 0.16, y: 1.2, z: -0.18 };
const UMBRELLA_TINTS = [0x1f3a66, 0x8a1f2a, 0x20604a, 0x2b2b30, 0xd8c28a, 0x5a3a78];

export function holdUmbrella(root: THREE.Object3D, i: number): void {
  const umbrella = hasModel('wed.umbrella') ? instantiate('wed.umbrella') : null;
  if (!umbrella) return;
  umbrella.name = 'umbrella';
  umbrella.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    let tinted = tints.get(i % UMBRELLA_TINTS.length);
    if (!tinted) {
      tinted = (mesh.material as THREE.MeshStandardMaterial).clone();
      tinted.color.setHex(UMBRELLA_TINTS[i % UMBRELLA_TINTS.length]!);
      tinted.userData = { shared: true };
      tints.set(i % UMBRELLA_TINTS.length, tinted);
    }
    mesh.material = tinted;
  });
  umbrella.position.set(UMBRELLA_HELD.x, UMBRELLA_HELD.y, UMBRELLA_HELD.z);
  root.add(umbrella);
}
// One material a colour, for every umbrella of every scene.
const tints = new Map<number, THREE.MeshStandardMaterial>();

export function createStrollers(opts: { lite: boolean; jam?: boolean }): Strollers {
  const budget = (opts.jam ? IN_THE_RAIN : STROLLERS)[opts.lite ? 'lite' : 'full'];
  const group = new THREE.Group();
  group.name = 'quarter-people';
  const routes = beats();
  // Each walker has a place on a beat and goes to and fro along it.
  const walkers = routes.flatMap((beat, i) => {
    const length = Math.hypot(beat.bx - beat.ax, beat.bz - beat.az);
    return Array.from({ length: Math.max(1, Math.floor(length / 45)) }, (_, k) => ({ beat, length, offset: (i * 17.3 + k * 41.9) % (length * 2), pace: WALK * (0.8 + ((i + k) % 5) * 0.1), look: (i * 5 + k * 3) % WALKERS.length, aside: 0 }));
  });
  const pool: (Figure & { walker: number })[] = [];
  let attendant: Figure | null = null;
  let last: number | null = null;

  return {
    group,
    update({ camera, now, parked, signal, car = null }) {
      const seconds = last === null ? 0 : Math.min(0.1, Math.max(0, now - last));
      last = now;
      const eye = camera.position;
      const placed = walkers.map((w, i) => {
        const lap = (w.offset + now * w.pace) % (w.length * 2);
        const s = lap < w.length ? lap : w.length * 2 - lap;
        const t = s / w.length;
        const x = w.beat.ax + (w.beat.bx - w.beat.ax) * t;
        const z = w.beat.az + (w.beat.bz - w.beat.az) * t;
        return { i, w, x, z, back: lap >= w.length, far: Math.hypot(x - eye.x, z - eye.z) };
      }).filter((p) => p.far < budget.range).sort((a, b) => a.far - b.far).slice(0, budget.count);
      const shown = new Set(placed.map((p) => p.i));
      for (const entry of pool) if (!shown.has(entry.walker)) entry.root.visible = false;
      for (const p of placed) {
        let entry = pool.find((e) => e.walker === p.i);
        if (!entry) {
          const look = WALKERS[p.w.look]!;
          const free = pool.length >= budget.count * 2 ? pool.findIndex((e) => !shown.has(e.walker)) : -1;
          if (free >= 0) drop(pool.splice(free, 1)[0]!);
          entry = { ...figure({ ...look, face: p.i % 6 }), walker: p.i };
          if (opts.jam) holdUmbrella(entry.root, p.i);
          pool.push(entry);
          group.add(entry.root);
        }
        entry.root.visible = true;
        const near = givesWay(p.x, p.z, eye, car);
        p.w.aside += ((near ? 1.1 : 0) - p.w.aside) * Math.min(1, seconds * 5);
        const x = p.x + p.w.beat.ox * p.w.aside;
        const z = p.z + p.w.beat.oz * p.w.aside;
        entry.root.position.set(x, quarterHeight(z) + QUARTER_KERB, z);
        const dir = p.back ? -1 : 1;
        entry.root.rotation.y = Math.atan2(-(p.w.beat.bx - p.w.beat.ax) * dir, -(p.w.beat.bz - p.w.beat.az) * dir);
        const passed = entry.clock(seconds, p.far);
        if (passed !== null) entry.animator?.update({ base: 'walk', once: false, rate: p.w.pace / (STRIDE_SPEEDS.walk * HUMAN_SCALE) }, passed);
      }

      // On Wednesday the attendant waits by the riad, which the jam scene draws.
      if (opts.jam) return;
      const here = Math.hypot(ATTENDANT.x - eye.x, ATTENDANT.z - eye.z);
      if (!attendant && here < 90) {
        attendant = figure(VEST);
        attendant.root.name = 'attendant';
        group.add(attendant.root);
      }
      if (!attendant) return;
      attendant.root.visible = here < 90;
      attendant.root.position.set(ATTENDANT.x, quarterHeight(ATTENDANT.z) + QUARTER_KERB, ATTENDANT.z);
      // Toward the car and the road it comes by.
      attendant.root.rotation.y = Math.atan2(1, -0.55);
      attendant.animator?.update({ base: 'idle', once: false, rate: parked ? 1.6 : 1 }, seconds);
      if (!attendant.human) return;
      if (signal && !parked) wave(attendant.human, signal, now);
      // Both arms up and waving once the car is in.
      else if (parked) wave(attendant.human, 'stop', now * 2);
    },
    dispose() {
      for (const entry of pool) drop(entry);
      pool.length = 0;
      if (attendant) drop(attendant);
      attendant = null;
      group.removeFromParent();
    },
  };
}
