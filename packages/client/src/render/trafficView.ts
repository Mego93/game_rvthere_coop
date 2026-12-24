import type { TrafficSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from './humanAnimator';
import { createHuman, disposeHuman, type Human, type HumanLook } from './humanRig';
import { createHalos } from './quarterHalos';
import { batchOf, type Batch } from './quarterInstances';
import { SOUK_PEOPLE_LOOKS } from './soukPeople';

// The quarter's traffic: tinted cars, mopeds with their riders and horse carriages with their drivers.

export const CAR_MODELS = ['car-compact', 'car-sedan', 'car-hatch', 'car-suv', 'car-wagon', 'car-minivan'] as const;
export const PAINTS = [0xd8c28a, 0xe9e6de, 0x9aa3ac, 0x7a1f24, 0x1f3a66, 0x2b2b30, 0xc9a86a, 0x2f6a58, 0xb8b4ac, 0x8a4a2a];
export const TRAFFIC_CAPACITY = { cars: 16, scooters: 10, carriages: 6, riders: { full: 10, lite: 4 } } as const;
// The driver's seat of the carriage and the moped's saddle, in each model's own frame (-Z forward).
export const CARRIAGE_SEAT = { x: 0, y: 1.25, z: 0.55 };
export const SADDLE = { x: 0, y: 0.28, z: 0.2 };
const LIGHT_RANGE = 120;

// The same vehicle gets the same model and paint on every screen.
export function pickFor(id: string, n: number): number {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % n);
}

export interface TrafficView {
  update(traffic: TrafficSnapshot[], now: number): void;
  dispose(): void;
}

interface Rider {
  root: THREE.Group;
  human: Human;
  animator: Animator;
}

export function createTrafficView(scene: THREE.Scene, opts: { lite: boolean }): TrafficView {
  const group = new THREE.Group();
  group.name = 'quarter-traffic';
  scene.add(group);
  const batches = new Map<string, Batch | null>();
  const batch = (key: string, capacity: number, tinted = false): Batch | null => {
    if (!batches.has(key)) {
      const made = batchOf(key, capacity, () => {}, tinted);
      // Files may still be on their way, so ask again next time.
      if (!made) return null;
      batches.set(key, made);
      group.add(...made.meshes);
    }
    return batches.get(key)!;
  };
  const halos = createHalos(160);
  group.add(halos.points);
  const riders: Rider[] = [];
  const limit = TRAFFIC_CAPACITY.riders[opts.lite ? 'lite' : 'full'];
  const rider = (i: number): Rider | null => {
    if (riders[i]) return riders[i]!;
    if (i >= limit) return null;
    const look: HumanLook = { ...SOUK_PEOPLE_LOOKS[(i * 3 + 1) % SOUK_PEOPLE_LOOKS.length]!, face: i % 6 };
    const human = createHuman(look, { whole: true });
    if (!human) return null;
    human.root.rotation.y = Math.PI;
    const root = new THREE.Group();
    root.name = 'traffic-rider';
    root.add(human.root);
    group.add(root);
    return (riders[i] = { root, human, animator: createAnimator(human) });
  };
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const at = new THREE.Vector3();
  const tint = new THREE.Color();
  let last: number | null = null;

  return {
    update(traffic, now) {
      const seconds = last === null ? 0 : Math.min(0.1, Math.max(0, now - last));
      last = now;
      for (const b of batches.values()) b?.clear();
      let seated = 0;
      let lights = 0;
      for (const v of traffic) {
        quaternion.setFromAxisAngle(up, v.yaw);
        matrix.compose(at.set(v.x, v.y, v.z), quaternion, one);
        const [fx, fz] = [-Math.sin(v.yaw), -Math.cos(v.yaw)];
        const light = (along: number, aside: number, y: number, size: number, colour: number) => {
          if (lights < LIGHT_RANGE) halos.set(lights++, { x: v.x + fx * along - fz * aside, y: v.y + y, z: v.z + fz * along + fx * aside, size, colour });
        };
        let seat: { x: number; y: number; z: number } | null = null;
        if (v.kind === 'car') {
          const model = CAR_MODELS[pickFor(v.id, CAR_MODELS.length)]!;
          batch(`quarter.${model}`, TRAFFIC_CAPACITY.cars, true)?.add(matrix, tint.set(PAINTS[pickFor(`${v.id}p`, PAINTS.length)]!));
          const half = model === 'car-compact' ? 1.85 : 2.25;
          // Hooting flashes the headlamps.
          const front = v.honk && Math.floor(now * 8) % 2 ? 2.2 : 1.1;
          for (const side of [-0.6, 0.6]) {
            light(half, side, 0.68, front, 0xfff0c8);
            light(-half, side, 0.75, 0.75, 0xff2418);
          }
        } else if (v.kind === 'scooter') {
          batch('decor.moped', TRAFFIC_CAPACITY.scooters)?.add(matrix);
          light(0.9, 0, 0.9, 0.9, 0xfff0c8);
          light(-0.9, 0, 0.7, 0.45, 0xff2418);
          seat = SADDLE;
        } else {
          batch('quarter.carriage', TRAFFIC_CAPACITY.carriages)?.add(matrix);
          for (const side of [-0.85, 0.85]) light(-0.2, side, 1.5, 1, 0xffb040);
          seat = CARRIAGE_SEAT;
        }
        if (!seat) continue;
        const sitter = rider(seated);
        if (!sitter) continue;
        seated++;
        sitter.root.visible = true;
        sitter.root.position.set(v.x - fx * seat.z - fz * seat.x, v.y + seat.y, v.z - fz * seat.z + fx * seat.x);
        sitter.root.rotation.y = v.yaw;
        sitter.animator.update({ base: 'sit', once: false, rate: 1 }, seconds);
      }
      for (let i = seated; i < riders.length; i++) riders[i]!.root.visible = false;
      halos.count(lights);
      for (const b of batches.values()) b?.commit();
    },
    dispose() {
      for (const r of riders) disposeHuman(r.human);
      for (const b of batches.values()) b?.dispose();
      halos.dispose();
      scene.remove(group);
    },
  };
}
