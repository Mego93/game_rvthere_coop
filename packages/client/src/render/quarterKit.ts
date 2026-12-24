import { quarterHeight } from '@lodgy/shared';
import * as THREE from 'three';

// The quarter's still things, gathered per material, detail level and square of ground, then drawn as one BatchedMesh a material.

export const NEAR = 0;
export const FAR = 1;
export const BOTH = 2;
export const QUARTER_CHUNK = 40;
// Metres from the eye to a square: full detail within `near`, the simple shapes beyond it.
export const QUARTER_DETAIL = { full: { near: 90 }, lite: { near: 45 } };
// Wednesday's street carries stalls, bollards and a crowd besides: on a phone its buildings lose their ornament sooner.
export const JAM_LITE_NEAR = 39;

export type QuarterMaterial =
  | 'render' | 'stone' | 'tile' | 'wood' | 'metal' | 'window' | 'glow' | 'leaf' | 'sign' | 'decal' | 'road' | 'pave' | 'soil' | 'grass' | 'water';

// What a piece of the scene is, so that tests can hold each piece to its rule.
export interface Tag {
  // 'solid': inside a layout box; 'flat': lies on the ground; 'over': above any head; 'closed': where nobody can go; 'light': a flat glow of light.
  rule: 'solid' | 'flat' | 'over' | 'closed';
  id: string;
}

export interface TagBounds extends Tag {
  box: THREE.Box3;
  // The most a vertex stands above the ground under it, and the least.
  above: number;
  under: number;
}

interface Bucket {
  material: QuarterMaterial;
  level: number;
  chunk: [number, number];
  position: number[];
  normal: number[];
  uv: number[];
  color: number[];
  index: number[];
}

export interface QuarterLodItem {
  id: number;
  level: number;
  chunk: [number, number];
}

export type Uv = readonly [number, number];

const scratch = new THREE.Vector3();
const normalScratch = new THREE.Vector3();
const e1 = new THREE.Vector3();
const e2 = new THREE.Vector3();
const colour = new THREE.Color();

export class QuarterKit {
  private readonly buckets = new Map<string, Bucket>();
  private readonly tags: Tag[] = [];
  readonly bounds = new Map<string, TagBounds>();
  level = BOTH;

  constructor(private readonly ground: (x: number, z: number) => number = (_, z) => quarterHeight(z)) {}

  // Everything `draw` adds carries the tag.
  tagged(rule: Tag['rule'], id: string, draw: () => void): void {
    this.tags.push({ rule, id });
    try {
      draw();
    } finally {
      this.tags.pop();
    }
  }

  detail(level: number, draw: () => void): void {
    const before = this.level;
    this.level = level;
    try {
      draw();
    } finally {
      this.level = before;
    }
  }

  private bucket(material: QuarterMaterial, x: number, z: number): Bucket {
    const chunk: [number, number] = [Math.floor(x / QUARTER_CHUNK), Math.floor(z / QUARTER_CHUNK)];
    const key = `${material} ${this.level} ${chunk[0]} ${chunk[1]}`;
    let found = this.buckets.get(key);
    if (!found) this.buckets.set(key, (found = { material, level: this.level, chunk, position: [], normal: [], uv: [], color: [], index: [] }));
    return found;
  }

  private note(x: number, y: number, z: number): void {
    const tag = this.tags[this.tags.length - 1];
    if (!tag) throw new Error('quarter geometry added without a tag');
    const key = `${tag.rule} ${tag.id}`;
    let found = this.bounds.get(key);
    if (!found) this.bounds.set(key, (found = { ...tag, box: new THREE.Box3(), above: -Infinity, under: Infinity }));
    found.box.expandByPoint(scratch.set(x, y, z));
    const above = y - this.ground(x, z);
    found.above = Math.max(found.above, above);
    found.under = Math.min(found.under, above);
  }

  // A triangle fan of a flat convex polygon, its corners anticlockwise as seen from its front.
  polygon(material: QuarterMaterial, corners: readonly THREE.Vector3[], tint: number | THREE.Color | readonly number[], uvs?: readonly Uv[]): void {
    let cx = 0;
    let cz = 0;
    for (const p of corners) {
      cx += p.x / corners.length;
      cz += p.z / corners.length;
    }
    const bucket = this.bucket(material, cx, cz);
    e1.subVectors(corners[1]!, corners[0]!);
    e2.subVectors(corners[2]!, corners[0]!);
    normalScratch.crossVectors(e1, e2).normalize();
    // A list gives each corner its own, which shades from one to the next.
    const each = Array.isArray(tint) ? (tint as readonly number[]) : null;
    if (!each) colour.set(tint as number | THREE.Color);
    const base = bucket.position.length / 3;
    corners.forEach((p, i) => {
      this.note(p.x, p.y, p.z);
      bucket.position.push(p.x, p.y, p.z);
      bucket.normal.push(normalScratch.x, normalScratch.y, normalScratch.z);
      // Without its own places on the picture a face takes them from the world, so that neighbours run on.
      const uv = uvs?.[i] ?? (Math.abs(normalScratch.y) > 0.7 ? [p.x / 3, p.z / 3] : [(Math.abs(normalScratch.x) > Math.abs(normalScratch.z) ? p.z : p.x) / 3, p.y / 3]);
      bucket.uv.push(uv[0]!, uv[1]!);
      if (each) colour.set(each[i]!);
      bucket.color.push(colour.r, colour.g, colour.b);
    });
    for (let i = 2; i < corners.length; i++) bucket.index.push(base, base + i - 1, base + i);
  }

  // A shape of three.js placed in the world.
  add(material: QuarterMaterial, geometry: THREE.BufferGeometry, tint: number | THREE.Color, matrix?: THREE.Matrix4): void {
    const g = matrix ? geometry.clone().applyMatrix4(matrix) : geometry;
    g.computeBoundingBox();
    const centre = g.boundingBox!.getCenter(new THREE.Vector3());
    const bucket = this.bucket(material, centre.x, centre.z);
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const base = bucket.position.length / 3;
    colour.set(tint);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      this.note(x, y, z);
      bucket.position.push(x, y, z);
      bucket.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      bucket.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      bucket.color.push(colour.r, colour.g, colour.b);
    }
    const index = g.getIndex();
    for (let i = 0; i < (index?.count ?? position.count); i++) bucket.index.push(base + (index ? index.getX(i) : i));
    if (matrix) g.dispose();
  }

  // A box by its two corners; `skip` names faces nobody can see.
  box(material: QuarterMaterial, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tint: number | THREE.Color, skip = ''): void {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    if (!skip.includes('s')) this.polygon(material, [v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)], tint);
    if (!skip.includes('n')) this.polygon(material, [v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0)], tint);
    if (!skip.includes('e')) this.polygon(material, [v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1)], tint);
    if (!skip.includes('w')) this.polygon(material, [v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0)], tint);
    if (!skip.includes('t')) this.polygon(material, [v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0)], tint);
    if (skip.includes('b')) return;
    this.polygon(material, [v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], tint);
  }

  flush(into: THREE.Object3D, material: (name: QuarterMaterial) => THREE.Material): void {
    const byMaterial = new Map<QuarterMaterial, Bucket[]>();
    for (const bucket of this.buckets.values()) {
      const list = byMaterial.get(bucket.material);
      if (list) list.push(bucket);
      else byMaterial.set(bucket.material, [bucket]);
    }
    for (const [name, list] of byMaterial) {
      const vertices = list.reduce((sum, b) => sum + b.position.length / 3, 0);
      const indices = list.reduce((sum, b) => sum + b.index.length, 0);
      const mesh = new THREE.BatchedMesh(list.length, vertices, indices, material(name));
      mesh.sortObjects = false;
      mesh.name = `quarter-${name}`;
      mesh.userData.items = list.map((b): QuarterLodItem => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(b.normal, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
        g.setIndex(b.index);
        const id = mesh.addInstance(mesh.addGeometry(g));
        g.dispose();
        mesh.setVisibleAt(id, b.level !== FAR);
        return { id, level: b.level, chunk: b.chunk };
      });
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      into.add(mesh);
    }
    this.buckets.clear();
  }
}

// Picks each square's detail for an eye at (x, z).
export function showQuarterDetail(root: THREE.Object3D, x: number, z: number, lite: boolean, near = QUARTER_DETAIL[lite ? 'lite' : 'full'].near): void {
  root.traverse((object) => {
    const mesh = object as THREE.BatchedMesh;
    if (!mesh.isBatchedMesh) return;
    for (const { id, level, chunk } of mesh.userData.items as QuarterLodItem[]) {
      if (level === BOTH) continue;
      const away = Math.hypot(Math.max(0, chunk[0] * QUARTER_CHUNK - x, x - (chunk[0] + 1) * QUARTER_CHUNK), Math.max(0, chunk[1] * QUARTER_CHUNK - z, z - (chunk[1] + 1) * QUARTER_CHUNK));
      const seen = level === NEAR ? away < near : away >= near;
      if (mesh.getVisibleAt(id) !== seen) mesh.setVisibleAt(id, seen);
    }
  });
}
