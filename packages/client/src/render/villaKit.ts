import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Builds the villa's own things from small shapes and draws everything of one material as one mesh.
export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private frame = new THREE.Matrix4();
  // Phones draw no rounded edges.
  constructor(private readonly plain = false) {}

  // Runs `build` with coordinates local to (x, y, z), turned by `yaw`.
  with(x: number, y: number, z: number, yaw: number, build: () => void): void {
    const outer = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    build();
    this.frame.copy(outer);
  }

  add(material: THREE.Material, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, turn?: THREE.Euler): void {
    let part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') part.deleteAttribute(name);
    const local = new THREE.Matrix4();
    if (turn) local.makeRotationFromEuler(turn);
    part.applyMatrix4(local.setPosition(x, y, z).premultiply(this.frame));
    const tile = material.userData.tile as number | undefined;
    if (tile) worldUv(part, tile);
    const found = this.parts.get(material);
    if (found) found.push(part);
    else this.parts.set(material, [part]);
  }

  // A box standing on `y`; `round` softens its edges.
  box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, round = 0, turn?: THREE.Euler): void {
    const radius = Math.min(round, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    // Edges are only rounded where the piece is thick enough for it to be seen: each rounded box costs many triangles.
    this.add(material, !this.plain && radius > 0 && Math.min(w, h, d) >= 0.06 ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, turn);
  }

  // A cylinder or cone standing on `y`.
  cyl(material: THREE.Material, top: number, bottom: number, h: number, x: number, y: number, z: number, sides = 10, turn?: THREE.Euler): void {
    this.add(material, new THREE.CylinderGeometry(top, bottom, h, sides), x, y + h / 2, z, turn);
  }

  ball(material: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void {
    const geometry = new THREE.IcosahedronGeometry(r, 1);
    geometry.scale(sx, sy, sz);
    this.add(material, geometry, x, y, z);
  }

  // A thin rod from one point to another.
  rod(material: THREE.Material, r: number, from: readonly [number, number, number], to: readonly [number, number, number], sides = 5): void {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const along = b.clone().sub(a);
    const geometry = new THREE.CylinderGeometry(r, r, along.length(), sides);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
    this.add(material, geometry, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }

  // One mesh per material, added to `group`; see-through and glowing materials cast no shadow.
  flush(group: THREE.Group): void {
    for (const [material, parts] of this.parts) {
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = material.userData.noShadow !== true && !material.transparent;
      mesh.receiveShadow = true;
      mesh.name = `villa-${material.name}`;
      group.add(mesh);
    }
    this.parts.clear();
  }
}

// A leaf or petal: two triangles.
export function blade(length: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const w = length * 0.45;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -length, 0, w, 0, 0, 0, length, 0, 0, -length, 0, 0, length, 0, -w, 0, 0]), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Texture coordinates from world position, so that neighbouring pieces continue one pattern of `tile` metres.
function worldUv(geometry: THREE.BufferGeometry, tile: number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// A repeatable random number in [0, 1).
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Paint = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

// A picture painted on a canvas; null where there is no page (tests).
export function painted(size: number, seed: number, paint: Paint, repeat = true): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  paint(context, size, seeded(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
