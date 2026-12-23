import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Code-built scenery: coloured primitives gathered into one mesh per material, so a whole range costs a handful of draws.
export interface Kit {
  box(w: number, h: number, d: number, x: number, y: number, z: number, colour: number, yaw?: number): void;
  cylinder(top: number, bottom: number, height: number, x: number, y: number, z: number, colour: number, sides?: number): void;
  // A rod from one point to another.
  rod(from: readonly [number, number, number], to: readonly [number, number, number], radius: number, colour: number, sides?: number): void;
  // A lumpy ball of leaves or a heap.
  blob(rx: number, ry: number, rz: number, x: number, y: number, z: number, colour: number): void;
  add(geometry: THREE.BufferGeometry, colour: number): void;
  empty(): boolean;
  // Null when nothing was added; the kit is empty afterwards.
  build(): THREE.BufferGeometry | null;
}

// The same noise every time, so two visits look alike.
export const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const colour = new THREE.Color();
const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

export function createKit(shade = 0.06): Kit {
  let parts: THREE.BufferGeometry[] = [];
  const add = (source: THREE.BufferGeometry, hex: number) => {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.deleteAttribute('uv');
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    // Each piece a slightly different tone, so no surface of many pieces reads as one flat slab.
    colour.setHex(hex).multiplyScalar(1 + (noise(parts.length) - 0.5) * shade * 2);
    for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    parts.push(geometry);
  };
  return {
    add,
    box(w, h, d, x, y, z, hex, yaw = 0) {
      const geometry = new THREE.BoxGeometry(w, h, d);
      if (yaw !== 0) geometry.rotateY(yaw);
      geometry.translate(x, y, z);
      add(geometry, hex);
    },
    cylinder(top, bottom, height, x, y, z, hex, sides = 10) {
      const geometry = new THREE.CylinderGeometry(top, bottom, height, sides);
      geometry.translate(x, y, z);
      add(geometry, hex);
    },
    rod(from, to, radius, hex, sides = 6) {
      const a = new THREE.Vector3(...from);
      const b = new THREE.Vector3(...to);
      const along = b.clone().sub(a);
      const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), sides);
      matrix.compose(a.add(b).multiplyScalar(0.5), quat.setFromUnitVectors(UP, along.normalize()), ONE);
      geometry.applyMatrix4(matrix);
      add(geometry, hex);
    },
    blob(rx, ry, rz, x, y, z, hex) {
      const geometry = new THREE.IcosahedronGeometry(1, 0);
      geometry.scale(rx, ry, rz);
      geometry.rotateY(noise(x * 13 + z) * Math.PI * 2);
      geometry.translate(x, y, z);
      add(geometry, hex);
    },
    empty: () => parts.length === 0,
    build() {
      if (parts.length === 0) return null;
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      parts = [];
      return merged;
    },
  };
}
