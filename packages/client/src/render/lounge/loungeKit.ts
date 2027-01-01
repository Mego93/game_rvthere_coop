import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Surface } from '../terminal/terminalBatch';
import type { Pour } from '../terminal/terminalModels';
import { at, type Brush } from '../terminal/terminalShapes';
import { LoungeBatch } from './loungeBatch';

export function pour(pen: Brush, surface: Surface, geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, colour?: number, gain?: number): void {
  pen.batch.add(pen.group, pen.zone, surface, geometry, { matrix, colour, gain });
  geometry.dispose();
}

// A box with round edges, by its middle.
export function soft(pen: Brush, surface: Surface, x: number, y: number, z: number, w: number, h: number, d: number, colour?: number, options: { radius?: number; yaw?: number; gain?: number; smooth?: number } = {}): void {
  const radius = Math.min(options.radius ?? 0.06, w / 2.01, h / 2.01, d / 2.01);
  pour(pen, surface, new RoundedBoxGeometry(w, h, d, options.smooth ?? 1, radius), at(x, y, z, options.yaw), colour, options.gain);
}

// A solid turned about the upright axis, from its outline as [radius, height] pairs.
export function turned(pen: Brush, surface: Surface, x: number, y: number, z: number, outline: readonly (readonly [number, number])[], colour?: number, segments = 14): void {
  pour(pen, surface, new THREE.LatheGeometry(outline.map(([r, h]) => new THREE.Vector2(r, h)), segments), at(x, y, z), colour);
}

// A bar between two points.
export function rod(pen: Brush, surface: Surface, from: readonly [number, number, number], to: readonly [number, number, number], radius: number, colour?: number, segments = 6): void {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const way = b.clone().sub(a);
  const matrix = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, 1, 1));
  pour(pen, surface, new THREE.CylinderGeometry(radius, radius, way.length(), segments), matrix, colour);
}

// A sheet over a grid of points: `point(u, v)` for u and v from 0 to 1. `shade` colours a corner.
export function sheet(pen: Brush, surface: Surface, across: number, up: number, point: (u: number, v: number) => readonly [number, number, number], shade?: (u: number, v: number) => number, gain?: number): void {
  const positions: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const colour = new THREE.Color();
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      positions.push(...point(i / across, j / up));
      uvs.push(i / across, j / up);
      colour.setHex(shade ? shade(i / across, j / up) : 0xffffff, THREE.SRGBColorSpace);
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  const row = across + 1;
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) index.push(j * row + i, j * row + i + 1, (j + 1) * row + i, j * row + i + 1, (j + 1) * row + i + 1, (j + 1) * row + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  pour(pen, surface, geometry, new THREE.Matrix4(), 0xffffff, gain);
}

// A flat outline given a thickness.
export function cutOut(pen: Brush, surface: Surface, outline: THREE.Shape, depth: number, matrix: THREE.Matrix4, colour: number, gain?: number): void {
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 10 });
  geometry.translate(0, 0, -depth / 2);
  pour(pen, surface, geometry, matrix, colour, gain);
}

// A thing of its own that can be moved or hidden: poured round its own origin, lit as if it stood at `lit`.
export function piece(p: Pour, name: string, lit: THREE.Vector3, build: (pen: Brush, pour: Pour) => void): THREE.Group {
  const batch = new LoungeBatch();
  const own: Pour = { ...p, batch };
  build({ batch, group: 'shell', zone: 'hall' }, own);
  const group = new THREE.Group();
  group.name = name;
  for (const set of batch.build({ shadows: false }).values()) {
    for (const child of [...set.children] as THREE.Mesh[]) {
      child.geometry.translate(-lit.x, -lit.y, -lit.z);
      child.geometry.computeBoundingSphere();
      child.name = `${name}-${child.name}`;
      child.matrixAutoUpdate = true;
      group.add(child);
    }
  }
  group.position.copy(lit);
  return group;
}

export function freeMeshes(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    materials.add(mesh.material as THREE.Material);
  });
  for (const material of materials) material.dispose();
}
