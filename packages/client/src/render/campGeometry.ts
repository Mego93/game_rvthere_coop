import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The camp's code-built shapes: coloured parts, put together into a few meshes.

export interface Part {
  geometry: THREE.BufferGeometry;
  colour: number;
}

const tint = new THREE.Color();

export const box = (colour: number, w: number, h: number, d: number, x = 0, y = 0, z = 0): Part => ({ geometry: new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), colour });
export const cylinder = (colour: number, top: number, bottom: number, h: number, x = 0, y = 0, z = 0, sides = 8): Part => ({ geometry: new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z), colour });
export const lump = (colour: number, rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, detail = 0): Part => ({ geometry: new THREE.IcosahedronGeometry(1, detail).scale(rx, ry, rz).translate(x, y, z), colour });
// A shape turned about y from its profile of [radius, height].
export const turned = (colour: number, profile: readonly (readonly [number, number])[], sides = 14): Part => ({ geometry: new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), colour });
// A round bar along a curve through the points.
export const bent = (colour: number, points: readonly (readonly [number, number, number])[], radius: number, sides = 6): Part => ({
  geometry: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), points.length * 4, radius, sides),
  colour,
});

export function rope(colour: number, from: THREE.Vector3, to: THREE.Vector3, radius = 0.015): Part {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), 5);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
  geometry.translate(from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2);
  return { geometry, colour };
}

// Moves parts made in an item's own frame to where it stands.
export function moved(parts: Part[], x: number, y: number, z: number, yaw = 0): Part[] {
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
  for (const part of parts) part.geometry.applyMatrix4(matrix);
  return parts;
}

// One geometry with the colours in its vertices; the pictures' places are dropped unless kept.
export function merged(parts: readonly Part[], keepUv = false): THREE.BufferGeometry {
  const list = parts.map(({ geometry, colour }) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!keepUv) flat.deleteAttribute('uv');
    const count = flat.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    tint.setHex(colour, THREE.SRGBColorSpace);
    for (let i = 0; i < count; i++) tint.toArray(colours, i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    return flat;
  });
  const out = mergeGeometries(list);
  for (const geometry of list) geometry.dispose();
  return out;
}

// A sheet over a grid: at(u, v), u and v from 0 to 1, gives a point, its colour and its picture's place.
export function sheet(cols: number, rows: number, at: (u: number, v: number) => { p: THREE.Vector3; colour?: number; uv?: [number, number] }, flip = false): Part[] {
  const out: Part[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const corners = [at(i / cols, j / rows), at((i + 1) / cols, j / rows), at((i + 1) / cols, (j + 1) / rows), at(i / cols, (j + 1) / rows)];
      const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((k) => corners[k]!.p.toArray()), 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((k) => corners[k]!.uv ?? [0, 0]), 2));
      geometry.computeVertexNormals();
      out.push({ geometry, colour: corners[0]!.colour ?? 0xffffff });
    }
  }
  return out;
}

// A repeatable number from 0 to 1 for two numbers.
export const hash = (i: number, j: number): number => {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export function noise(x: number, z: number, size: number): number {
  const i = Math.floor(x / size);
  const j = Math.floor(z / size);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const u = fade(x / size - i);
  const v = fade(z / size - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
