import { defaultAppearance } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator } from '../humanAnimator';
import type { ClipName } from '../humanMotion';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from '../humanRig';
import type { Pour } from '../terminal/terminalModels';
import { at } from '../terminal/terminalShapes';
import { floorAt } from './shared';

// The other travellers, waiting in the rooms behind: posed once and poured into the set, so they cost no draw call.

interface Traveller {
  x: number;
  z: number;
  yaw: number;
  clip: ClipName;
  look: Partial<HumanLook>;
}

const TRAVELLERS: readonly Traveller[] = [
  { x: 11, z: -4.7, yaw: 0.2, clip: 'sit', look: { top: '#d9a23c', trousers: '#3a4a5e', outfit: 'sweatshirt', skin: '#c58f63' } },
  { x: 28.9, z: -4.5, yaw: -0.2, clip: 'sit', look: { top: '#2a7d7a', trousers: '#4a3a30', skin: '#e0b08a', hair: { style: 'short', colour: '#6a4a2a' } } },
  { x: 62.6, z: -5, yaw: 2.6, clip: 'idle', look: { top: '#b5607c', trousers: '#2b2f3a', outfit: 'sweatshirt', skin: '#b57b50' } },
  { x: 104.4, z: -5, yaw: 2.9, clip: 'idle', look: { top: '#5a7aa0', trousers: '#3a3f46', hat: 'cap' } },
  { x: 134.6, z: -3.7, yaw: 2.4, clip: 'idle', look: { top: '#e8752a', trousers: '#2a3440', hat: 'cap', skin: '#8a5a3a' } },
  { x: 187.4, z: -4.6, yaw: 0, clip: 'sit', look: { top: '#a8432f', trousers: '#2b2f3a', skin: '#d8a27a' } },
  { x: 219.2, z: -4.6, yaw: 0, clip: 'sit', look: { top: '#4f7a3a', trousers: '#3b3630', outfit: 'sweatshirt' } },
  { x: 241.4, z: -4.6, yaw: 0.1, clip: 'sit', look: { top: '#6b3a6e', trousers: '#22262a', skin: '#e0b08a' } },
];

// The figure as it stands now, as plain geometry; the caller disposes it.
export function bake(human: Human): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  human.root.updateMatrixWorld(true);
  human.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const source = mesh.geometry;
    const count = source.getAttribute('position').count;
    const position = new Float32Array(count * 3);
    const point = new THREE.Vector3();
    for (let v = 0; v < count; v++) mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld).toArray(position, v * 3);
    const posed = new THREE.BufferGeometry();
    posed.setAttribute('position', new THREE.BufferAttribute(position, 3));
    const colour = source.getAttribute('color');
    if (colour) posed.setAttribute('color', colour);
    if (source.index) posed.setIndex(source.index);
    posed.computeVertexNormals();
    out.push(posed);
  });
  return out;
}

export function pourCrowd(p: Pour): void {
  for (const [i, t] of TRAVELLERS.entries()) {
    const human = createHuman({ ...lookFor(defaultAppearance('sounile')), outfit: 'suit', facial: 'none', glasses: 'none', face: i % 6, ...t.look }, { whole: true });
    if (!human) return;
    createAnimator(human).update({ base: t.clip }, 0.7 * i);
    for (const posed of bake(human)) {
      p.batch.add('shell', 'hall', p.s.plain, posed, { matrix: at(t.x, floorAt(t.x) + (t.clip === 'sit' ? 0.04 : 0), t.z, t.yaw), colour: 0xffffff });
      posed.dispose();
    }
    disposeHuman(human);
  }
}
