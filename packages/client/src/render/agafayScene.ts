import type { BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARCH, archPoses, type ArchPose } from './agafayLayout';
import { shadowed } from './models';
import { textSignTexture } from './signTexture';

export interface AgafayScene {
  group: THREE.Group;
  dispose(): void;
}

const STEEL = 0xf1e7d2;
const RED = 0xb8322a;
// m, the radius of the gantry's chords and braces.
const CHORD = 0.05;
const BRACE = 0.025;

function tube(from: THREE.Vector3, to: THREE.Vector3, radius: number, colour: number): THREE.BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), 6, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  const rgb = new THREE.Color(colour).toArray();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geometry.getAttribute('position').count }, () => rgb).flat(), 3));
  return geometry;
}

// A square lattice from `from` to `to`, `across` wide: four chords, rungs and diagonals, banded sand and red.
function lattice(from: THREE.Vector3, to: THREE.Vector3, across: number): THREE.BufferGeometry[] {
  const axis = to.clone().sub(from);
  const u = new THREE.Vector3(0, 0, 1);
  const v = axis.clone().cross(u).normalize();
  const half = across / 2 - CHORD;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => v.clone().multiplyScalar(i! * half).addScaledVector(u, j! * half));
  const bays = Math.max(1, Math.round(axis.length() / 0.9));
  const at = (bay: number, corner: number) => from.clone().addScaledVector(axis, bay / bays).add(corners[corner % 4]!);
  const parts: THREE.BufferGeometry[] = [];
  for (let bay = 0; bay < bays; bay++) {
    const colour = bay % 2 === 0 ? STEEL : RED;
    for (let c = 0; c < 4; c++) {
      parts.push(tube(at(bay, c), at(bay + 1, c), CHORD, colour), tube(at(bay, c), at(bay, c + 1), BRACE, colour), tube(at(bay, c), at(bay + 1, c + 1), BRACE, colour));
    }
  }
  for (let c = 0; c < 4; c++) parts.push(tube(at(bays, c), at(bays, c + 1), BRACE, RED));
  return parts;
}

function archMesh(pose: ArchPose, text: string): THREE.Group {
  const arch = new THREE.Group();
  const half = ARCH.span / 2;
  const beamY = ARCH.height - ARCH.beam / 2;
  // The ground may slope across the road: the pillars go well below it.
  const parts = [-half, half].flatMap((x) => lattice(new THREE.Vector3(x, -2, 0), new THREE.Vector3(x, ARCH.height, 0), ARCH.pillar));
  for (const y of [ARCH.height - CHORD, ARCH.height - ARCH.beam]) parts.push(tube(new THREE.Vector3(-half, y, 0), new THREE.Vector3(half, y, 0), CHORD * 1.6, RED));
  const frame = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }));
  frame.name = 'frame';
  for (const part of parts) part.dispose();
  arch.add(frame);
  // The banner on both faces, so it reads from either side.
  const texture = textSignTexture(text, { width: 1024, height: 160, background: '#b8322a', foreground: '#ffffff', border: '#f1e7d2' });
  if (texture) {
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    for (const side of [1, -1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(ARCH.span - 1.2, ARCH.beam - 0.3), material);
      sign.position.set(0, beamY, side * (CHORD * 1.6 + 0.02));
      if (side < 0) sign.rotation.y = Math.PI;
      arch.add(sign);
    }
  }
  arch.position.set(pose.x, pose.y, pose.z);
  arch.rotation.y = pose.yaw;
  return shadowed(arch);
}

// Agafay's dressing: an arch over the road at the start and another at the finish, built in code. The tents and camels beside the road are decor (decorScatter); the shared course owns every collision.
export function createAgafayScene(course: BuiltCourse): AgafayScene {
  const group = new THREE.Group();
  const { start, finish } = archPoses(course);
  group.add(archMesh(start, 'START'), archMesh(finish, 'FINISH'));
  return { group, dispose() {} };
}
