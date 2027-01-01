import { defaultAppearance } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createAnimator } from '../humanAnimator';
import { createHuman, disposeHuman, lookFor, type HumanLook } from '../humanRig';
import { aimBone } from '../palaisFigures';
import { bake } from './laneCrowd';
import { PLANE_HEIGHT } from './shared';

// The plane's passengers on a late run: they stare from their seats and clap, slowly.

export const CLAP_PERIOD = 1.1;
// s of each stroke for which the hands are together.
const MEET = 0.26;
// The second half of them is a touch behind the first: nobody keeps time exactly.
const BEHIND = 0.07;

export const clapStroke = (now: number): number => Math.floor(now / CLAP_PERIOD);
const together = (now: number, group: number): boolean => (((now - group * BEHIND) % CLAP_PERIOD) + CLAP_PERIOD) % CLAP_PERIOD < MEET;

interface Passenger {
  x: number;
  z: number;
  // Toward the door they came in by.
  yaw: number;
  look: Partial<HumanLook>;
}

const PASSENGERS: readonly (readonly Passenger[])[] = [
  [
    { x: 296.2, z: -3.1, yaw: -0.45, look: { top: '#2a4d7d', trousers: '#2b2f3a', skin: '#e0b08a', hair: { style: 'short', colour: '#9a9a9a' } } },
    { x: 298.4, z: -3.1, yaw: -0.6, look: { top: '#b5607c', trousers: '#3a3f46', outfit: 'sweatshirt', skin: '#b57b50' } },
    { x: 300.6, z: -3.1, yaw: -0.7, look: { top: '#4f7a3a', trousers: '#22262a', skin: '#c58f63' } },
  ],
  [
    { x: 297.3, z: -3.1, yaw: -0.5, look: { top: '#d9a23c', trousers: '#3a4a5e', outfit: 'sweatshirt', skin: '#8a5a3a' } },
    { x: 299.5, z: -3.1, yaw: -0.65, look: { top: '#a8432f', trousers: '#2b2f3a', skin: '#d8a27a', hat: 'cap' } },
    { x: 301.7, z: -3.1, yaw: -0.75, look: { top: '#6b3a6e', trousers: '#3b3630', skin: '#e0b08a' } },
  ],
];

// Where the left upper arm and forearm point; the right arm mirrors them.
const ARMS = { meet: [[0.4, -0.72, 0.6], [-0.66, 0.34, 0.68]], part: [[0.45, -0.72, 0.52], [-0.12, 0.34, 0.92]] } as const;

function posed(p: Passenger, i: number, arms: (typeof ARMS)[keyof typeof ARMS]): THREE.BufferGeometry[] {
  const human = createHuman({ ...lookFor(defaultAppearance('sounile')), outfit: 'suit', facial: 'none', glasses: 'none', face: i % 6, ...p.look }, { whole: true });
  if (!human) return [];
  createAnimator(human).update({ base: 'sit' }, 0.3 * i);
  human.root.updateMatrixWorld(true);
  const { bones } = human;
  for (const [side, mirror] of [['Left', 1], ['Right', -1]] as const) {
    const way = ([x, y, z]: readonly [number, number, number]) => new THREE.Vector3(x * mirror, y, z);
    aimBone(bones[`upperArm${side}`], bones[`lowerArm${side}`], way(arms[0]), 1);
    aimBone(bones[`lowerArm${side}`], bones[`hand${side}`], way(arms[1]), 1);
  }
  const place = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, PLANE_HEIGHT + 0.04, p.z);
  const parts = bake(human).map((part) => {
    part.applyMatrix4(place);
    // Merged into one, so all carry the same things.
    if (!part.getAttribute('color')) part.setAttribute('color', new THREE.BufferAttribute(new Float32Array(part.getAttribute('position').count * 3).fill(1), 3));
    if (!part.index) part.setIndex([...Array(part.getAttribute('position').count).keys()]);
    return part;
  });
  disposeHuman(human);
  return parts;
}

export interface LatePassengers {
  group: THREE.Group;
  // Seconds on the clapping's clock, or undefined while there is nobody to clap for.
  update(now: number | undefined): void;
  dispose(): void;
}

export function createLatePassengers(): LatePassengers {
  const group = new THREE.Group();
  group.name = 'late-passengers';
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  let meshes: { mesh: THREE.Mesh; group: number; meet: boolean }[] | null = null;

  // Made the first time they are wanted: most runs never see them.
  const make = () =>
    PASSENGERS.flatMap((half, g) =>
      (['meet', 'part'] as const).flatMap((name) => {
        const parts = half.flatMap((p, i) => posed(p, g * 3 + i, ARMS[name]));
        const geometry = parts.length > 0 ? mergeGeometries(parts) : null;
        for (const part of parts) part.dispose();
        if (!geometry) return [];
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = `passengers-${g}-${name}`;
        group.add(mesh);
        return [{ mesh, group: g, meet: name === 'meet' }];
      }),
    );

  return {
    group,
    update(now) {
      if (now !== undefined) meshes ??= make();
      for (const entry of meshes ?? []) entry.mesh.visible = now !== undefined && together(now, entry.group) === entry.meet;
    },
    dispose() {
      for (const { mesh } of meshes ?? []) mesh.geometry.dispose();
      material.dispose();
      group.clear();
    },
  };
}
